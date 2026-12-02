import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { TAG_INPUT_STRIDE } from '../../../shared/sidecarProtocol'
import type { BallRays } from '../../../shared/sim/ballRays'
import { resolveElementType } from '../../../shared/sim/elements/elementData'
import { tagFieldPose } from '../../../shared/sim/seasons/tagPoses'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import { frameGridNanos } from '../../../shared/sim/vision'
import { PhysicsWorld } from '../../../shared/sim/world'
import { parseWorldSpec } from '../../../shared/sim/worldSpec'
import {
  cameraReadingModel,
  tagsHiddenByBalls,
  type CameraReadingModel
} from '../editor/hardware/cameraReading'
import { defaultJoint } from '../scene/joint'
import { objectLocalBounds } from '../scene/localBounds'
import type { SceneObjects } from '../scene/model'
import {
  BALL_TEST_WEBCAM as WEBCAM,
  ballSlotAt as slotAt,
  cameraBaseScene,
  onSightLine
} from './ballSceneKit'
import type { HiveState } from './playSettings'
import { cameraExclusions } from './worldCameras'
import { ballLayerFor, withElements } from './worldElements'
import { withSensorNoise } from './worldSensors'
import { buildWorldSpec, runFieldOf, withRunField } from './worldSpec'

// 6c 통합 (e): 렌즈와 태그 가운데 사이에 Preload Slot POLLEN이 있으면 그 태그를 가린다. 렌더러 빌더(INIT과 같은 조립) → JSON →
// parseWorldSpec → PhysicsWorld가 낸 첫 프레임의 tags와 인스펙터 줄(cameraReadingModel + ballLayerFor)의 보이는 태그가 같다.
//
// 주의: 첫 프레임은 t = 0이 아니라 30 fps 격자의 첫 칸(g₁ = 33.3 ms)을 넘는 틱 경계(35 ms)에서 나온다. 층(ballLayerFor)은 t = 0의
// 공이라, 그사이 움직인 공(중력으로 떨어지는 공은 35 ms에 약 6 mm)은 인스펙터와 첫 프레임이 다를 수 있다. 가림이 6 mm에 흔들리지
// 않는 공(광선이 공 가운데 근처를 지남)은 둘이 같고, 가림 가장자리에 걸친 공은 다르다(아래 시험이 둘을 모두 적는다).

const SETTINGS = { batteryVoltage: 12 }
const keyT = ((key: string) => key) as unknown as TFunction
const BIOBUZZ = resolveSeason('biobuzz')
const POLLEN_R = resolveElementType(BIOBUZZ, 'pollen')!.radius
const TICK = 5_000_000
const START_STATE: HiveState = { red: 'start', blue: 'start' }

const OUTPUTS = {
  'Webcam 1': {
    streaming: true,
    width: 640,
    height: 480,
    aprilTag: true,
    family: 'TAG_36h11',
    decimation: 3
  }
}

type FrameOptions = { season?: string; elements?: boolean; hive?: HiveState }
type Frame = {
  // 첫 프레임의 tags id(프레임이 오지 않으면 null)와 그 틱 번호
  ids: number[] | null
  tick: number
  // 첫 틱(t = 0)과 프레임 틱 경계의 공(없으면 null)
  atStart: ReturnType<PhysicsWorld['elementSnapshot']>
  atFrame: ReturnType<PhysicsWorld['elementSnapshot']>
  // 프레임 틱 경계의 공 층(시뮬레이터가 그 프레임의 가림에 쓴 상태, 복사본)
  layerAtFrame: BallRays | null
}

