import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { PhysicsWorld } from '../../../shared/sim/world'
import { parseWorldSpec, type Vec3 as SimVec3, type WorldSpec } from '../../../shared/sim/worldSpec'
import { sensorReadingModel, type SensorReadingModel } from '../editor/hardware/sensorReading'
import type { ComponentType } from '../hardware/catalog'
import { createComponent } from '../hardware/components'
import type { LocalBoundsLookup } from '../hardware/mounting'
import { defaultJoint } from '../scene/joint'
import type { HardwareComponent, SceneObject, SceneObjects, Vec3 } from '../scene/model'
import type { HiveState } from './playSettings'
import { ballLayerFor, withElements } from './worldElements'
import { buildWorldSpec, runFieldOf, withRunField } from './worldSpec'
import { sensorExclusions, withSensorNoise } from './worldSensors'

// 4c 통합 시험 I3·C9(spec-4c §4): 렌더러 빌더 세계(buildWorldSpec + withRunField + withSensorNoise)를 메인과 같은
// parseWorldSpec(JSON 왕복) → PhysicsWorld에 넣은 첫 틱(t = 0) 입력이 인스펙터 "편집 자세 값"(sensorReadingModel)과 같다.
// 섀시 센서는 정확히, 관절 하위 센서는 1 mm·1 count 안(관절 몸체 틀을 거치는 합성 순서가 달라 ulp 차가 날 수 있다).
// 빠진 센서(이름 겹침)는 세계에 없고 인스펙터는 excluded다.

const DEG = Math.PI / 180
const SETTINGS = { batteryVoltage: 12 }
// 바퀴 없는 로봇이라 시작 겹침 경고(번역)를 내지 않는다
const keyT = ((key: string) => key) as unknown as TFunction

