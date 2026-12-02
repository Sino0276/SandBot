import type { TFunction } from 'i18next'
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { resolveElementType } from '../../../shared/sim/elements/elementData'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import { PhysicsWorld } from '../../../shared/sim/world'
import { parseWorldSpec, type Vec3 as SimVec3, type WorldSpec } from '../../../shared/sim/worldSpec'
import { sensorReadingModel, type SensorReadingModel } from '../editor/hardware/sensorReading'
import type { ComponentType } from '../hardware/catalog'
import { createComponent } from '../hardware/components'
import type { LocalBoundsLookup } from '../hardware/mounting'
import { defaultJoint } from '../scene/joint'
import type { HardwareComponent, SceneObject, SceneObjects, Vec3 } from '../scene/model'
import { robotObjectMatrix } from '../scene/robotMeshIndex'
import type { HiveState } from './playSettings'
import { ballLayerFor, robotPreloads, withElements } from './worldElements'
import { sensorExclusions, withSensorNoise, withSensorWarnings } from './worldSensors'
import { buildWorldSpec, runFieldOf, withRunField } from './worldSpec'

// 6c 통합(spec-6c §5-5): 센서가 공을 실제로 보는 경우를 진짜 광선 코드로 본다. 렌더러 빌더(buildWorldSpec + withRunField +
// withSensorNoise + withElements, INIT의 playActions.worldFor와 같은 순서) → 메인과 같은 parseWorldSpec(JSON 왕복) →
// PhysicsWorld.step(0)의 첫 틱 입력이 인스펙터 "편집 자세 값"(sensorReadingModel + ballLayerFor)과 같다. 광선의 공 기하는 shared
// 쪽 시험(ballRays·rangeSensor·colorSensor)이 맡고, 여기서는 렌더러 층 = 시뮬레이터 t = 0의 공이라 두 값이 어긋나지 않는다는 것을 본다.

const DEG = Math.PI / 180
const keyT = ((key: string) => key) as unknown as TFunction
// 로봇 요: 0, 17°, 그리고 (−π, π] 밖의 값(저장된 회전은 감기지 않을 수 있다: 407°, −544°)
const YAWS = [0, 17 * DEG, 7.1, -9.5]
const SETTINGS = { batteryVoltage: 12 }
const BIOBUZZ = resolveSeason('biobuzz')
const POLLEN_R = resolveElementType(BIOBUZZ, 'pollen')!.radius
// 시험 센서 하우징: 반폭 1 cm 상자(하우징 앞면 = 피벗 ± 0.01 m)
const HOUSING = 0.01
const BOX: { min: SimVec3; max: SimVec3 } = {
  min: { x: -HOUSING, y: -HOUSING, z: -HOUSING },
  max: { x: HOUSING, y: HOUSING, z: HOUSING }
}
// 시작 HIVE 상태 넷(개인 실행 설정 hiveState)
const HIVE_STATES: readonly HiveState[] = [
  { red: 'start', blue: 'start' },
  { red: 'tipped', blue: 'start' },
  { red: 'start', blue: 'tipped' },
  { red: 'tipped', blue: 'tipped' }
]
const START_STATE = HIVE_STATES[0]

function object(
  id: string,
  kind: SceneObject['kind'],
  parentId: string | null,
  position: Vec3 = [0, 0, 0],
  extra: Partial<SceneObject> = {}
): SceneObject {
  return { id, name: id, kind, parentId, transform: { position, rotation: [0, 0, 0] }, ...extra }
}

const mesh = (geometryId: string): SceneObject['visual'] => ({
  type: 'mesh',
  geometryId,
  color: [1, 1, 1]
})

let componentCount = 0
function component(
  type: ComponentType,
  name: string,
  props: Record<string, string | number> = {}
): HardwareComponent {
  const base = createComponent(type, [], () => `k${componentCount++}`)
  return { ...base, name, props: { ...base.props, ...props } }
}

// 센서 오브젝트(형상 상자가 하우징)
const sensorPart = (
  id: string,
  parent: string,
  position: Vec3,
  type: 'distanceSensor' | 'colorSensor',
  name: string,
  props: Record<string, string | number> = {}
): SceneObject =>
  object(id, 'part', parent, position, {
    visual: mesh('box'),
    components: [component(type, name, props)]
  })

const lookup =
  (objects: SceneObjects): LocalBoundsLookup =>
  (id) =>
    objects[id]?.visual?.type === 'mesh' ? BOX : null

// Preload Slot 오브젝트(빈 그룹, 중심 = 오브젝트 피벗)
const slot = (id: string, parent: string, position: Vec3): SceneObject =>
  object(id, 'group', parent, position, { preload: { kind: 'pollen', center: [0, 0, 0] } })

const robot = (position: Vec3, yaw = 0): SceneObject => ({
  ...object('R', 'robot', null, position, {
    hardware: {
      className: 'BallBot',
      configName: 'Ball Bot',
      expansionHub: { enabled: false, address: 2 }
    }
  }),
  transform: { position, rotation: [0, 0, yaw] }
})

type Inputs = Record<string, Record<string, unknown>>
type FirstTickOptions = {
  season?: string
  // undefined: 6c 전과 같은 조립(경기 요소를 넣지 않는다). true·false: 실행 설정 gameElements로 withElements까지(INIT과 같은 순서)
  elements?: boolean
  hive?: HiveState
}

function firstTick(
  objects: SceneObjects,
  options: FirstTickOptions = {}
): { inputs: Inputs; bodies: Map<string, number>; spec: WorldSpec; world: PhysicsWorld } {
  const doc = { season: options.season ?? 'biobuzz' }
  const built = buildWorldSpec(objects, 'R', SETTINGS, null, lookup(objects))
  const runField = runFieldOf(doc, options.hive ?? START_STATE, options.elements)
  let result = withSensorNoise(withRunField(built, doc, runField, keyT), {
    sensorNoise: false,
    seed: 0
  })
  if (options.elements !== undefined) result = withElements(result, objects, 'R', runField, keyT)
  const parsed = parseWorldSpec(JSON.parse(JSON.stringify(result.spec)))
  if (typeof parsed === 'string') throw new Error(parsed)
  const world = new PhysicsWorld(parsed)
  const inputs = world.step(0, {}) as Inputs
  const bodies = new Map(result.sensors.map((s) => [s.name, s.body]))
  return { inputs, bodies, spec: parsed, world }
}