// 렌더러 빌더 세계의 첫 프레임: 격자 첫 칸을 넘는 5 ms 틱까지 돌려 처음 온 tags
function firstFrame(objects: SceneObjects, options: FrameOptions = {}): Frame {
  const doc = { season: options.season ?? 'biobuzz' }
  const bounds = (id: string): ReturnType<typeof objectLocalBounds> =>
    objectLocalBounds(objects, id)
  const built = buildWorldSpec(objects, 'robot', SETTINGS, null, bounds)
  const runField = runFieldOf(doc, options.hive ?? START_STATE, options.elements)
  let result = withSensorNoise(withRunField(built, doc, runField, keyT), {
    sensorNoise: false,
    seed: 0
  })
  if (options.elements !== undefined)
    result = withElements(result, objects, 'robot', runField, keyT)
  const parsed = parseWorldSpec(JSON.parse(JSON.stringify(result.spec)))
  if (typeof parsed === 'string') throw new Error(parsed)
  const world = new PhysicsWorld(parsed)
  world.step(0, OUTPUTS)
  const atStart = world.elementSnapshot()?.map((ball) => ({ ...ball })) ?? null
  const last = Math.ceil(frameGridNanos(1) / TICK)
  for (let k = 1; k <= last; k++) {
    const inputs = world.step(k * TICK, OUTPUTS) as Record<string, Record<string, unknown>>
    const tags = inputs['Webcam 1']?.tags
    if (Array.isArray(tags)) {
      const ids: number[] = []
      for (let i = 0; i < tags.length; i += TAG_INPUT_STRIDE) ids.push(tags[i] as number)
      return {
        ids,
        tick: k,
        atStart,
        atFrame: world.elementSnapshot(),
        layerAtFrame: world.elementTickState()
      }
    }
  }
  return {
    ids: null,
    tick: last,
    atStart,
    atFrame: world.elementSnapshot(),
    layerAtFrame: world.elementTickState()
  }
}

// 인스펙터 줄(공 층 선택): 보이는 태그 id 오름차순
function reading(
  objects: SceneObjects,
  balls: BallRays | null,
  hiveTipped: [boolean, boolean] = [false, false]
): Extract<CameraReadingModel, { kind: 'camera' }> {
  const model = cameraReadingModel({
    objects,
    objectId: 'webcam',
    component: WEBCAM,
    season: 'biobuzz',
    hiveTipped,
    bounds: (id) => objectLocalBounds(objects, id),
    exclusion: cameraExclusions(objects, 'robot').get(WEBCAM.id) ?? null,
    balls
  })
  if (model?.kind !== 'camera') throw new Error('camera')
  return model
}
const visibleIds = (model: Extract<CameraReadingModel, { kind: 'camera' }>): number[] =>
  model.visible.flatMap((group) => group.ids).sort((a, b) => a - b)

const layerFor = (
  objects: SceneObjects,
  hiveTipped: [boolean, boolean] = [false, false]
): BallRays | null =>
  ballLayerFor(objects, 'robot', { season: 'biobuzz', hiveTipped, gameElements: true })

describe('6c 통합 (e): HIVE 시작 상태에 따른 태그와 위로 향한 CELL의 NECTAR', () => {
  // 태그는 HIVE 몸체에 붙어 있어 시작 상태(넘어감)에 따라 자리가 바뀌고, CELL의 NECTAR 공도 옮겨진다. 첫 프레임의 tags는 시뮬레이터가
  // 매 프레임 HIVE의 지금 각(잠든 채 시작 상태 각 그대로)으로 판정한 것이고 인스펙터 줄은 시작 상태의 정적 판정이다
  const base = cameraBaseScene()
  for (const hive of [
    { red: 'start', blue: 'start' },
    { red: 'tipped', blue: 'start' },
    { red: 'start', blue: 'tipped' },
    { red: 'tipped', blue: 'tipped' }
  ] as const) {
    it(`시작 상태 ${JSON.stringify(hive)}: 첫 프레임 tags = 인스펙터 줄(공 층 포함·없음 모두)`, () => {
      const tipped: [boolean, boolean] = [hive.red === 'tipped', hive.blue === 'tipped']
      const withBalls = reading(base, layerFor(base, tipped), tipped)
      const without = reading(base, null, tipped)
      expect(firstFrame(base, { elements: true, hive }).ids).toEqual(visibleIds(withBalls))
      expect(firstFrame(base, { elements: false, hive }).ids).toEqual(visibleIds(without))
      expect(firstFrame(base, { hive }).ids).toEqual(visibleIds(without))
    })
  }
})