function object(
  id: string,
  kind: SceneObject['kind'],
  parentId: string | null,
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 = [0, 0, 0],
  extra: Partial<SceneObject> = {}
): SceneObject {
  return { id, name: id, kind, parentId, transform: { position, rotation }, ...extra }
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

// 하우징 형상: 반폭 1 cm 상자(시험 값, 하우징 앞면 = 피벗 ± 0.01 m)
const BOX: { min: SimVec3; max: SimVec3 } = {
  min: { x: -0.01, y: -0.01, z: -0.01 },
  max: { x: 0.01, y: 0.01, z: 0.01 }
}
function lookup(objects: SceneObjects): LocalBoundsLookup {
  return (id) => (objects[id]?.visual?.type === 'mesh' ? BOX : null)
}

// BIOBUZZ 빨강 LOADING ZONE 앞 테이프(y [−1.53886, −1.51346], spec-4c A13) 위에 아래를 보는 컬러 센서가 오도록 둔 로봇.
// 거리 센서는 빨강 벽(−y)·앞(+x)·비스듬히 돌린 것, 리프트(직선 관절 +z) 하위에 아래를 보는 거리 센서와 컬러 센서, 같은 이름의
// 거리 센서 하나(빠짐). 로봇을 요 0이 아닌 자세로 두어 시작 자세 합성을 함께 본다.
function sensorScene(yaw: number): SceneObjects {
  const robotHardware: SceneObject['hardware'] = {
    className: 'SensorBot',
    configName: 'Sensor Bot',
    expansionHub: { enabled: false, address: 2 }
  }
  return {
    R: object('R', 'robot', null, [-0.9, -1.426, 0], [0, 0, yaw], { hardware: robotHardware }),
    floor: object('floor', 'part', 'R', [0, -0.1, 0.03], [0, 0, 0], {
      visual: mesh('box'),
      components: [component('colorSensor', 'floorColor', { aimYaw: -yaw })]
    }),
    wall: object('wall', 'part', 'R', [0, -0.15, 0.14], [0, 0, 0], {
      visual: mesh('box'),
      components: [component('distanceSensor', 'wallDist', { aimYaw: -90 * DEG - yaw })]
    }),
    front: object('front', 'part', 'R', [0.2, 0, 0.12], [0, 0, 0], {
      visual: mesh('box'),
      components: [component('distanceSensor', 'frontDist', { aimPitch: -12 * DEG })]
    }),
    skew: object('skew', 'part', 'R', [-0.1, -0.12, 0.2], [0, 0, 0], {
      visual: mesh('box'),
      components: [
        component('distanceSensor', 'skewDist', { aimYaw: -120 * DEG, aimPitch: -25 * DEG })
      ]
    }),
    dup: object('dup', 'part', 'R', [-0.2, 0, 0.1], [0, 0, 0], {
      visual: mesh('box'),
      components: [component('distanceSensor', 'wallDist')]
    }),
    lift: object('lift', 'group', 'R', [0.1, -0.05, 0.05], [0, 0, 0], {
      joint: { ...defaultJoint('prismatic'), axis: 'z' }
    }),
    liftDown: object('liftDown', 'part', 'lift', [0.05, -0.02, 0.15], [0, 0, 0], {
      visual: mesh('box'),
      components: [component('distanceSensor', 'liftDist', { aimPitch: -90 * DEG })]
    }),
    liftColor: object('liftColor', 'part', 'lift', [0.02, -0.08, 0.0], [0, 0, 0], {
      visual: mesh('box'),
      components: [component('colorSensor', 'liftColor')]
    })
  }
}

type Inputs = Record<string, Record<string, unknown>>

type FirstTickOptions = {
  season?: string
  // undefined: 6c 전과 같은 조립(경기 요소를 넣지 않는다). true·false: 실행 설정 gameElements로 withElements까지(INIT과 같은 순서)
  elements?: boolean
  hive?: HiveState
}

// INIT과 같은 조립(playActions.worldFor의 순서): 빌더 → 센서 잡음 끔 → 실행의 시즌 → 경기 요소. 메인처럼 JSON 왕복 뒤 parseWorldSpec
function firstTick(
  objects: SceneObjects,
  options: FirstTickOptions = {}
): { inputs: Inputs; bodies: Map<string, number>; spec: WorldSpec; world: PhysicsWorld } {
  const doc = { season: options.season ?? 'biobuzz' }
  const built = buildWorldSpec(objects, 'R', SETTINGS, null, lookup(objects))
  const runField = runFieldOf(
    doc,
    options.hive ?? { red: 'start', blue: 'start' },
    options.elements
  )
  let result = withSensorNoise(withRunField(built, doc, runField, keyT), {
    sensorNoise: false,
    seed: 0
  })
  if (options.elements !== undefined) result = withElements(result, objects, 'R', runField, keyT)
  const parsed = parseWorldSpec(JSON.parse(JSON.stringify(result.spec)))
  if (typeof parsed === 'string') throw new Error(parsed)
  expect(parsed.field.season).toBe(doc.season === 'biobuzz' ? 'biobuzz' : 'none')
  const world = new PhysicsWorld(parsed)
  const inputs = world.step(0, {}) as Inputs
  const bodies = new Map(result.sensors.map((s) => [s.name, s.body]))
  return { inputs, bodies, spec: parsed, world }
}

function inspector(
  objects: SceneObjects,
  objectId: string,
  extra: Partial<Parameters<typeof sensorReadingModel>[0]> = {}
): SensorReadingModel {
  const component = objects[objectId].components![0]
  return sensorReadingModel({
    objects,
    objectId,
    component,
    season: 'biobuzz',
    bounds: lookup(objects),
    exclusion: sensorExclusions(objects, 'R').get(component.id) ?? null,
    loading: false,
    ...extra
  })!
}

describe('4c 통합 I3·C9: 인스펙터 편집 자세 값 = 렌더러 → 메인 세계의 첫 틱 입력', () => {
  for (const yaw of [0, 17 * DEG]) {
    it(`BIOBUZZ, 로봇 요 ${Math.round(yaw / DEG)}°: 거리·컬러 센서(섀시는 정확히, 리프트 하위는 1 mm·1 count)`, () => {
      const objects = sensorScene(yaw)
      const { inputs, bodies } = firstTick(objects)
      expect(bodies.get('liftDist')).toBe(0)
      expect(bodies.get('liftColor')).toBe(0)
      expect(bodies.get('wallDist')).toBe(-1)

      let measured = 0
      for (const id of ['floor', 'wall', 'front', 'skew', 'liftDown', 'liftColor']) {
        const model = inspector(objects, id)
        const device = objects[id].components![0].name
        const input = inputs[device]
        expect(input, device).toBeDefined()
        const exact = bodies.get(device) === -1
        if (model.kind === 'distance') {
          const sent = input.distance as number | null
          expect(sent === null, device).toBe(model.reading.distance === null)
          if (sent !== null && model.reading.distance !== null) {
            measured++
            if (exact) expect(sent, device).toBe(model.reading.distance)
            else expect(Math.abs(sent - model.reading.distance), device).toBeLessThanOrEqual(0.001)
          }
        } else if (model.kind === 'color') {
          for (const key of ['red', 'green', 'blue', 'proximity'] as const) {
            const sent = input[key] as number
            if (exact) expect(sent, `${device}.${key}`).toBe(model.reading[key])
            else
              expect(Math.abs(sent - model.reading[key]), `${device}.${key}`).toBeLessThanOrEqual(1)
          }
        } else throw new Error(`${device}가 빠졌다`)
      }
      // 의미 있는 값을 본다: 벽·바닥 거리 센서가 수를 내고, 아래를 보는 컬러 센서가 빨강 테이프를 본다
      expect(measured).toBeGreaterThanOrEqual(2)
      expect(inputs.wallDist.distance).not.toBeNull()
      expect(inputs.liftDist.distance).not.toBeNull()
      const floor = inspector(objects, 'floor')
      expect(floor.kind === 'color' && floor.reading.surface?.kind).toBe('tape')
      expect(inputs.floorColor.red as number).toBeGreaterThan(inputs.floorColor.blue as number)

      // 이름이 겹친 거리 센서는 세계에 하나만 있고(앞의 것), 인스펙터는 빠졌다고 보인다
      expect(inspector(objects, 'dup')).toMatchObject({ kind: 'excluded', reason: 'duplicateName' })
    })
  }
})

// 6c: 센서·웹캠이 보는 공 층. 광선의 공 기하는 shared 쪽 시험이 맡고, 여기서는 렌더러 층 = 시뮬레이터 첫 틱의 공이고(그래서 같은 입력의
// 인스펙터 값이 첫 틱 입력과 같다) 끄거나 시즌에 공이 없으면 6c 전과 같다는 것을 본다. 공이 실제로 값에 보이는 경우(Preload Slot 공이
// 앞 거리 센서 앞에, 프리로드 호퍼 안 컬러 센서)는 진짜 광선으로 worldBallsFirstTick.test.ts가 맡는다.
describe('6c 통합: 공 층과 첫 틱 입력', () => {
  const doc = { season: 'biobuzz' }
  const layerOf = (objects: SceneObjects, hive: HiveState): ReturnType<typeof ballLayerFor> =>
    ballLayerFor(objects, 'R', {
      season: doc.season,
      hiveTipped: [hive.red === 'tipped', hive.blue === 'tipped'],
      gameElements: true
    })

  it('인스펙터 값(공 층 포함) = 첫 틱 입력(섀시 센서는 정확히, 리프트 하위는 1 mm·1 count)', () => {
    const objects = sensorScene(17 * DEG)
    const hive: HiveState = { red: 'start', blue: 'start' }
    const { inputs, bodies, spec } = firstTick(objects, { elements: true, hive })
    // 공이 세계에 있다(시작 배치 + 자동 프리로드)
    expect(spec.elements).toBeDefined()
    const layer = layerOf(objects, hive)!
    expect(layer.count).toBeGreaterThan(0)
    for (const id of ['floor', 'wall', 'front', 'skew', 'liftDown', 'liftColor']) {
      const model = inspector(objects, id, { balls: layer })
      const device = objects[id].components![0].name
      const input = inputs[device]
      const exact = bodies.get(device) === -1
      if (model.kind === 'distance') {
        const sent = input.distance as number | null
        expect(sent === null, device).toBe(model.reading.distance === null)
        if (sent !== null && model.reading.distance !== null) {
          if (exact) expect(sent, device).toBe(model.reading.distance)
          else expect(Math.abs(sent - model.reading.distance), device).toBeLessThanOrEqual(0.001)
        }
      } else if (model.kind === 'color') {
        for (const key of ['red', 'green', 'blue', 'proximity'] as const) {
          if (exact) expect(input[key], `${device}.${key}`).toBe(model.reading[key])
          else
            expect(
              Math.abs((input[key] as number) - model.reading[key]),
              `${device}.${key}`
            ).toBeLessThanOrEqual(1)
        }
      } else throw new Error(`${device}가 빠졌다`)
    }
  })

  it('층의 공 = 시뮬레이터 첫 틱의 공(HIVE 시작 상태 넷 모두, 센서가 있는 세계에서도)', () => {
    const objects = sensorScene(0)
    for (const hive of [
      { red: 'start', blue: 'start' },
      { red: 'tipped', blue: 'start' },
      { red: 'start', blue: 'tipped' },
      { red: 'tipped', blue: 'tipped' }
    ] as const) {
      const { world } = firstTick(objects, { elements: true, hive })
      const sim = world.elementSnapshot()!
      const layer = layerOf(objects, hive)!
      expect(layer.count).toBe(sim.length)
      sim.forEach((ball, i) => {
        expect(layer.kinds[i]).toBe(ball.kind)
        expect(layer.centers[3 * i]).toBe(ball.position.x)
        expect(layer.centers[3 * i + 1]).toBe(ball.position.y)
        expect(layer.centers[3 * i + 2]).toBe(ball.position.z)
      })
    }
  })

  it("경기 요소를 끄거나 'none' 시즌이면 세계 설명에 공이 없고 층이 없으며 인스펙터 값은 6c 전과 같다", () => {
    const objects = sensorScene(17 * DEG)
    const before = firstTick(objects)
    expect(before.spec.elements).toBeUndefined()
    for (const options of [
      { season: 'biobuzz', elements: false },
      { season: 'none', elements: true }
    ]) {
      const { inputs, bodies, spec } = firstTick(objects, options)
      expect(spec.elements, JSON.stringify(options)).toBeUndefined()
      expect(
        ballLayerFor(objects, 'R', {
          season: options.season,
          hiveTipped: [false, false],
          gameElements: options.elements
        })
      ).toBeNull()
      // 공을 넣지 않은 조립(6c 전)과 입력이 바이트 단위로 같다(같은 시즌이면)
      if (options.season === 'biobuzz') expect(inputs).toEqual(before.inputs)
      // 층 없이 읽은 인스펙터 값 = 첫 틱 입력
      for (const id of ['wall', 'front']) {
        const model = inspector(objects, id, { season: options.season as 'biobuzz' | 'none' })
        const device = objects[id].components![0].name
        if (model.kind === 'distance' && bodies.get(device) === -1)
          expect(inputs[device].distance, `${options.season} ${device}`).toBe(
            model.reading.distance
          )
      }
    }
  })
})