const layerOptions = (
  hive: HiveState = START_STATE,
  season = 'biobuzz'
): { season: string; hiveTipped: [boolean, boolean]; gameElements: boolean } => ({
  season,
  hiveTipped: [hive.red === 'tipped', hive.blue === 'tipped'],
  gameElements: true
})

// 인스펙터 줄(sensorReadingModel): 센서 오브젝트의 첫 컴포넌트. balls는 ballLayerFor가 만든 층(생략하면 공 없는 필드)
function inspector(
  objects: SceneObjects,
  objectId: string,
  extra: Partial<Parameters<typeof sensorReadingModel>[0]> = {}
): SensorReadingModel {
  const comp = objects[objectId].components![0]
  return sensorReadingModel({
    objects,
    objectId,
    component: comp,
    season: 'biobuzz',
    bounds: lookup(objects),
    exclusion: sensorExclusions(objects, 'R').get(comp.id) ?? null,
    loading: false,
    ...extra
  })!
}

const distanceOf = (model: SensorReadingModel): number | null => {
  if (model.kind !== 'distance') throw new Error(model.kind)
  return model.reading.distance
}

// 거리 센서 장치 하나의 첫 틱 값 = 인스펙터 값: 섀시는 정확히(toBe), 관절 하위는 1 mm
function expectSameDistance(
  device: string,
  sent: unknown,
  model: SensorReadingModel,
  exact: boolean
): void {
  const reading = distanceOf(model)
  const input = (sent as { distance: number | null }).distance
  expect(input === null, device).toBe(reading === null)
  if (input !== null && reading !== null) {
    if (exact) expect(input, device).toBe(reading)
    else expect(Math.abs(input - reading), device).toBeLessThanOrEqual(0.001)
  }
}

// ---- (a) 팀 Preload Slot POLLEN이 앞 거리 센서 바로 앞에 ----

// 로봇 R(1.2, 0)이 +X를 보고 서 있고 앞에 관중석 벽(안쪽 1.79286 m)이 있다. 거리 센서 셋이 모두 +X를 본다:
// - frontDist: 섀시, 앞 10 cm에 섀시 자리 공
// - liftDist: 리프트(직선 관절 +Z, 관절 몸체 0) 하위, 앞 15 cm에 섀시 자리 공
// - liftDist2: 리프트 하위, 앞 8 cm에 리프트 하위 자리 공(관절 몸체 0의 자리)
const GAP = [0.1, 0.15, 0.08] as const
function ballScene(yaw: number): SceneObjects {
  return {
    R: robot([1.2, 0, 0], yaw),
    fd: sensorPart('fd', 'R', [0.2, 0, 0.12], 'distanceSensor', 'frontDist'),
    slotA: slot('slotA', 'R', [0.2 + HOUSING + GAP[0] + POLLEN_R, 0, 0.12]),
    lift: object('lift', 'group', 'R', [0.1, -0.2, 0.05], {
      joint: { ...defaultJoint('prismatic'), axis: 'z' }
    }),
    liftFront: sensorPart('liftFront', 'lift', [0.1, 0, 0.07], 'distanceSensor', 'liftDist'),
    slotB: slot('slotB', 'R', [0.2 + HOUSING + GAP[1] + POLLEN_R, -0.2, 0.12]),
    liftFront2: sensorPart('liftFront2', 'lift', [0.1, -0.2, 0.07], 'distanceSensor', 'liftDist2'),
    slotC: slot('slotC', 'lift', [0.1 + HOUSING + GAP[2] + POLLEN_R, -0.2, 0.07])
  }
}
const BALL_SENSORS = [
  ['fd', 'frontDist', true],
  ['liftFront', 'liftDist', false],
  ['liftFront2', 'liftDist2', false]
] as const

describe('6c 통합 (a): Preload Slot 공이 앞 거리 센서에 보인다', () => {
  for (const yaw of YAWS) {
    it(`로봇 요 ${Math.round(yaw / DEG)}°: 첫 틱 distance = 인스펙터(공 층 포함), 공 없이 읽은 값보다 짧다`, () => {
      const objects = ballScene(yaw)
      const on = firstTick(objects, { elements: true })
      const off = firstTick(objects, { elements: false })
      const before = firstTick(objects)
      // 장착: 섀시 −1, 관절 몸체 0 둘(리프트 하위). 프리로드는 팀이 둔 자리 셋(자동 배치 없음: 자리 하나라도 있으면 팀 몫)
      expect(BALL_SENSORS.map(([, device]) => on.bodies.get(device))).toEqual([-1, 0, 0])
      expect(robotPreloads(objects, 'R', BIOBUZZ)).toMatchObject({ source: 'slots' })
      // 하이어라키(깊이 우선) 순서: slotA(섀시) → lift 하위 slotC(관절 몸체 0) → slotB(섀시)
      expect(on.spec.elements!.preloads.map((p) => p.body)).toEqual([-1, 0, -1])
      const layer = ballLayerFor(objects, 'R', layerOptions())!
      // 배치 30 + 팀 자리 셋 = 시뮬레이터 첫 틱의 공 수
      expect(layer.count).toBe(33)
      expect(on.world.elementSnapshot()).toHaveLength(33)

      BALL_SENSORS.forEach(([id, device, exact], k) => {
        const withLayer = inspector(objects, id, { balls: layer })
        // 인스펙터 = 첫 틱(섀시는 정확히, 관절 하위는 1 mm)
        expectSameDistance(device, on.inputs[device], withLayer, exact)
        const ball = distanceOf(withLayer)!
        // 센서가 보는 면이 공이고 거리는 하우징 앞면에서 공 앞면까지(평면 정면 값: 5/10/20 cm → 51/102/206 mm 꼴, 곡률 편향 ≤ 3 mm)
        expect(withLayer.kind === 'distance' && withLayer.reading.surface?.kind, device).toBe(
          'ball'
        )
        expect(ball, device).toBeGreaterThanOrEqual(GAP[k] - 0.001)
        expect(ball, device).toBeLessThanOrEqual(GAP[k] + 0.004)
        // 공을 끄면(실행 설정 gameElements false) 같은 장면의 값이 벽까지다(범위 밖이면 null): 공 값보다 훨씬 길고, 공 없이 읽은
        // 인스펙터 값과 같다. 공을 넣지 않은 6c 전 조립과 입력이 같다(끈 실행 = 공 없는 세계)
        const wall = distanceOf(inspector(objects, id))
        expect(wall === null || wall > ball + 0.2, `${device} ${wall}`).toBe(true)
        expectSameDistance(device, off.inputs[device], inspector(objects, id), exact)
        expect(off.inputs[device]).toEqual(before.inputs[device])
        expect(off.spec.elements).toBeUndefined()
        const offDistance = (off.inputs[device] as { distance: number | null }).distance
        expect(
          offDistance === null || offDistance > (on.inputs[device] as { distance: number }).distance
        ).toBe(true)
      })
    })
  }
})