describe('6c 통합 (e): 렌즈와 태그 사이의 Preload Slot 공이 태그를 가린다', () => {
  const base = cameraBaseScene()
  const model0 = reading(base, null)
  const lens = model0.pose.origin
  const seen = visibleIds(model0)

  it('장면: 공 없이 RED AUDIENCE 묶음 등이 보이고 첫 프레임과 같다', () => {
    expect(seen.length).toBeGreaterThan(0)
    expect(firstFrame(base).ids).toEqual(seen)
    expect(firstFrame(base, { elements: false }).ids).toEqual(seen)
  })

  for (const id of [seen[0], seen[seen.length - 1]]) {
    it(`태그 ${id} 앞(가운데에서 ${(POLLEN_R + 0.03).toFixed(3)} m)에 놓은 공: 인스펙터 rejection occluded, 첫 프레임 tags에 없고, 끄면 다시 보인다`, () => {
      const tag = BIOBUZZ.aprilTags.tags.find((candidate) => candidate.id === id)!
      const center = tagFieldPose(BIOBUZZ, tag, [false, false]).position
      const position = onSightLine(base, lens, center, POLLEN_R + 0.03)
      const objects: SceneObjects = { ...base, slot: slotAt('slot', position) }
      const layer = layerFor(objects)!
      // 층 = 시뮬레이터 t = 0의 공(배치 30 + 팀 자리 하나), 마지막 공이 그 자리
      expect(layer.count).toBe(31)

      const withBall = reading(objects, layer)
      const hidden = withBall.observations.find((o) => o.id === id)!
      expect(hidden.visible).toBe(false)
      expect(hidden.rejection).toBe('occluded')
      expect(withBall.rejected.occluded).toBeGreaterThanOrEqual(1)
      expect(visibleIds(withBall)).not.toContain(id)
      // 다른 태그는 그대로 보인다(공이 가린 것은 그 태그뿐이거나 가까이 있는 이웃까지)
      const rest = visibleIds(withBall)
      expect(rest.every((other) => seen.includes(other))).toBe(true)
      expect(seen.filter((other) => !rest.includes(other))).toContain(id)

      // 첫 프레임 = 인스펙터(가운데에 걸린 공은 6 mm 떨어져도 가림이 그대로다)
      const on = firstFrame(objects, { elements: true })
      expect(on.ids).toEqual(rest)
      // 공 하나가 그동안 움직였다: 프레임 틱에서 중력으로 떨어졌다(가림 가운데가 6 mm 아래로 옮겨졌을 뿐)
      const start = on.atStart![30]
      const frame = on.atFrame![30]
      expect(start.position.z - frame.position.z).toBeGreaterThan(0.004)
      expect(start.position.z - frame.position.z).toBeLessThan(0.01)
      expect(frame.position.x).toBeCloseTo(start.position.x, 9)
      expect(frame.position.y).toBeCloseTo(start.position.y, 9)

      // INIT 안내용 계산(tagsHiddenByBalls): 공 없이는 보이고 공 때문에 가려진 태그가 id뿐이다
      const hiddenByBalls = tagsHiddenByBalls(
        withBall.spec,
        [false, false],
        withBall.pose,
        'logitechC920',
        layer
      )
      expect(hiddenByBalls).toContain(id)
      expect(seen.filter((other) => !rest.includes(other))).toEqual(hiddenByBalls)

      // 끄면(개인 실행 설정 gameElements false) 공이 없어 보인다: 인스펙터(층 없음) = 첫 프레임 = 공이 없을 때의 태그
      const off = firstFrame(objects, { elements: false })
      expect(off.ids).toEqual(seen)
      expect(visibleIds(reading(objects, null))).toEqual(seen)
      // 'none' 시즌은 태그도 공도 없다
      expect(firstFrame(objects, { season: 'none', elements: true }).ids).toEqual([])
    })
  }
})

