import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { TAG_INPUT_STRIDE } from '../../../shared/sidecarProtocol'
import { frameGridNanos } from '../../../shared/sim/vision'
import { PhysicsWorld } from '../../../shared/sim/world'
import { parseWorldSpec, type SimElementState, type WorldSpec } from '../../../shared/sim/worldSpec'
import { cameraReadingModel } from '../editor/hardware/cameraReading'
import { objectLocalBounds } from '../scene/localBounds'
import type { HardwareComponent, SceneObjects } from '../scene/model'
import { useSceneStore } from '../scene/sceneStore'
import { snapRobotToPreset } from '../editor/field/startPresetModel'
import type { HiveState } from './playSettings'
import { cameraExclusions } from './worldCameras'
import { ballLayerFor, withElements } from './worldElements'
import { withSensorNoise } from './worldSensors'
import { buildWorldSpec, runFieldOf, withRunField } from './worldSpec'

// 4d C9(spec-4d §4 C): 렌더러 빌더 세계(buildWorldSpec + withRunField + 잡음 끔)를 메인과 같은 parseWorldSpec(JSON 왕복) →
// PhysicsWorld에 넣고 스트리밍 출력을 준 첫 프레임의 tags id 집합 = 인스펙터 편집 자세 줄의 보이는 태그(640×480, d 3).

const SETTINGS = { batteryVoltage: 12 }
const keyT = ((key: string) => key) as unknown as TFunction

const WEBCAM: HardwareComponent = {
  id: 'w1',
  type: 'webcam',
  name: 'Webcam 1',
  hub: 'controlHub',
  port: 0,
  props: {
    serialNumber: 'SN1',
    cameraModel: 'logitechC920',
    aimYaw: 0,
    aimPitch: Math.PI / 6,
    aimRoll: 0
  }
}

// 임시 상자 로봇 + 웹캠 컴포넌트를 빨강 관중석 벽 프리셋에(인스펙터 경로, C4와 같은 장면)
function scene(): SceneObjects {
  const store = useSceneStore.getState()
  const saved = { objects: store.objects, field: store.field }
  const objects = store.objects
  useSceneStore.setState({
    objects: { ...objects, webcam: { ...objects.webcam, components: [WEBCAM] } },
    field: { season: 'biobuzz' }
  })
  try {
    snapRobotToPreset('robot', 'audienceWall', 'default')
    return useSceneStore.getState().objects
  } finally {
    useSceneStore.setState(saved)
  }
}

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

type FirstFrameOptions = {
  season?: string
  // undefined: 6c 전과 같은 조립(경기 요소를 넣지 않는다). true·false: 실행 설정 gameElements로 withElements까지(INIT과 같은 순서)
  elements?: boolean
  hive?: HiveState
}

// 렌더러 빌더 세계의 첫 프레임: 세계 설명(JSON 왕복 뒤 메인 검사)과 첫 프레임의 tags id
function firstFrame(
  objects: SceneObjects,
  options: FirstFrameOptions = {}
): { ids: number[] | null; spec: WorldSpec; atStart: SimElementState[] | null } {
  const doc = { season: options.season ?? 'biobuzz' }
  const bounds = (id: string): ReturnType<typeof objectLocalBounds> =>
    objectLocalBounds(objects, id)
  const built = buildWorldSpec(objects, 'robot', SETTINGS, null, bounds)
  const runField = runFieldOf(
    doc,
    options.hive ?? { red: 'start', blue: 'start' },
    options.elements
  )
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
  // t = 0의 공(첫 틱 상태): 이후 틱에서는 공이 움직인다
  const atStart = world.elementSnapshot()
  // 첫 프레임 격자 시각 g_1을 넘는 5 ms 틱
  const tick = Math.ceil(frameGridNanos(1) / 5_000_000) * 5_000_000
  for (let t = 5_000_000; t <= tick; t += 5_000_000) {
    const inputs = world.step(t, OUTPUTS) as Record<string, Record<string, unknown>>
    const tags = inputs['Webcam 1']?.tags
    if (Array.isArray(tags)) {
      const ids: number[] = []
      for (let i = 0; i < tags.length; i += TAG_INPUT_STRIDE) ids.push(tags[i] as number)
      return { ids, spec: parsed, atStart }
    }
  }
  return { ids: null, spec: parsed, atStart }
}

const firstFrameIds = (objects: SceneObjects): number[] | null => firstFrame(objects).ids

const OBJECTS = scene()
const READING = cameraReadingModel({
  objects: OBJECTS,
  objectId: 'webcam',
  component: WEBCAM,
  season: 'biobuzz',
  hiveTipped: [false, false],
  bounds: (id) => objectLocalBounds(OBJECTS, id),
  exclusion: cameraExclusions(OBJECTS, 'robot').get(WEBCAM.id) ?? null
})
describe('4d C9: 첫 프레임 tags = 인스펙터 편집 자세 줄', () => {
  it('렌더러 빌더 → parseWorldSpec → PhysicsWorld의 첫 프레임 id 집합이 보이는 태그와 같다', () => {
    if (READING?.kind !== 'camera') throw new Error('camera')
    const visible = READING.visible.flatMap((group) => group.ids).sort((a, b) => a - b)
    expect(visible.length).toBeGreaterThan(0)
    expect(firstFrameIds(OBJECTS)).toEqual(visible)
  })
})