// ---- (a) 자동 프리로드: 팀 자리가 없는 로봇의 앞 거리 센서 ----

describe('6c 통합 (a): 자동 프리로드 POLLEN 넷이 t = 0에 앞 거리 센서에 보인다', () => {
  // 팀 Preload Slot이 없는 로봇: 앞면 가운데 네 자리가 외곽(18 in 대체 상자) 앞 r + `SLOT_GAP`(0.5 mm) 밖 바닥(z = r)에 놓인다
  const bare = (yaw: number): SceneObjects => ({ R: robot([1.2, 0, 0], yaw) })
  for (const yaw of YAWS) {
    it(`로봇 요 ${Math.round(yaw / DEG)}°: 두 번째 자리 공을 향한 센서의 인스펙터 값 = 첫 틱 입력, 끄면 공이 없다`, () => {
      const base = bare(yaw)
      const preloads = robotPreloads(base, 'R', BIOBUZZ)
      expect(preloads).toMatchObject({ source: 'auto', face: 'front' })
      expect(preloads.slots).toHaveLength(4)
      const target = preloads.slots[1].inRobot
      // 센서: 그 공 앞 12 cm(하우징 앞면 기준)에서 +X를 본다(로봇 외곽 안, 바닥 높이 = 공 중심)
      const objects: SceneObjects = {
        ...base,
        fd: sensorPart(
          'fd',
          'R',
          [target.x - POLLEN_R - 0.12 - HOUSING, target.y, target.z],
          'distanceSensor',
          'frontDist'
        )
      }
      const on = firstTick(objects, { elements: true })
      const off = firstTick(objects, { elements: false })
      // 자동 프리로드가 세계에 들어갔다(자리 4 + 배치 30)
      expect(on.spec.elements!.preloads).toHaveLength(4)
      expect(on.world.elementSnapshot()).toHaveLength(34)
      const layer = ballLayerFor(objects, 'R', layerOptions())!
      expect(layer.count).toBe(34)
      const model = inspector(objects, 'fd', { balls: layer })
      expectSameDistance('frontDist', on.inputs.frontDist, model, true)
      expect(model.kind === 'distance' && model.reading.surface?.kind).toBe('ball')
      const ball = distanceOf(model)!
      expect(ball).toBeGreaterThanOrEqual(0.12 - 0.001)
      expect(ball).toBeLessThanOrEqual(0.12 + 0.004)
      // 끈 실행은 공이 없다: 같은 장면의 값은 인스펙터(공 층 없음) = 첫 틱이고 공 값보다 길거나 범위 밖이다
      expect(off.spec.elements).toBeUndefined()
      expectSameDistance('frontDist', off.inputs.frontDist, inspector(objects, 'fd'), true)
      const wall = (off.inputs.frontDist as { distance: number | null }).distance
      expect(wall === null || wall > ball + 0.1).toBe(true)
    })
  }

  it('센서가 외곽 앞면 가장자리에 있어도(공이 3.6 cm 앞) 값이 인스펙터와 같다', () => {
    const base: SceneObjects = { R: robot([1.2, 0, 0]) }
    const target = robotPreloads(base, 'R', BIOBUZZ).slots[1].inRobot
    const objects: SceneObjects = {
      ...base,
      fd: sensorPart(
        'fd',
        'R',
        [0.2286 - HOUSING, target.y, target.z],
        'distanceSensor',
        'frontDist'
      )
    }
    const on = firstTick(objects, { elements: true })
    const model = inspector(objects, 'fd', {
      balls: ballLayerFor(objects, 'R', layerOptions())
    })
    expectSameDistance('frontDist', on.inputs.frontDist, model, true)
    expect(model.kind === 'distance' && model.reading.surface?.kind).toBe('ball')
  })
})

// ---- (b) 프리로드 호퍼 안 컬러 센서 ----

// 로봇 위 바구니(빈 그룹 hopper) 안에 Preload Slot 넷(y 방향 한 줄, 6a intakeScene과 같은 배치). 컬러 센서 둘이 호퍼 안 공을 본다:
// - topColor: 둘째 자리 공 위 2 cm에서 아래를 본다
// - sideColor: 첫 자리 공 옆 1.2 cm에서 +Y를 본다
const SLOT_PITCH = 2 * POLLEN_R + 0.003
const SLOT_Z = 0.2 + POLLEN_R + 0.001 - 0.25
// 배경(공 없음): REV 컬러 센서 축이 빗나갈 때 4c 값(r, g, b, PS)
const BACKGROUND = { red: 79, green: 85, blue: 55, proximity: 27 }
function hopperScene(yaw: number): SceneObjects {
  const objects: SceneObjects = {
    R: robot([1.2, 0, 0], yaw),
    hopper: object('hopper', 'group', 'R', [-0.1, 0, 0.25]),
    topColor: sensorPart(
      'topColor',
      'hopper',
      [0, (1 - 1.5) * SLOT_PITCH, SLOT_Z + POLLEN_R + HOUSING + 0.02],
      'colorSensor',
      'topColor',
      { aimPitch: -Math.PI / 2 }
    ),
    sideColor: sensorPart(
      'sideColor',
      'hopper',
      [0, (0 - 1.5) * SLOT_PITCH - POLLEN_R - 0.012 - HOUSING, SLOT_Z],
      'colorSensor',
      'sideColor',
      { aimYaw: Math.PI / 2, aimPitch: 0 }
    )
  }
  for (let k = 0; k < 4; k++)
    objects[`slot${k}`] = slot(`slot${k}`, 'hopper', [0, (k - 1.5) * SLOT_PITCH, SLOT_Z])
  return objects
}