// 첫 프레임 전에 움직이는 공: 인스펙터 줄은 t = 0의 공이고 첫 프레임은 35 ms 틱 경계의 공이다. 공이 가림 가장자리에 걸쳐 있으면
// 둘이 다를 수 있다(spec-6c §2.1 "tick 사이 놓침"의 같은 한계). 가림 광선 가까이 놓은 공(수직으로 ±8 cm를 2 mm씩 옮김)으로 본다.
describe('6c 통합 (e): 첫 프레임 전에 움직이는 공은 인스펙터(t = 0)와 다를 수 있다', () => {
  const base = cameraBaseScene()
  const model0 = reading(base, null)
  const lens = model0.pose.origin
  const seen = visibleIds(model0)
  // 가운데 근처 태그 하나(첫 프레임에 보이는 태그 가운데)
  const id = seen[Math.floor(seen.length / 2)]
  const tag = BIOBUZZ.aprilTags.tags.find((candidate) => candidate.id === id)!
  const center = tagFieldPose(BIOBUZZ, tag, [false, false]).position

  type Sample = {
    lift: number
    inspector: number[]
    frame: number[]
    frameLayer: number[]
    // 공이 첫 틱(t = 0)에서 프레임 틱 경계까지 움직인 거리(m)
    moved: number
  }
  const samples: Sample[] = []
  for (let mm = -160; mm <= 160; mm += 2) {
    const lift = mm / 1000
    const objects: SceneObjects = {
      ...base,
      slot: slotAt('slot', onSightLine(base, lens, center, POLLEN_R + 0.03, lift))
    }
    const frame = firstFrame(objects, { elements: true })
    samples.push({
      lift,
      inspector: visibleIds(reading(objects, layerFor(objects))),
      frame: frame.ids!,
      frameLayer: visibleIds(reading(objects, frame.layerAtFrame)),
      moved: Math.hypot(
        frame.atStart![30].position.x - frame.atFrame![30].position.x,
        frame.atStart![30].position.y - frame.atFrame![30].position.y,
        frame.atStart![30].position.z - frame.atFrame![30].position.z
      )
    })
  }

  it('첫 프레임의 tags는 언제나 프레임 틱 경계의 공 층으로 읽은 인스펙터 줄과 같다(차이는 공의 움직임뿐이다)', () => {
    for (const sample of samples)
      expect(sample.frame, `lift ${sample.lift}`).toEqual(sample.frameLayer)
  })

  it('가림 경계의 좁은 띠에서만 인스펙터(t = 0)와 첫 프레임이 다르고, 다른 태그는 틀리지 않는다', () => {
    const same = (a: number[], b: number[]): boolean => JSON.stringify(a) === JSON.stringify(b)
    const differing = samples.filter((sample) => !same(sample.inspector, sample.frame))
    // 인스펙터가 가림(공이 광선을 막음)과 안 가림 사이에서 바뀌는 경계가 둘(광선 아래·위)이고, 그 곁 6 mm 안(35 ms 낙하)에서만 다르다
    expect(differing.length).toBeGreaterThanOrEqual(2)
    expect(differing.length).toBeLessThanOrEqual(8)
    for (const sample of differing) {
      // 달라지는 태그는 공이 가리던 그 태그 하나뿐이다
      const gone = [...sample.inspector, ...sample.frame].filter(
        (tagId) => sample.inspector.includes(tagId) !== sample.frame.includes(tagId)
      )
      expect(gone, `lift ${sample.lift}`).toEqual([id])
      // 이 자리의 공은 35 ms 동안 움직였다(자유 낙하는 약 6 mm, 구조물에 닿으면 덜)
      expect(sample.moved, `lift ${sample.lift}`).toBeGreaterThan(0)
      expect(sample.moved, `lift ${sample.lift}`).toBeLessThan(0.02)
      // 인스펙터 값이 바뀌는 경계가 움직인 거리(+ 격자 한 칸) 안에 있다
      const nearEdge = samples.some(
        (other) =>
          Math.abs(other.lift - sample.lift) <= sample.moved + 0.002 + 1e-12 &&
          !same(other.inspector, sample.inspector)
      )
      expect(nearEdge, `lift ${sample.lift}`).toBe(true)
    }
    // 두 방향 모두 있다: 공이 가림 광선 아래에 있으면 떨어져 비켜 가림이 풀리고(인스펙터는 가림, 첫 프레임은 보임),
    // 광선 위에 있으면 떨어져 광선에 걸린다(인스펙터는 보임, 첫 프레임은 가림)
    expect(
      differing.some((s) => s.lift < 0 && !s.inspector.includes(id) && s.frame.includes(id))
    ).toBe(true)
    expect(
      differing.some((s) => s.lift > 0 && s.inspector.includes(id) && !s.frame.includes(id))
    ).toBe(true)
    // 띠 밖의 모든 자리(공이 광선에서 멀거나 가림 한가운데)는 인스펙터 = 첫 프레임이다
    for (const sample of samples)
      if (!differing.includes(sample))
        expect(sample.frame, `lift ${sample.lift}`).toEqual(sample.inspector)
  })
})