describe('4d C9 장면', () => {
  it('세계 설명에 웹캠 하나(렌즈 = 임시 웹캠 상자 앞면)가 들어가고 메인 검사를 통과한다', () => {
    const bounds = (id: string): ReturnType<typeof objectLocalBounds> =>
      objectLocalBounds(OBJECTS, id)
    const built = buildWorldSpec(OBJECTS, 'robot', SETTINGS, null, bounds)
    expect(built.spec!.cameras.map((c) => [c.device, c.model, c.mount.body])).toEqual([
      ['Webcam 1', 'logitechC920', -1]
    ])
    expect(built.cameras[0].inRobot.housing).toBe('front')
    expect(typeof parseWorldSpec(JSON.parse(JSON.stringify(built.spec)))).toBe('object')
  })
})

// 6c: 태그를 가리는 공 층. 가림의 기하는 shared 쪽 시험이 맡고, 여기서는 렌더러 층이 인스펙터 줄과 첫 프레임에 같이 들어가는지(같은
// 입력이면 같은 보이는 태그), 끄거나 시즌에 공이 없으면 6c 전과 같은지를 본다. 공이 실제로 태그를 가리는 경우(렌즈 앞 Preload
// Slot 공)는 진짜 광선으로 worldBallsCamerasFirstTick.test.ts가 맡는다.
describe('6c 통합: 공 층과 첫 프레임', () => {
  const read = (balls: ReturnType<typeof ballLayerFor>): number[] => {
    const model = cameraReadingModel({
      objects: OBJECTS,
      objectId: 'webcam',
      component: WEBCAM,
      season: 'biobuzz',
      hiveTipped: [false, false],
      bounds: (id) => objectLocalBounds(OBJECTS, id),
      exclusion: cameraExclusions(OBJECTS, 'robot').get(WEBCAM.id) ?? null,
      balls
    })
    if (model?.kind !== 'camera') throw new Error('camera')
    return model.visible.flatMap((group) => group.ids).sort((a, b) => a - b)
  }

  it('인스펙터(공 층 포함)의 보이는 태그 = 공을 넣은 세계의 첫 프레임 tags', () => {
    const layer = ballLayerFor(OBJECTS, 'robot', {
      season: 'biobuzz',
      hiveTipped: [false, false],
      gameElements: true
    })
    expect(layer).not.toBeNull()
    const { ids, spec } = firstFrame(OBJECTS, { elements: true })
    expect(spec.elements).toBeDefined()
    expect(ids).toEqual(read(layer))
    expect(ids!.length).toBeGreaterThanOrEqual(0)
  })

  it('층의 공 = 시뮬레이터 첫 틱의 공(HIVE 시작 상태 넷, 웹캠이 있는 세계에서도)', () => {
    for (const hive of [
      { red: 'start', blue: 'start' },
      { red: 'tipped', blue: 'start' },
      { red: 'start', blue: 'tipped' },
      { red: 'tipped', blue: 'tipped' }
    ] as const) {
      const sim = firstFrame(OBJECTS, { elements: true, hive }).atStart!
      const layer = ballLayerFor(OBJECTS, 'robot', {
        season: 'biobuzz',
        hiveTipped: [hive.red === 'tipped', hive.blue === 'tipped'],
        gameElements: true
      })!
      expect(layer.count).toBe(sim.length)
      sim.forEach((ball, i) => {
        expect(layer.centers[3 * i]).toBe(ball.position.x)
        expect(layer.centers[3 * i + 1]).toBe(ball.position.y)
        expect(layer.centers[3 * i + 2]).toBe(ball.position.z)
      })
    }
  })

  it("경기 요소를 끄거나 'none' 시즌이면 세계 설명에 공이 없고 층이 없으며 첫 프레임은 6c 전과 같다", () => {
    const before = firstFrame(OBJECTS)
    expect(before.spec.elements).toBeUndefined()
    const off = firstFrame(OBJECTS, { elements: false })
    expect(off.spec.elements).toBeUndefined()
    expect(off.ids).toEqual(before.ids)
    expect(
      ballLayerFor(OBJECTS, 'robot', {
        season: 'biobuzz',
        hiveTipped: [false, false],
        gameElements: false
      })
    ).toBeNull()
    const none = firstFrame(OBJECTS, { season: 'none', elements: true })
    expect(none.spec.elements).toBeUndefined()
    expect(
      ballLayerFor(OBJECTS, 'robot', {
        season: 'none',
        hiveTipped: [false, false],
        gameElements: true
      })
    ).toBeNull()
    // 층 없이 읽은 인스펙터 줄이 6c 전 값이다
    expect(read(null)).toEqual(before.ids)
  })
})