type ColorKeys = 'red' | 'green' | 'blue' | 'proximity'
const COLOR_KEYS: readonly ColorKeys[] = ['red', 'green', 'blue', 'proximity']
const colorOf = (model: SensorReadingModel): Record<ColorKeys, number> => {
  if (model.kind !== 'color') throw new Error(model.kind)
  const { red, green, blue, proximity } = model.reading
  return { red, green, blue, proximity }
}

describe('6c 통합 (b): 프리로드 호퍼 안 컬러 센서가 POLLEN을 본다', () => {
  for (const yaw of YAWS) {
    it(`로봇 요 ${Math.round(yaw / DEG)}°: r·g·b·proximity가 배경과 다르고 인스펙터와 정확히 같다`, () => {
      const objects = hopperScene(yaw)
      const on = firstTick(objects, { elements: true })
      const off = firstTick(objects, { elements: false })
      expect(on.spec.elements!.preloads).toHaveLength(4)
      const layer = ballLayerFor(objects, 'R', layerOptions())!
      for (const [id, device] of [
        ['topColor', 'topColor'],
        ['sideColor', 'sideColor']
      ] as const) {
        const seen = inspector(objects, id, { balls: layer })
        const none = inspector(objects, id)
        expect(on.bodies.get(device)).toBe(-1)
        // 섀시 센서: 첫 틱 입력 = 인스펙터(공 층), 끈 실행 = 인스펙터(공 층 없음)
        for (const key of COLOR_KEYS) {
          expect(on.inputs[device][key], `${device}.${key}`).toBe(colorOf(seen)[key])
          expect(off.inputs[device][key], `off ${device}.${key}`).toBe(colorOf(none)[key])
        }
        // 공이 보이는 값: 맞은 면이 POLLEN이고 근접 값이 배경 27보다 훨씬 크며 r·g·b가 배경과 다르다(POLLEN은 노랑: r·g > b)
        expect(seen.kind === 'color' && seen.reading.surface?.kind, device).toBe('ball')
        const values = colorOf(seen)
        expect(values.proximity, device).toBeGreaterThan(BACKGROUND.proximity * 5)
        expect(values.red, device).not.toBe(BACKGROUND.red)
        expect(values.green, device).not.toBe(BACKGROUND.green)
        expect(values.blue, device).not.toBe(BACKGROUND.blue)
        expect(values.red, device).toBeGreaterThan(values.blue)
        expect(values.green, device).toBeGreaterThan(values.blue)
        // 끄면 배경에 가깝다(축이 6 in 안에서 공을 맞지 않고, 바닥 발자국 몇 점만 섞인다): 근접 값이 공을 본 값보다 훨씬 작다
        expect(colorOf(none).proximity, device).toBeLessThanOrEqual(BACKGROUND.proximity + 10)
        expect(colorOf(none).proximity, device).toBeLessThan(values.proximity / 5)
      }
    })
  }
})

// ---- (c) 경기 요소를 끄거나 공이 없는 시즌 ----

describe('6c 통합: 층에 들어가는 자리 = 세계 설명에 들어가는 자리(끈 자리·바닥 아래·한도 밖)', () => {
  it('끈 자리와 바닥 아래 자리는 빠지고 켠 자리는 4개까지만(뒤 자리가 대신 들어오지 않는다): 층 = 시뮬레이터 첫 틱의 공', () => {
    const at = (x: number, z: number): Vec3 => [x, 0.1 * x, z]
    const objects: SceneObjects = {
      R: robot([-0.4, 0.3, 0], 0.4),
      s0: slot('s0', 'R', at(0.1, 0.2)),
      s1: {
        ...slot('s1', 'R', at(0.2, 0.2)),
        preload: { kind: 'pollen', center: [0, 0, 0], enabled: false }
      },
      s2: slot('s2', 'R', at(0.3, 0.005)),
      s3: slot('s3', 'R', at(0.4, 0.2)),
      s4: slot('s4', 'R', at(0.5, 0.2)),
      s5: slot('s5', 'R', at(0.6, 0.2)),
      s6: slot('s6', 'R', at(0.7, 0.2))
    }
    const preloads = robotPreloads(objects, 'R', BIOBUZZ)
    expect([...preloads.exclusions]).toEqual([
      ['s1', 'disabled'],
      ['s2', 'belowFloor'],
      ['s5', 'tooMany'],
      ['s6', 'tooMany']
    ])
    expect(preloads.slots.map((entry) => entry.objectId)).toEqual(['s0', 's3', 's4'])
    const on = firstTick(objects, { elements: true })
    const layer = ballLayerFor(objects, 'R', layerOptions())!
    const sim = on.world.elementSnapshot()!
    expect(sim).toHaveLength(33)
    expect(layer.count).toBe(33)
    sim.forEach((ball, i) => {
      expect(layer.centers[3 * i]).toBe(ball.position.x)
      expect(layer.centers[3 * i + 1]).toBe(ball.position.y)
      expect(layer.centers[3 * i + 2]).toBe(ball.position.z)
    })
  })
})