// 관절 하위 웹캠: 렌즈 자세가 관절 몸체 틀(회전·앵커가 있는 회전 관절)을 거쳐도 첫 프레임 = 인스펙터 줄이고, 공 가림도 같다.
// 웹캠 조준은 로봇 좌표라 부모 관절의 회전과 관계없다(4d).
describe('6c 통합 (e): 회전 관절 아래의 웹캠', () => {
  const chassis = cameraBaseScene()
  const base: SceneObjects = {
    ...chassis,
    arm: {
      id: 'arm',
      name: 'Arm',
      kind: 'group',
      parentId: 'robot',
      transform: { position: [0.05, 0, 0.12], rotation: [0.25, -0.35, 0.6] },
      joint: { ...defaultJoint('revolute'), axis: 'y', anchor: [0.02, 0, 0.03] }
    },
    webcam: {
      ...chassis.webcam,
      parentId: 'arm',
      transform: { position: [0.04, 0.01, 0.05], rotation: [0, 0, 0] }
    }
  }
  const model0 = reading(base, null)
  const seen = visibleIds(model0)

  it('웹캠이 관절 몸체 0에 장착되고, 공이 없을 때 첫 프레임 tags = 인스펙터 보이는 태그', () => {
    const built = buildWorldSpec(base, 'robot', SETTINGS, null, (id) => objectLocalBounds(base, id))
    expect(built.cameras.map((camera) => camera.body)).toEqual([0])
    expect(seen.length).toBeGreaterThan(0)
    expect(firstFrame(base).ids).toEqual(seen)
    expect(firstFrame(base, { elements: true }).ids).toEqual(seen)
  })

  it('렌즈와 태그 가운데 사이의 공이 그 태그를 가린다(인스펙터 occluded = 첫 프레임에서 빠짐)', () => {
    const id = seen[Math.floor(seen.length / 2)]
    const tag = BIOBUZZ.aprilTags.tags.find((candidate) => candidate.id === id)!
    const center = tagFieldPose(BIOBUZZ, tag, [false, false]).position
    const objects: SceneObjects = {
      ...base,
      slot: slotAt('slot', onSightLine(base, model0.pose.origin, center, POLLEN_R + 0.03))
    }
    const layer = layerFor(objects)!
    const withBall = reading(objects, layer)
    expect(withBall.observations.find((o) => o.id === id)).toMatchObject({
      visible: false,
      rejection: 'occluded'
    })
    const rest = visibleIds(withBall)
    expect(rest).not.toContain(id)
    expect(firstFrame(objects, { elements: true }).ids).toEqual(rest)
    // 공을 끄면 다시 보인다
    expect(firstFrame(objects, { elements: false }).ids).toEqual(seen)
  })
})