describe('6c 통합 (c): 경기 요소를 끄거나 시즌에 공이 없으면 6c 전 값 그대로다', () => {
  const scenes: [string, SceneObjects, string[]][] = [
    ['팀 Preload Slot 공 장면', ballScene(0), ['fd', 'liftFront', 'liftFront2']],
    ['호퍼 컬러 장면', hopperScene(0), ['topColor', 'sideColor']]
  ]
  for (const [name, objects, ids] of scenes) {
    it(`${name}: 끄면·'none'이면 층이 없고 세계에 공이 없으며 입력은 공 없는 조립과 같다`, () => {
      const before = firstTick(objects)
      expect(before.spec.elements).toBeUndefined()
      for (const options of [
        { season: 'biobuzz', elements: false },
        { season: 'none', elements: true }
      ]) {
        const tick = firstTick(objects, options)
        expect(tick.spec.elements, JSON.stringify(options)).toBeUndefined()
        expect(tick.world.elementSnapshot()).toBeNull()
        expect(
          ballLayerFor(objects, 'R', {
            season: options.season,
            hiveTipped: [false, false],
            gameElements: options.elements
          }),
          JSON.stringify(options)
        ).toBeNull()
        if (options.season === 'biobuzz') expect(tick.inputs).toEqual(before.inputs)
        // 층 없이 읽은 인스펙터 값 = 첫 틱 입력(섀시 센서는 정확히)
        for (const id of ids) {
          const device = objects[id].components![0].name
          if (tick.bodies.get(device) !== -1) continue
          const model = inspector(objects, id, { season: options.season as 'biobuzz' | 'none' })
          if (model.kind === 'distance')
            expectSameDistance(device, tick.inputs[device], model, true)
          else
            for (const key of COLOR_KEYS)
              expect(tick.inputs[device][key], `${options.season} ${device}.${key}`).toBe(
                colorOf(model)[key]
              )
        }
      }
      // 모르는 시즌 문자열도 공이 없다(표시·시뮬레이터는 'none' 처리)
      expect(
        ballLayerFor(objects, 'R', {
          season: 'someFutureSeason',
          hiveTipped: [false, false],
          gameElements: true
        })
      ).toBeNull()
    })
  }

  it('개인 설정이 켜져 있어도 시즌이 없으면 인스펙터 값이 층 없이 읽은 값과 같다(층을 넘겨도 null이면 같은 계산)', () => {
    const objects = ballScene(0)
    const none = inspector(objects, 'fd', { season: 'none' })
    const withNull = inspector(objects, 'fd', { season: 'none', balls: null })
    expect(withNull).toEqual(none)
  })
})

// ---- 한계: FLOWER 안의 공은 봉투 상자에 가려 밖의 센서에는 보이지 않는다(spec-6c §0) ----

describe('6c 통합: FLOWER 안 POLLEN은 밖 센서에 보이지 않고 상자 안 센서에는 보인다', () => {
  // 빨강 벽 FLOWER(`<3>`): 봉투 상자 X [0.5187, 0.6697] × Y [−1.7929, −1.667] × Z [0, 0.575], 안의 POLLEN 기둥은 (0.5942, −1.7283)에서
  // 높이 3.55·10.7·17.8·24.9 cm. 로봇 R은 원점·요 0이라 로봇 좌표 = 필드 좌표다
  const objects: SceneObjects = {
    R: robot([0, 0, 0]),
    // 상자 밖(안쪽 +Y 방향 36 cm)에서 −Y로 둘째 공 높이를 본다
    outside: sensorPart('outside', 'R', [0.5942, -1.3, 0.1066], 'distanceSensor', 'outside', {
      aimYaw: -Math.PI / 2
    }),
    // 상자 안(−Y 면에서 8 mm 안, 하우징 앞면은 1 cm 더 안)에서 같은 방향: 광선은 자기가 들어 있는 상자에 막히지 않고 공 앞면을 본다
    inside: sensorPart('inside', 'R', [0.5942, -1.675, 0.1066], 'distanceSensor', 'inside', {
      aimYaw: -Math.PI / 2
    })
  }

  it('밖 센서의 값은 공이 있어도 없어도 같고 맞은 면이 FLOWER 상자다. 안 센서는 공 앞면을 본다(첫 틱 = 인스펙터)', () => {
    const on = firstTick(objects, { elements: true })
    const off = firstTick(objects, { elements: false })
    const layer = ballLayerFor(objects, 'R', layerOptions())!
    const outside = inspector(objects, 'outside', { balls: layer })
    const outsideNone = inspector(objects, 'outside')
    if (outside.kind !== 'distance' || outsideNone.kind !== 'distance') throw new Error('sensor')
    expect(outside.reading).toEqual(outsideNone.reading)
    expect(outside.reading.surface?.kind).toBe('structure')
    expectSameDistance('outside', on.inputs.outside, outside, true)
    expect(on.inputs.outside).toEqual(off.inputs.outside)

    const inside = inspector(objects, 'inside', { balls: layer })
    expect(inside.kind === 'distance' && inside.reading.surface?.kind).toBe('ball')
    expectSameDistance('inside', on.inputs.inside, inside, true)
    // 공 앞면은 하우징 앞면(피벗 1 cm 앞) 앞 0.8 cm(0.0078 m)
    expect(distanceOf(inside)!).toBeGreaterThan(0.005)
    expect(distanceOf(inside)!).toBeLessThan(0.012)
    // 끄면 안 센서는 상자 밖의 먼 곳(필드 벽 안쪽 면)을 본다(상자 안 광선은 자기 상자에 막히지 않는다)
    expectSameDistance('inside', off.inputs.inside, inspector(objects, 'inside'), true)
    expect(distanceOf(inside)!).toBeLessThan(
      (off.inputs.inside as { distance: number | null }).distance ?? Infinity
    )
  })
})

// ---- (d) HIVE 시작 상태: 위로 향한 CELL의 NECTAR만 바뀐다 ----

// 로봇 R이 필드 중앙(HIVE 사이)에 서 있고 센서가 CELL의 NECTAR 높이(z 1.2663)를 본다(센서 장착 높이는 시험이 정한다: 센서 모델은
// 로봇 높이를 따지지 않는다). 빨강·파랑 위 CELL의 NECTAR는 시작 상태에서 빨강 +X·파랑 −X(HIVE 몸체가 시작 각)이고 넘어간 상태는
// 그 HIVE의 CELL이 반대쪽(−X·+X)이다.
// - nectarRed: 빨강 NECTAR 가운데 공(y −0.4428)을 +X로 본다 — 빨강 시작이면 앞 0.243 m, 넘어갔으면 −0.243 m라 뒤
// - nectarBlue: 파랑 NECTAR 가운데 공(y +0.4428)을 −X로 본다 — 파랑 시작이면 앞 −0.243 m, 넘어갔으면 +0.243 m라 뒤
// - nectarColor: 빨강 NECTAR 앞 1.2 cm의 컬러 센서(+X)
// - garden: 빨강 GARDEN 공 앞(1.5, −1.544, 0.0355)에서 +X(HIVE와 관계없는 공)
function hiveScene(): SceneObjects {
  return {
    R: robot([0, 0, 0]),
    nectarRed: sensorPart('nectarRed', 'R', [0, -0.4428, 1.2663], 'distanceSensor', 'nectarRed'),
    nectarBlue: sensorPart('nectarBlue', 'R', [0, 0.4428, 1.2663], 'distanceSensor', 'nectarBlue', {
      aimYaw: Math.PI
    }),
    nectarColor: sensorPart(
      'nectarColor',
      'R',
      [0.175, -0.4428, 1.2663],
      'colorSensor',
      'nectarColor',
      {
        aimPitch: 0
      }
    ),
    garden: sensorPart('garden', 'R', [1.5, -1.544, POLLEN_R], 'distanceSensor', 'garden')
  }
}
const NECTAR_R = resolveElementType(BIOBUZZ, 'nectarRed')!.radius

describe('6c 통합 (d): HIVE 시작 상태는 위로 향한 CELL의 NECTAR 보임만 바꾼다', () => {
  const objects = hiveScene()
  const base = firstTick(objects, { elements: true, hive: HIVE_STATES[0] })
  const tipped = (hive: HiveState, color: 'red' | 'blue'): boolean => hive[color] === 'tipped'

  for (const hive of HIVE_STATES) {
    it(`시작 상태 ${JSON.stringify(hive)}: 첫 틱 = 인스펙터(섀시 센서 정확히), 바뀌는 센서는 그 색 HIVE의 것만`, () => {
      const tick = firstTick(objects, { elements: true, hive })
      const layer = ballLayerFor(objects, 'R', layerOptions(hive))!
      // 공 수는 어느 시작 상태에서나 같고(위로 향한 CELL마다 NECTAR 3), 배치 GARDEN·FLOWER(공 0–23)는 그대로이며 NECTAR(24–29)만 옮겨진다
      expect(layer.count).toBe(34)
      const balls = tick.world.elementSnapshot()!
      const start = base.world.elementSnapshot()!
      expect(balls).toHaveLength(start.length)
      balls.slice(0, 24).forEach((ball, i) => expect(ball.position).toEqual(start[i].position))
      balls.slice(24, 30).forEach((ball, i) => {
        expect(ball.kind).toBe(start[24 + i].kind)
        expect(ball.position.y).toBe(start[24 + i].position.y)
        expect(ball.position.z).toBe(start[24 + i].position.z)
      })
      // 인스펙터(같은 시작 상태의 층) = 첫 틱 입력
      for (const id of ['nectarRed', 'nectarBlue', 'garden'] as const) {
        const device = objects[id].components![0].name
        expectSameDistance(
          device,
          tick.inputs[device],
          inspector(objects, id, { balls: layer }),
          true
        )
      }
      const color = inspector(objects, 'nectarColor', { balls: layer })
      for (const key of COLOR_KEYS)
        expect(tick.inputs.nectarColor[key], `nectarColor.${key}`).toBe(colorOf(color)[key])

      // 빨강 NECTAR 센서: 빨강 HIVE가 시작이면 앞 NECTAR(0.243 − 반지름 − 하우징 0.01 앞)를 보고, 넘어갔으면 앞에 공이 없다
      const red = tick.inputs.nectarRed as { distance: number | null }
      const redModel = inspector(objects, 'nectarRed', { balls: layer })
      if (tipped(hive, 'red')) {
        expect(red.distance).toBeNull()
        expect(tick.inputs.nectarColor.proximity).toBeLessThan(40)
      } else {
        expect(redModel.kind === 'distance' && redModel.reading.surface).toMatchObject({
          kind: 'ball',
          element: 'nectarRed'
        })
        const gap = 0.243 - NECTAR_R - HOUSING
        expect(red.distance!).toBeGreaterThanOrEqual(gap - 0.001)
        // 작은 구 위 ToF의 곡률 편향(19 cm에서 +6 mm 안쪽, spec-6c §2.1)
        expect(red.distance!).toBeLessThanOrEqual(gap + 0.008)
        expect(tick.inputs.nectarColor.proximity).toBeGreaterThan(200)
      }
      // 파랑 NECTAR 센서도 같다(파랑 HIVE의 상태만 따른다)
      const blue = tick.inputs.nectarBlue as { distance: number | null }
      if (tipped(hive, 'blue')) expect(blue.distance).toBeNull()
      else {
        const model = inspector(objects, 'nectarBlue', { balls: layer })
        expect(model.kind === 'distance' && model.reading.surface).toMatchObject({
          kind: 'ball',
          element: 'nectarBlue'
        })
        expect(blue.distance!).toBeGreaterThan(0.18)
      }
      // 빨강·파랑 GARDEN과 HIVE 상태는 관계없다: GARDEN 앞 센서는 어느 상태에서나 같은 값(그 공)
      expect(tick.inputs.garden).toEqual(base.inputs.garden)
      expect(redModel.kind).toBe('distance')
    })
  }

  it('한 HIVE만 넘어가면 다른 쪽 센서 값은 그대로다(빨강 넘어감: 파랑 센서 불변, 파랑 넘어감: 빨강 센서·컬러 불변)', () => {
    const redTipped = firstTick(objects, { elements: true, hive: HIVE_STATES[1] })
    expect(redTipped.inputs.nectarBlue).toEqual(base.inputs.nectarBlue)
    expect(redTipped.inputs.nectarRed).not.toEqual(base.inputs.nectarRed)
    const blueTipped = firstTick(objects, { elements: true, hive: HIVE_STATES[2] })
    expect(blueTipped.inputs.nectarRed).toEqual(base.inputs.nectarRed)
    expect(blueTipped.inputs.nectarColor).toEqual(base.inputs.nectarColor)
    expect(blueTipped.inputs.nectarBlue).not.toEqual(base.inputs.nectarBlue)
  })
})

// ---- 틀 합성 퍼즈: 회전·앵커가 있는 중첩 관절 아래의 센서와 Preload Slot ----

// 고정 시드 퍼즈: 로봇 자세·관절 오브젝트의 회전·앵커·축·종류, 센서와 자리의 부모(섀시·관절 1·관절 2·관절 3)를 무작위로 잡은 장면에서
// (센서 조준은 로봇 좌표라 부모 회전과 관계없다) 센서마다 조준 방향 앞에 Preload Slot 공을 놓는다. 렌더러 층(편집 자세 로봇 좌표)과
// 시뮬레이터의 첫 틱 공(관절 몸체 틀 왕복)이 같은 자리이고, 첫 틱 센서 값이 인스펙터 줄과 1 mm·1 count 안에서 같다. 회전 순서(ZYX)·앵커·
// 부모 사슬 합성 규칙이 렌더러와 시뮬레이터에서 어긋나면 여기서 잡힌다.
// ---- 범위 밖 거리 센서는 공 안내를 내지 않는다(6c 리뷰) ----

describe('6c 통합: 거리 센서가 범위 밖이면 worldSensorSeesBall이 없다', () => {
  // 앞 센서 하나와 그 앞 gap 만큼 떨어진 팀 자리 공 하나(로봇 R은 +X를 본다). 공 앞면까지의 거리가 gap이다. 로봇은 벽에서 먼
  // 열린 자리(x = −0.9)에 둔다: 벽·구조물이 센서 값 대신 맞은 면이 되지 않게
  const sceneAt = (gap: number): SceneObjects => ({
    R: robot([-0.9, 0, 0]),
    fd: sensorPart('fd', 'R', [0.2, 0, 0.12], 'distanceSensor', 'frontDist'),
    slotA: slot('slotA', 'R', [0.2 + HOUSING + gap + POLLEN_R, 0, 0.12])
  })
  const noticesOf = (objects: SceneObjects): string[] => {
    const layer = ballLayerFor(objects, 'R', layerOptions())
    const built = buildWorldSpec(objects, 'R', SETTINGS, null, lookup(objects))
    const warned = withSensorWarnings(built, objects, String, () => null, 'biobuzz', layer)
    return warned.warnings
      .filter((warning) => warning.key === 'worldSensorSeesBall')
      .map((warning) => String(warning.params.name))
  }

  it('공이 10 cm 앞이면 값이 있고 안내가 한 번 뜬다(기준)', () => {
    const objects = sceneAt(0.1)
    const model = inspector(objects, 'fd', { balls: ballLayerFor(objects, 'R', layerOptions()) })
    expect(distanceOf(model)).not.toBeNull()
    expect(noticesOf(objects)).toEqual(['frontDist'])
  })

  it('공이 사용 가능 범위(POLLEN 약 0.55 m) 밖 0.6 m 앞이면 맞은 면은 공이어도 값이 null이라 안내가 없다', () => {
    const objects = sceneAt(0.6)
    const layer = ballLayerFor(objects, 'R', layerOptions())!
    const model = inspector(objects, 'fd', { balls: layer })
    // 인스펙터: 맞은 면은 공이지만 신호가 약해 범위 밖(null), 첫 틱 입력도 null
    expect(model.kind === 'distance' && model.reading.surface?.kind).toBe('ball')
    expect(distanceOf(model)).toBeNull()
    const tick = firstTick(objects, { elements: true })
    expect((tick.inputs.frontDist as { distance: number | null }).distance).toBeNull()
    expect(noticesOf(objects)).toEqual([])
  })
})

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 퍼즈 장면의 센서·자리 수(MAX_PRELOADS와 같다: 자리가 모두 쓰인다)
const MAX_FUZZ_SLOTS = 4

type FuzzSensor = { id: string; device: string; kind: 'distance' | 'color' }

// quarterTurns: 관절 사슬 앞에 CAD 루트처럼 90° 단위로 돌린 그룹(정렬 회전)을 두고 높이 2 m 위에 둔다(어떤 회전에서도 바닥 아래가 없게)
function fuzzScene(
  seed: number,
  quarterTurns = false
): { objects: SceneObjects; sensors: FuzzSensor[] } {
  const next = mulberry32(seed)
  const between = (a: number, b: number): number => a + (b - a) * next()
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]
  const vec = (r: number, z0 = 0, z1 = z0): Vec3 => [
    between(-r, r),
    between(-r, r),
    between(z0, z1)
  ]
  const tilt = (r: number): Vec3 => [between(-r, r), between(-r, r), between(-Math.PI, Math.PI)]
  const objects: SceneObjects = {
    R: robot([between(-0.6, 0.6), between(-0.6, 0.6), 0], between(-Math.PI, Math.PI))
  }
  // 관절 사슬: 섀시 → (CAD 정렬 그룹) → 관절 1 → 관절 2 → 관절 3(앞 관절의 하위, 회전·앵커 무작위)
  const frames = ['R']
  if (quarterTurns) {
    const quarter = [0, Math.PI / 2, Math.PI, -Math.PI / 2]
    objects.cad = {
      ...object('cad', 'group', 'R'),
      transform: {
        position: vec(0.1, 2, 2.2),
        rotation: [pick(quarter), pick(quarter), pick(quarter)]
      }
    }
    frames.push('cad')
  }
  for (let k = 1; k <= 3; k++) {
    const kind = pick(['revolute', 'prismatic'] as const)
    const id = `j${k}`
    objects[id] = {
      ...object(id, 'group', frames[frames.length - 1]),
      transform: {
        position: k === 1 ? vec(0.1, 0.5, 0.7) : vec(0.1),
        rotation: tilt(0.6)
      },
      joint: {
        ...defaultJoint(kind),
        axis: pick(['x', 'y', 'z'] as const),
        axisSign: pick([1, -1] as const),
        anchor: vec(0.05)
      }
    }
    frames.push(id)
  }
  // 센서 넷(거리·컬러 번갈아): 부모 무작위, 로컬 위치·회전 무작위(CAD 회전은 조준과 관계없다), 조준은 로봇 좌표
  const sensors: FuzzSensor[] = []
  const aims: { id: string; yaw: number; pitch: number; gap: number }[] = []
  for (let k = 0; k < MAX_FUZZ_SLOTS; k++) {
    const id = `s${k}`
    const distance = k % 2 === 0
    const yaw = between(-Math.PI, Math.PI)
    const pitch = between(-0.3, 0.3)
    objects[id] = {
      ...object(id, 'part', pick(frames)),
      transform: { position: vec(0.08, 0.25, 0.35), rotation: tilt(0.5) },
      components: [
        component(distance ? 'distanceSensor' : 'colorSensor', `s${k}`, {
          aimYaw: yaw,
          aimPitch: pitch
        })
      ]
    }
    sensors.push({ id, device: `s${k}`, kind: distance ? 'distance' : 'color' })
    aims.push({ id, yaw, pitch, gap: distance ? 0.1 : 0.02 })
  }
  // 센서 원점(하우징 형상이 없어 피벗)에서 조준 방향으로 gap + r 떨어진 곳에 자리(부모 무작위). 자리는 부모 로컬 좌표다
  for (const { id, yaw, pitch, gap } of aims) {
    const origin = new Vector3().applyMatrix4(robotObjectMatrix(objects, 'R', id)!)
    const dir = new Vector3(
      Math.cos(pitch) * Math.cos(yaw),
      Math.cos(pitch) * Math.sin(yaw),
      Math.sin(pitch)
    )
    const target = origin.clone().addScaledVector(dir, gap + POLLEN_R)
    const parent = pick(frames)
    const local = target.applyMatrix4(robotObjectMatrix(objects, 'R', parent)!.clone().invert())
    objects[`slot-${id}`] = slot(`slot-${id}`, parent, [local.x, local.y, local.z])
  }
  return { objects, sensors }
}

describe('6c 통합: 회전·앵커가 있는 중첩 관절 아래의 센서와 Preload Slot(고정 시드 퍼즈)', () => {
  let seesBall = 0
  let total = 0
  const cases = [
    ...Array.from({ length: 40 }, (_, k) => ({ seed: k + 1, quarterTurns: false })),
    ...Array.from({ length: 40 }, (_, k) => ({ seed: 1000 + k, quarterTurns: true }))
  ]
  for (const { seed, quarterTurns } of cases) {
    it(`시드 ${seed}${quarterTurns ? '(90° 단위 CAD 정렬 그룹 아래)' : ''}: 층의 공 = 시뮬레이터 첫 틱의 공(1e-9 m), 첫 틱 센서 값 = 인스펙터(1 mm·1 count)`, () => {
      const { objects, sensors } = fuzzScene(seed, quarterTurns)
      const on = firstTick(objects, { elements: true })
      const layer = ballLayerFor(objects, 'R', layerOptions())!
      const sim = on.world.elementSnapshot()!
      expect(layer.count).toBe(sim.length)
      expect(sim.length).toBe(30 + MAX_FUZZ_SLOTS)
      sim.forEach((ball, i) => {
        expect(layer.kinds[i]).toBe(ball.kind)
        for (const [k, axis] of (['x', 'y', 'z'] as const).entries())
          expect(
            Math.abs(layer.centers[3 * i + k] - ball.position[axis]),
            `공 ${i} ${axis}`
          ).toBeLessThan(1e-9)
      })
      for (const sensor of sensors) {
        const model = inspector(objects, sensor.id, { balls: layer })
        const input = on.inputs[sensor.device]
        expect(input, sensor.device).toBeDefined()
        total++
        if (model.kind === 'distance') {
          const sent = input.distance as number | null
          expect(sent === null, sensor.device).toBe(model.reading.distance === null)
          if (sent !== null)
            expect(Math.abs(sent - model.reading.distance!)).toBeLessThanOrEqual(0.001 + 1e-12)
          if (model.reading.surface?.kind === 'ball') seesBall++
        } else if (model.kind === 'color') {
          for (const key of COLOR_KEYS)
            expect(
              Math.abs((input[key] as number) - colorOf(model)[key]),
              `${sensor.device}.${key}`
            ).toBeLessThanOrEqual(1)
          if (model.reading.surface?.kind === 'ball') seesBall++
        } else throw new Error(`${sensor.device} 빠짐`)
      }
      // INIT의 Console 안내(withSensorWarnings, 관절 하위 센서도 편집 자세 로봇 좌표로 읽는다)는 인스펙터가 맞는 면이 공이라고 한
      // 센서에만 뜬다(하이어라키 순서)
      const built = buildWorldSpec(objects, 'R', SETTINGS, null, lookup(objects))
      const warned = withSensorWarnings(
        built,
        objects,
        (meters) => String(meters),
        () => null,
        'biobuzz',
        layer
      )
      const named = warned.warnings
        .filter((warning) => warning.key === 'worldSensorSeesBall')
        .map((warning) => String(warning.params.name))
      const expected = sensors
        .filter((sensor) => {
          const model = inspector(objects, sensor.id, { balls: layer })
          if (model.kind === 'excluded') return false
          // 거리 센서가 범위 밖(null)이면 맞은 면이 공이어도 안내가 없다(첫 값이 공 거리가 아니다)
          if (model.kind === 'distance' && model.reading.distance === null) return false
          return model.reading.surface?.kind === 'ball'
        })
        .map((sensor) => sensor.device)
      // 안내 순서는 하이어라키(깊이 우선) 센서 순서라 집합으로 비교한다
      expect([...named].sort()).toEqual([...expected].sort())
    })
  }
  it('퍼즈 장면에서 센서 대부분이 놓은 공을 실제로 본다(퍼즈가 비어 있지 않다)', () => {
    expect(total).toBeGreaterThan(0)
    expect(seesBall / total).toBeGreaterThan(0.8)
  })
})
