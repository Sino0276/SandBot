import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { autoPreloadSlots, elementSpawns, restBodyFrames } from '../../../shared/sim/elements/spawn'
import { resolveElementType, SLOT_GAP } from '../../../shared/sim/elements/elementData'
import { placementActive } from '../../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import { PhysicsWorld } from '../../../shared/sim/world'
import {
  MAX_PRELOADS,
  parseWorldSpec,
  type SimElementState,
  type Vec3 as SimVec3
} from '../../../shared/sim/worldSpec'
import en from '../i18n/locales/en'
import ko from '../i18n/locales/ko'
import type { ColliderShapeLookup, ObjectHullPoints } from '../scene/meshHull'
import { defaultJoint } from '../scene/joint'
import type { SceneObject, SceneObjects, Vec3 } from '../scene/model'
import type { PreloadSettings } from '../scene/preload'
import type { JointPreviewState } from '../editor/joint/jointPreviewStore'
import { editElementLayers } from '../editor/scene/elementsViewModel'
import type { HiveState } from './playSettings'
import type { PlayRunField } from './playStore'
import {
  ballLayerFor,
  editBalls,
  preloadOverlaps,
  robotPreloads,
  runElementsOf,
  withElements
} from './worldElements'
import {
  buildWorldSpec,
  runFieldOf,
  withRunField,
  type WorldSpecResult,
  type WorldWarning
} from './worldSpec'

// 세계 설명의 경기 요소(6a, spec-6a §3·§4): Preload Slot 자리(몸체 틀), 자동 배치(공유 autoPreloadSlots), 경고, INIT 조립.

const BIOBUZZ = resolveSeason('biobuzz')
const POLLEN_R = resolveElementType(BIOBUZZ, 'pollen')!.radius
const SETTINGS = { batteryVoltage: 12 }
// 번역 함수 대신 키를 그대로(경고 params 비교)
const keyT = ((key: string) => key) as unknown as TFunction
const ON: PlayRunField = { season: 'biobuzz', hiveTipped: [false, false], gameElements: true }
// 시작 HIVE 상태(둘 다 넘어가지 않음)에서 생기는 배치 공(GARDEN 8 + FLOWER 16 + 위 CELL NECTAR 6, 6b): 프리로드는 그 뒤 번호다
const LAYOUT = BIOBUZZ.elements!.layout.filter((p) => placementActive(p, [false, false]))
const PRELOAD_AT = LAYOUT.length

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
const preload = (center: Vec3, enabled = true): { preload: PreloadSettings } => ({
  preload: enabled ? { kind: 'pollen', center } : { kind: 'pollen', enabled: false, center }
})

// 빨강 쪽 빈 타일(구조물·GARDEN에서 먼 곳)에 요 90°로 둔 로봇: 호퍼 그룹(섀시) 자리 둘, 리프트(직선 z, 앵커 0) 아래 자리 하나
function hopperScene(yaw = Math.PI / 2): SceneObjects {
  return {
    R: object('R', 'robot', null, [-0.9, -0.9, 0], [0, 0, yaw]),
    hopper: object('hopper', 'group', 'R', [-0.05, 0, 0.1], [0, 0, 0], { name: 'Hopper' }),
    slotA: object('slotA', 'group', 'hopper', [0, 0.04, 0], [0, 0, 0], {
      name: 'Slot A',
      ...preload([0, 0, 0])
    }),
    slotB: object('slotB', 'group', 'hopper', [0, -0.04, 0], [0, 0, 0], {
      name: 'Slot B',
      ...preload([0, 0, 0])
    }),
    lift: object('lift', 'group', 'R', [0.1, 0, 0.05], [0, 0, Math.PI / 2], {
      name: 'Lift',
      joint: { ...defaultJoint('prismatic'), axis: 'z' }
    }),
    liftSlot: object('liftSlot', 'part', 'lift', [0.02, 0, 0.1], [0, 0, 0], {
      name: 'Lift Slot',
      ...preload([0.01, 0, 0])
    })
  }
}

const close = (a: SimVec3, b: SimVec3, digits = 12): void => {
  expect(a.x).toBeCloseTo(b.x, digits)
  expect(a.y).toBeCloseTo(b.y, digits)
  expect(a.z).toBeCloseTo(b.z, digits)
}

describe('경고 키(6a)', () => {
  it('ko·en에 문장이 있다', () => {
    for (const key of [
      'worldTooManyPreloads',
      'worldPreloadOverlap',
      'worldPreloadEmbedded',
      'worldPreloadSqueezed',
      'worldPreloadBelowFloor',
      'worldPreloadNoRoom'
    ] as const) {
      expect(ko.console.notices[key].length).toBeGreaterThan(0)
      expect(en.console.notices[key].length).toBeGreaterThan(0)
    }
  })
})

describe('겹침 문구(6a 리뷰 2)', () => {
  it('심 문턱은 충돌체와 반지름의 30 %, 공끼리 두 공을 합쳐 60 %라고 말한다(공끼리 0.3–0.6·r 겹침을 30 %보다 얕다고 했다)', () => {
    for (const messages of [ko, en])
      for (const text of [
        messages.console.notices.worldPreloadOverlap,
        messages.console.notices.worldPreloadEmbedded,
        messages.preload.overlap,
        messages.preload.embedded
      ]) {
        expect(text).toContain('30 %')
        expect(text).toContain('60 %')
      }
  })
})

// 6a 리뷰 3: '밀려나지 않고 박힌 채 남습니다'와 '빠져나갈 자리가 있어 밀려납니다'는 늘 맞지는 않았다(박힘 예측의 약 1/3이 다른
// 겹침·중력에 밀려 풀리며 튀어 나갔고, 밀려남 예측의 약 1/5이 벌어진 두 면 사이에서 마찰에 붙잡혔다). 문구는 맞는 것만 말한다
describe('겹침 문구(6a 리뷰 3)', () => {
  it('박힘은 남을 수도 튀어 나갈 수도 있다고, 얕은 겹침은 보통 밀려나지만 마찰에 붙잡힐 수 있다고 말하고 둘 다 자리를 옮기라고 한다', () => {
    for (const text of [ko.console.notices.worldPreloadEmbedded, ko.preload.embedded]) {
      expect(text).toContain('남거나')
      expect(text).toContain('튀어 나갈 수')
      expect(text).not.toContain('밀려나지 않고')
      expect(text).toContain('자리를 옮기')
    }
    for (const text of [en.console.notices.worldPreloadEmbedded, en.preload.embedded]) {
      expect(text).toContain('may stay embedded')
      expect(text).toContain('throw it out')
      expect(text).not.toContain('is not pushed out')
      expect(text).toContain('Move the slot')
    }
    for (const text of [ko.console.notices.worldPreloadOverlap, ko.preload.overlap]) {
      expect(text).toContain('보통 밀려나지만')
      expect(text).toContain('마찰')
      expect(text).toContain('자리를 옮기')
    }
    for (const text of [en.console.notices.worldPreloadOverlap, en.preload.overlap]) {
      expect(text).toContain('normally pushed out')
      expect(text).toContain('friction')
      expect(text).toContain('Move the slot')
    }
  })
})

describe('robotPreloads: Preload Slot 자리', () => {
  it('하이어라키 순서, 몸체(섀시 −1·관절 순번)와 몸체 틀 위치, 편집 자세 로봇 좌표', () => {
    const objects = hopperScene()
    const result = robotPreloads(objects, 'R', BIOBUZZ)
    expect(result.source).toBe('slots')
    expect(result.face).toBeNull()
    expect(result.radius).toBe(POLLEN_R)
    expect(result.slots.map((slot) => [slot.objectId, slot.name, slot.body])).toEqual([
      ['slotA', 'Slot A', -1],
      ['slotB', 'Slot B', -1],
      ['liftSlot', 'Lift Slot', 0]
    ])
    close(result.slots[0].inRobot, { x: -0.05, y: 0.04, z: 0.1 })
    // 섀시 자리는 몸체 틀 = 로봇 좌표
    expect(result.slots[0].position).toEqual(result.slots[0].inRobot)
    // 리프트 하위: 로봇 좌표 = 리프트(0.1, 0, 0.05, 요 90°) ∘ (0.02 + 0.01, 0, 0.1) = (0.1, 0.03, 0.15)
    close(result.slots[2].inRobot, { x: 0.1, y: 0.03, z: 0.15 })
    // 관절 틀(앵커 0 = 리프트 오브젝트 틀)에서는 (0.03, 0, 0.1)
    close(result.slots[2].position, { x: 0.03, y: 0, z: 0.1 })
    // 같은 문서·시즌이면 같은 결과(인스펙터·로봇 카드·씬 뷰가 함께 쓴다)
    expect(robotPreloads(objects, 'R', BIOBUZZ)).toBe(result)
  })

  it('끈 자리·한도(4) 뒤의 자리·바닥 아래 자리는 빼고 이유를 남긴다(자동 배치로 바뀌지 않는다)', () => {
    const objects: SceneObjects = { ...hopperScene() }
    for (let k = 0; k < 3; k++)
      objects[`extra${k}`] = object(
        `extra${k}`,
        'group',
        'hopper',
        [0, 0, 0.2 + 0.08 * k],
        [0, 0, 0],
        {
          ...preload([0, 0, 0])
        }
      )
    objects.off = object('off', 'group', 'R', [0, 0, 0.3], [0, 0, 0], preload([0, 0, 0], false))
    // 바닥 아래(공 바닥이 1 mm 넘게 아래)
    objects.low = object('low', 'group', 'R', [0, 0.2, 0], [0, 0, 0], {
      name: 'Low',
      ...preload([0, 0, POLLEN_R - 0.002])
    })
    const result = robotPreloads(objects, 'R', BIOBUZZ)
    expect(result.slots).toHaveLength(MAX_PRELOADS)
    expect(result.tooMany).toBe(true)
    expect([...result.exclusions]).toEqual([
      ['extra2', 'tooMany'],
      ['liftSlot', 'tooMany'],
      ['off', 'disabled'],
      ['low', 'tooMany']
    ])
    // 한도 안이면 바닥 아래가 이유다. 닿기만 한(1 mm 안) 공은 쓴다
    const fewer: SceneObjects = {
      R: objects.R,
      low: objects.low,
      touch: object('touch', 'group', 'R', [0, -0.2, 0], [0, 0, 0], {
        ...preload([0, 0, POLLEN_R - 0.0009])
      }),
      off: objects.off
    }
    const second = robotPreloads(fewer, 'R', BIOBUZZ)
    expect(second.source).toBe('slots')
    expect(second.slots.map((slot) => slot.objectId)).toEqual(['touch'])
    expect(second.exclusions.get('low')).toBe('belowFloor')
    expect(second.exclusions.get('off')).toBe('disabled')
    // 모두 끈 로봇: 팀이 자리를 두었으니 자동 배치하지 않는다
    const allOff = robotPreloads({ R: objects.R, off: objects.off }, 'R', BIOBUZZ)
    expect(allOff).toMatchObject({ source: 'slots', slots: [] })
  })

  it("경기 요소가 없는 시즌('none')은 season", () => {
    expect(robotPreloads(hopperScene(), 'R', resolveSeason('none'))).toMatchObject({
      source: 'season',
      slots: []
    })
  })
})

describe('robotPreloads: 자동 배치(공유 autoPreloadSlots)', () => {
  it('자리가 없으면 시뮬레이터와 같은 함수의 앞 면 자리(로봇 좌표, 섀시)', () => {
    const objects: SceneObjects = { R: hopperScene().R }
    const result = robotPreloads(objects, 'R', BIOBUZZ)
    const shared = autoPreloadSlots(
      [
        { x: 0.2286, y: -0.2286 },
        { x: 0.2286, y: 0.2286 },
        { x: -0.2286, y: 0.2286 },
        { x: -0.2286, y: -0.2286 }
      ],
      BIOBUZZ,
      { x: -0.9, y: -0.9, yaw: Math.PI / 2 },
      ['garden']
    )!
    expect(result.source).toBe('auto')
    expect(result.face).toBe(shared.face)
    expect(result.face).toBe('front')
    expect(result.slots).toHaveLength(MAX_PRELOADS)
    result.slots.forEach((slot, i) => {
      expect(slot).toMatchObject({ objectId: null, name: '', body: -1 })
      close(slot.position, shared.slots[i])
      expect(slot.position.x).toBeCloseTo(0.2286 + POLLEN_R + SLOT_GAP, 12)
    })
  })

  it('앞이 벽에 막히면 뒤, 모든 면이 막히면 noRoom', () => {
    // 빨강 벽(−Y)을 보고 붙은 로봇: 앞(−Y)이 막힘
    const facingWall: SceneObjects = {
      R: object('R', 'robot', null, [-0.9, -1.79286 + 0.2286 + 0.001, 0], [0, 0, -Math.PI / 2])
    }
    expect(robotPreloads(facingWall, 'R', BIOBUZZ).face).toBe('back')
    // 필드보다 넓은 외곽(CAD 경계 3.6 m)
    const huge: SceneObjects = {
      R: object('R', 'robot', null, [0, 0, 0]),
      C: object('C', 'assembly', 'R', [0, 0, 0.1], [0, 0, 0], {
        cad: {
          fileName: 'big.step',
          absolutePath: '/big.step',
          upAxis: '+Z',
          forwardAxis: '+X',
          bounds: { min: [-1.8, -1.8, -0.1], max: [1.8, 1.8, 0.1] },
          meshCount: 1,
          meshIndexing: 'source'
        }
      })
    }
    expect(robotPreloads(huge, 'R', BIOBUZZ)).toMatchObject({ source: 'noRoom', slots: [] })
  })
})

// 상자 8꼭짓점(오브젝트 로컬, 반 크기)
function box(hx: number, hy: number, hz: number): ObjectHullPoints {
  const points: SimVec3[] = []
  for (let k = 0; k < 8; k++)
    points.push({ x: k & 1 ? hx : -hx, y: k & 2 ? hy : -hy, z: k & 4 ? hz : -hz })
  return { kind: 'points', points, error: 0 }
}

describe('withElements(INIT)', () => {
  const keys = (warnings: readonly WorldWarning[]): string[] => warnings.map((w) => w.key)
  const build = (
    objects: SceneObjects,
    shapes: ColliderShapeLookup | null = null
  ): WorldSpecResult => {
    const doc = { season: 'biobuzz' }
    return withRunField(
      buildWorldSpec(objects, 'R', SETTINGS, null, null, shapes),
      doc,
      runFieldOf(doc, { red: 'start', blue: 'start' }),
      keyT
    )
  }

  it('개인 설정을 끄거나 시즌에 경기 요소가 없으면 그대로(elements 키 없음)', () => {
    const built = build(hopperScene())
    expect(withElements(built, hopperScene(), 'R', { ...ON, gameElements: false }, keyT)).toBe(
      built
    )
    expect(withElements(built, hopperScene(), 'R', { ...ON, gameElements: undefined }, keyT)).toBe(
      built
    )
    const none = withRunField(
      buildWorldSpec(hopperScene(), 'R', SETTINGS),
      { season: 'none' },
      { season: 'none', hiveTipped: [false, false] },
      keyT
    )
    expect(
      withElements(none, hopperScene(), 'R', { ...ON, season: 'none' }, keyT).spec
    ).not.toHaveProperty('elements')
  })

  it('GARDEN 묶음과 자리 순서의 프리로드(몸체 틀)를 넣고, 메인과 같은 검사를 지난다', () => {
    const objects = hopperScene()
    const result = withElements(build(objects), objects, 'R', ON, keyT)
    expect(result.spec?.elements?.groups).toEqual(['garden', 'flower', 'hiveCell'])
    expect(result.spec?.elements?.preloads.map((p) => [p.kind, p.body])).toEqual([
      ['pollen', -1],
      ['pollen', -1],
      ['pollen', 0]
    ])
    close(result.spec!.elements!.preloads[2].position, { x: 0.03, y: 0, z: 0.1 })
    expect(keys(result.warnings).filter((key) => key.startsWith('worldPreload'))).toEqual([])
    const parsed = parseWorldSpec(JSON.parse(JSON.stringify(result.spec)))
    expect(typeof parsed).not.toBe('string')
  })

  it('경고: 한도 → 바닥 아래 → 겹침(충돌 몸체·앞 자리) 순, 겹친 자리도 쓴다', () => {
    const objects: SceneObjects = {
      ...hopperScene(),
      base: object('base', 'part', 'R', [0.15, 0, 0.05], [0, 0, 0], {
        name: 'Base',
        visual: { type: 'mesh', geometryId: 'g:base', color: [1, 1, 1] }
      }),
      // 섀시 상자(x 0.1–0.2, z 0–0.1) 안의 자리
      inBase: object('inBase', 'group', 'R', [0.15, -0.15, 0.05], [0, 0, 0], {
        name: 'In Base',
        ...preload([0, 0.15, 0])
      }),
      low: object('low', 'group', 'R', [-0.2, 0.2, 0], [0, 0, 0], {
        name: 'Low',
        ...preload([0, 0, 0])
      })
    }
    // slotB를 slotA에 5 mm 겹치게(두 공의 심 합 2 × 0.3·r보다 얕다: 밀려난다)
    objects.slotB = {
      ...objects.slotB,
      transform: { position: [0, 0.04 - (2 * POLLEN_R - 0.005), 0], rotation: [0, 0, 0] }
    }
    const shapes: ColliderShapeLookup = (id) =>
      id === 'base' ? box(0.05, 0.05, 0.05) : { kind: 'none' }
    const result = withElements(build(objects, shapes), objects, 'R', ON, keyT)
    const preloadWarnings = result.warnings.filter(
      (w) => w.key.startsWith('worldPreload') || w.key === 'worldTooManyPreloads'
    )
    expect(preloadWarnings).toEqual([
      { key: 'worldTooManyPreloads', params: { max: MAX_PRELOADS } },
      { key: 'worldPreloadOverlap', params: { name: 'Slot B', target: 'Slot A' } },
      // 섀시 상자 한가운데(심보다 깊다): 시작해도 밀려나지 않고 박힌 채 남는다고 알린다
      { key: 'worldPreloadEmbedded', params: { name: 'In Base', target: 'R' } }
    ])
    // low는 한도 뒤라 바닥 아래 경고가 없다. 한도 안이면 경고한다
    const few: SceneObjects = { R: objects.R, low: objects.low }
    expect(withElements(build(few), few, 'R', ON, keyT).warnings).toContainEqual({
      key: 'worldPreloadBelowFloor',
      params: { name: 'Low' }
    })
    expect(result.spec?.elements?.preloads).toHaveLength(MAX_PRELOADS)
  })

  it('자동 배치를 못 찾으면 worldPreloadNoRoom과 프리로드 없이(GARDEN은 그대로)', () => {
    const huge: SceneObjects = {
      R: object('R', 'robot', null, [0, 0, 0]),
      C: object('C', 'assembly', 'R', [0, 0, 0.1], [0, 0, 0], {
        cad: {
          fileName: 'big.step',
          absolutePath: '/big.step',
          upAxis: '+Z',
          forwardAxis: '+X',
          bounds: { min: [-1.8, -1.8, -0.1], max: [1.8, 1.8, 0.1] },
          meshCount: 1,
          meshIndexing: 'source'
        }
      })
    }
    const result = withElements(build(huge), huge, 'R', ON, keyT)
    expect(keys(result.warnings)).toContain('worldPreloadNoRoom')
    expect(result.spec?.elements).toEqual({
      groups: ['garden', 'flower', 'hiveCell'],
      preloads: []
    })
  })

  it('preloadOverlaps: 자동 자리도 충돌 몸체와 겹치면 이름 없이(번역은 withElements)', () => {
    const objects: SceneObjects = { R: hopperScene().R }
    const preloads = robotPreloads(objects, 'R', BIOBUZZ)
    const frames = restBodyFrames([])
    const far = preloadOverlaps(preloads, [], frames)
    expect(far.size).toBe(0)
    const wide = preloadOverlaps(
      preloads,
      [
        {
          body: -1,
          objectId: 'R',
          name: 'Robot',
          parent: null,
          source: 'colliders',
          colliders: [
            {
              objectId: 'R',
              colliderId: 'b',
              collider: {
                kind: 'box',
                center: { x: 0, y: 0, z: 0.1 },
                rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
                half: { x: 0.4, y: 0.4, z: 0.1 },
                friction: 0.4
              },
              hullPoints: null,
              error: 0,
              hull: null
            }
          ],
          pendingMeshes: 0,
          degenerate: 0,
          outOfRange: 0,
          noMeshes: 0,
          floorGap: null,
          states: []
        }
      ],
      frames
    )
    // 자동 자리(z = r)가 상자(z 0–0.2) 안: 모두 심보다 깊다
    expect([...wide.values()]).toEqual(
      Array.from({ length: 4 }, () => ({ target: 'Robot', outcome: 'embedded' }))
    )
  })
})

describe('runElementsOf와 첫 틱(통합)', () => {
  it('실행의 공 = 공유 elementSpawns(배치(GARDEN·FLOWER·CELL) → 프리로드 자리 순서), JSON 왕복 뒤에도 같다', () => {
    const objects = hopperScene()
    const result = withElements(
      withRunField(
        buildWorldSpec(objects, 'R', SETTINGS),
        { season: 'biobuzz' },
        { season: 'biobuzz', hiveTipped: [false, false] },
        keyT
      ),
      objects,
      'R',
      ON,
      keyT
    )
    const run = runElementsOf(result.spec)!
    expect(run.kinds).toEqual([...LAYOUT.map((p) => p.kind), 'pollen', 'pollen', 'pollen'])
    expect(run.spawns.slice(0, PRELOAD_AT).every((s) => s.asleep)).toBe(true)
    expect(run.spawns.slice(PRELOAD_AT).every((s) => !s.asleep)).toBe(true)
    // 프리로드 필드 좌표 = 시작 자세(요 90°) ∘ 로봇 좌표 자리
    const slotA = robotPreloads(objects, 'R', BIOBUZZ).slots[0].inRobot
    close(run.spawns[PRELOAD_AT].position, { x: -0.9 - slotA.y, y: -0.9 + slotA.x, z: slotA.z })
    const lift = robotPreloads(objects, 'R', BIOBUZZ).slots[2].inRobot
    close(run.spawns[PRELOAD_AT + 2].position, { x: -0.9 - lift.y, y: -0.9 + lift.x, z: lift.z }, 9)
    const parsed = parseWorldSpec(JSON.parse(JSON.stringify(result.spec)))
    if (typeof parsed === 'string') throw new Error(parsed)
    expect(
      elementSpawns(
        BIOBUZZ,
        parsed.elements,
        parsed.robot.start,
        restBodyFrames(parsed.joints),
        parsed.field.hiveTipped
      )
    ).toEqual(run.spawns)
    // 시뮬레이터의 첫 틱 공: elementSnapshot이 이 시작 상태와 바이트로 같다(t = 0은 상태만 만든다)
    const world = new PhysicsWorld(parsed)
    world.step(0, {})
    expect(world.elementSnapshot()).toEqual(run.spawns)
  })

  it('경기 요소가 없는 세계 설명은 null', () => {
    expect(runElementsOf(null)).toBeNull()
    expect(runElementsOf(buildWorldSpec(hopperScene(), 'R', SETTINGS).spec)).toBeNull()
  })
})

// 6a 리뷰 2: 겹친 대상을 모두 보고(뒤의 더 깊은 대상, 반대쪽 겹침, 깊이 겹친 앞 자리 공), 결과가 시뮬레이터와 같다
describe('preloadOverlaps: 결과 = 시뮬레이터(6a 리뷰 2)', () => {
  const core = resolveElementType(BIOBUZZ, 'pollen')!.contact.coreDepthRatio * POLLEN_R
  const r = POLLEN_R
  type Box = { id: string; center: Vec3; size: Vec3 }
  // 빨강 쪽 빈 타일의 바퀴 없는 로봇(고정 기저), 섀시 그룹 hopper(로봇 좌표 높이 z)에 Box Collider들과 Preload Slot들
  function scene(z: number, boxes: Box[], slots: Vec3[]): SceneObjects {
    const objects: SceneObjects = {
      R: object('R', 'robot', null, [-0.9, -0.9, 0]),
      hopper: object('hopper', 'group', 'R', [0, 0, z], [0, 0, 0], {
        name: 'Hopper',
        colliders: boxes.map((b) => ({ id: b.id, kind: 'box', center: b.center, size: b.size }))
      })
    }
    slots.forEach((center, i) => {
      objects[`s${i}`] = object(`s${i}`, 'group', 'hopper', [0, 0, 0], [0, 0, 0], {
        name: `Slot ${i}`,
        ...preload(center)
      })
    })
    return objects
  }
  // 경고와 2 s 실행 뒤 자리 공의 로봇 좌표 중심(앞 번호는 배치 공, 프리로드는 PRELOAD_AT부터)
  function run(objects: SceneObjects): { warnings: WorldWarning[]; balls: Vec3[] } {
    const doc = { season: 'biobuzz' }
    const built = withRunField(
      buildWorldSpec(objects, 'R', SETTINGS, null, null, () => ({ kind: 'none' })),
      doc,
      runFieldOf(doc, { red: 'start', blue: 'start' }),
      keyT
    )
    const result = withElements(built, objects, 'R', ON, keyT)
    const world = new PhysicsWorld(result.spec!)
    for (let k = 0; k <= 400; k++) world.step(k * 5_000_000, {})
    const balls = world
      .elementSnapshot()!
      .slice(PRELOAD_AT)
      .map((b): Vec3 => [b.position.x + 0.9, b.position.y + 0.9, b.position.z])
    return {
      warnings: result.warnings.filter((w) => w.key.startsWith('worldPreload')),
      balls
    }
  }
  // 옆판(y 방향으로 두께 1 cm, 바닥부터 높이 0.2 m): 안쪽 면이 y = face
  const side = (id: string, face: number, z: number): Box => ({
    id,
    center: [0, face + Math.sign(face) * 0.005, 0.1 - z],
    size: [0.2, 0.01, 0.2]
  })
  // 먼 곳의 상자(섀시 몸체에 Collider가 있어 외곽 대체 상자가 공을 삼키지 않게)
  const far: Box = { id: 'far', center: [-0.5, 0, 0], size: [0.02, 0.02, 0.02] }

  it('앞에 적은 옆면과 3 mm, 뒤에 적은 바닥판과 15 mm(심 이상) 겹치면 embedded: 바닥판에 박힌 채 남는다', () => {
    const objects = scene(
      0.2,
      [
        { id: 'wall', center: [r - 0.003 + 0.005, 0, 0], size: [0.01, 0.2, 0.2] },
        { id: 'floor', center: [-0.05, 0, -r + 0.015 - 0.02], size: [0.2, 0.2, 0.04] }
      ],
      [[0, 0, 0]]
    )
    const { warnings, balls } = run(objects)
    // 첫 대상(옆면)만 보면 '밀려납니다'(worldPreloadOverlap)였다
    expect(warnings).toEqual([
      { key: 'worldPreloadEmbedded', params: { name: 'Slot 0', target: 'R' } }
    ])
    expect(0.2 - r + 0.015 - (balls[0][2] - r)).toBeGreaterThan(core)
  })

  it('마주 본 두 옆판과 8 mm씩(심보다 얕다) 겹치면 squeezed: 빠져나가지 못하고 눌린 채 남는다', () => {
    const objects = scene(r, [side('a', r - 0.008, r), side('b', -(r - 0.008), r)], [[0, 0, 0]])
    const { warnings, balls } = run(objects)
    expect(warnings).toEqual([
      { key: 'worldPreloadSqueezed', params: { name: 'Slot 0', target: 'R' } }
    ])
    expect(r - 0.008 - (balls[0][1] - r)).toBeGreaterThan(0.005)
    expect(balls[0][1] + r - -(r - 0.008)).toBeGreaterThan(0.005)
  })

  it('한쪽 옆판과만 3 mm 겹치면 pushedOut: 밀려난다', () => {
    const objects = scene(r, [side('a', r - 0.003, r), far], [[0, 0, 0]])
    const { warnings, balls } = run(objects)
    expect(warnings).toEqual([
      { key: 'worldPreloadOverlap', params: { name: 'Slot 0', target: 'R' } }
    ])
    expect(balls[0][1] + r).toBeLessThan(r - 0.003 + 1e-3)
  })

  it('앞 자리 공과 0.45·r(두 공의 심 합 0.6·r보다 얕다) 겹치면 pushedOut, 0.7·r이면 옆판과 얕게 먼저 겹쳐도 embedded', () => {
    const shallow = scene(
      r,
      [far],
      [
        [0, 0, 0],
        [2 * r - 0.45 * r, 0, 0]
      ]
    )
    const pushed = run(shallow)
    expect(pushed.warnings).toEqual([
      { key: 'worldPreloadOverlap', params: { name: 'Slot 1', target: 'Slot 0' } }
    ])
    const [a, b] = pushed.balls
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 2 * r).toBeGreaterThan(-1e-3)
    // Slot 1은 +y 옆판(충돌체, 대상 순서 앞)과 3 mm, Slot 0과 0.7·r 겹친다(첫 대상만 보면 '밀려납니다'였다). Slot 0 뒤(−y)의
    // 뒤판(0.5 mm 띄움)이 옆판에 밀린 두 공을 받친다: 받치지 않으면 옆판이 탄성으로 민 두 공이 굴러가며 조금씩 벌어져 심 아래로
    // 풀릴 수 있다(박힌 짝은 움직이지 않을 때 박힌 채 남는다)
    const y1 = 2 * r - 0.7 * r
    const deep = scene(
      r,
      [side('a', y1 + r - 0.003, r), side('back', -(r + 0.0005), r)],
      [
        [0, 0, 0],
        [0, y1, 0]
      ]
    )
    const embedded = run(deep)
    expect(embedded.warnings).toContainEqual({
      key: 'worldPreloadEmbedded',
      params: { name: 'Slot 1', target: 'Slot 0' }
    })
    const [c, d] = embedded.balls
    expect(Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) - 2 * r).toBeLessThan(-2 * core)
  })

  // 6a 최종 확인: 시작 겹침은 눌린 이력이 아니다. 전에는 첫 하위 단계의 겹침을 끼인 행 이력 스프링의 최대 깊이로 적어, 풀림 선의
  // 쉼 깊이(로봇 반발 0.5면 시작 겹침의 0.75배)까지만 밀어냈다(실제 앱 E2E: 플라이휠–후드 쐐기 자리 공이 '밀려납니다'라는 결과와
  // 달리 시작 겹침의 0.75배로 박힌 채 남음). 바닥에 놓인 자리 위를 천장 판이 3 mm 누르면 공은 판과 바닥 사이에 끼여 두 탄성
  // 접촉이 3 mm를 나눈다(바닥 쪽이 공 무게만큼 더): 판 쪽 약 1.48 mm, 바닥 쪽 약 1.52 mm(전에는 판 2.39 mm, 바닥 0.61 mm)
  it('바닥에 놓인 자리를 천장 판이 3 mm 누르면 squeezed: 판과 바닥이 탄성으로 겹침을 나눈다', () => {
    const objects = scene(
      r,
      [{ id: 'ceiling', center: [0, 0, r - 0.003 + 0.005], size: [0.2, 0.2, 0.01] }],
      [[0, 0, 0]]
    )
    const { warnings, balls } = run(objects)
    expect(warnings).toEqual([
      { key: 'worldPreloadSqueezed', params: { name: 'Slot 0', target: 'R' } }
    ])
    const k = 2 * resolveElementType(BIOBUZZ, 'pollen')!.contact.plateStiffness
    const weight = (resolveElementType(BIOBUZZ, 'pollen')!.mass * 9.80665) / k
    const floor = r - balls[0][2]
    const ceiling = balls[0][2] + r - (2 * r - 0.003)
    expect(floor + ceiling).toBeCloseTo(0.003, 6)
    expect(floor - ceiling).toBeCloseTo(weight, 5)
  })

  // 바닥에 놓인 자리 공 하나 위에 바닥 법선에서 angle(°) 기운 판(바깥 법선이 공 쪽)이 overlap만큼 겹친 씬과 그 2 s 실행: 경고,
  // 가장 빠른 속력(m/s), 굴러간 거리(m), 끝 상태
  function tilted(
    angle: number,
    overlap: number
  ): { warnings: WorldWarning[]; fastest: number; travel: number; sink: number; asleep: boolean } {
    const objects: SceneObjects = {
      R: object('R', 'robot', null, [-0.9, -0.9, 0]),
      hopper: object('hopper', 'group', 'R', [0, 0, r], [0, 0, 0], {
        name: 'Hopper',
        colliders: [{ id: far.id, kind: 'box', center: [-0.8, 0, 0.5], size: far.size }]
      }),
      // Rx(angle): 로컬 +z → (0, −sin, cos) = 판의 바깥 법선(공 쪽). 판 면은 공 중심에서 r − overlap이다
      tilt: object('tilt', 'group', 'R', [0, 0, r], [(angle * Math.PI) / 180, 0, 0], {
        name: 'Tilt',
        colliders: [
          {
            id: 'plate',
            kind: 'box',
            center: [0, 0, -(r - overlap) - 0.02],
            size: [0.6, 0.6, 0.04]
          }
        ]
      }),
      s0: object('s0', 'group', 'hopper', [0, 0, 0], [0, 0, 0], {
        name: 'Slot 0',
        ...preload([0, 0, 0])
      })
    }
    const doc = { season: 'biobuzz' }
    const result = withElements(
      withRunField(
        buildWorldSpec(objects, 'R', SETTINGS, null, null, () => ({ kind: 'none' })),
        doc,
        runFieldOf(doc, { red: 'start', blue: 'start' }),
        keyT
      ),
      objects,
      'R',
      ON,
      keyT
    )
    const world = new PhysicsWorld(result.spec!)
    let fastest = 0
    let start: SimVec3 | null = null
    for (let k = 0; k <= 400; k++) {
      world.step(k * 5_000_000, {})
      const b = world.elementSnapshot()![PRELOAD_AT]
      start ??= b.position
      fastest = Math.max(fastest, Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z))
    }
    const end = world.elementSnapshot()![PRELOAD_AT]
    const from = start as SimVec3
    return {
      warnings: result.warnings.filter((w) => w.key.startsWith('worldPreload')),
      fastest,
      travel: Math.hypot(end.position.x - from.x, end.position.y - from.y, end.position.z - from.z),
      sink: r - end.position.z,
      asleep: end.asleep
    }
  }

  // 6a 리뷰 3: 위의 천장 판 시험은 주기 시작 규칙(ballContact.ts loading: 앞 하위 단계보다 깊어질 때만)을 지워도, 그 규칙에 앞
  // 깊이를 넘기는 배선(elementWorld.ts depths → normalRow previous)을 끊어도 되찾기(PINCH_RECOVERY_SPEED)만으로 통과했다. 벌어진
  // 쐐기(바닥과 115° 기운 판, 열린 각 65°: 마찰이 붙잡는 각 2·atan μ = 48.5°보다 넓다)에 8 mm 겹쳐 시작한 공은 두 탄성 접촉이
  // 그대로 밀어내 0.9 m/s로 빠져나가 0.62 m 굴러간다. 시작 겹침을 눌린 최대 깊이로 적으면(규칙이나 배선을 되돌리면) 풀림 선의
  // 힘이 빨리 꺼져 0.53 m/s, 0.30 m다
  it('바닥과 115° 기운 판 사이에 8 mm 겹쳐 시작한 공은 탄성선의 힘으로 빠져나간다(시작 겹침은 이력 주기를 열지 않는다)', () => {
    const run = tilted(115, 0.008)
    expect(run.warnings).toEqual([
      { key: 'worldPreloadOverlap', params: { name: 'Slot 0', target: 'R' } }
    ])
    expect(run.fastest).toBeGreaterThan(0.75)
    expect(run.travel).toBeGreaterThan(0.45)
  })

  // 문구가 말하는 한계(6a 리뷰 3): 위치 풀이에는 마찰이 없어, 열린 각이 2·atan μ(공 0.5와 Collider 0.4의 평균 0.45면 48.5°)보다
  // 좁은 두 면 사이에서 마찰이 붙잡는 공도 pushedOut으로 알린다
  it('바닥과 150° 기운 판 사이(열린 각 30°)에 6 mm 겹친 공은 pushedOut으로 알리지만 마찰에 붙잡혀 눌린 채 남는다', () => {
    const run = tilted(150, 0.006)
    expect(run.warnings).toEqual([
      { key: 'worldPreloadOverlap', params: { name: 'Slot 0', target: 'R' } }
    ])
    expect(run.travel).toBeLessThan(0.01)
    expect(run.sink).toBeGreaterThan(2e-3)
    expect(run.asleep).toBe(true)
  })

  // 문구가 말하는 한계(6a 리뷰 3): 심 행은 더 깊어지는 것만 막는다. 같은 쪽의 더 얕은 겹침이 공을 심 아래로 밀면 그 깊이의 탄성
  // 힘에 튀어 나간다
  it('옆판에 11 mm(심 이상) 겹친 공은 박힌 채 남지만, 같은 쪽에 8 mm 겹친 판이 하나 더 있으면 튀어 나간다(둘 다 embedded)', () => {
    const deep: Box = { id: 'deep', center: [0, r - 0.011 + 0.05, 0.1 - r], size: [0.2, 0.1, 0.2] }
    const shallow: Box = {
      id: 'shallow',
      center: [0, r - 0.008 + 0.005, 0.1 - r],
      size: [0.2, 0.01, 0.2]
    }
    const warned = [{ key: 'worldPreloadEmbedded', params: { name: 'Slot 0', target: 'R' } }]
    const stays = run(scene(r, [deep], [[0, 0, 0]]))
    expect(stays.warnings).toEqual(warned)
    expect(Math.hypot(stays.balls[0][0], stays.balls[0][1])).toBeLessThan(1e-3)
    const thrown = run(scene(r, [deep, shallow], [[0, 0, 0]]))
    expect(thrown.warnings).toEqual(warned)
    expect(Math.hypot(thrown.balls[0][0], thrown.balls[0][1])).toBeGreaterThan(0.3)
  })

  // 6a 리뷰 3: 뒤 자리가 앞 자리 공에 심 이상 박히면 앞 자리를 '고정'으로 두고 고정 자리의 결과를 건너뛰어, 앞 자리 자신의
  // 얕은 겹침 경고(Console과 Preload 카드)가 사라졌다
  it('뒤 자리가 심 이상 박힌 앞 자리도 자기 겹침의 결과를 받는다(옆판 5 mm는 pushedOut, 천장 판 5 mm는 squeezed)', () => {
    const y1 = 2 * r - 0.7 * r
    const pair: Vec3[] = [
      [0, 0, 0],
      [0, y1, 0]
    ]
    // Slot 0 뒤(−y)의 옆판이 5 mm 겹친다. Slot 1은 반대쪽(+y)에서 Slot 0에 0.7·r 박혔다
    const pushed = run(scene(r, [side('a', -(r - 0.005), r)], pair))
    expect(pushed.warnings).toEqual([
      { key: 'worldPreloadOverlap', params: { name: 'Slot 0', target: 'R' } },
      { key: 'worldPreloadEmbedded', params: { name: 'Slot 1', target: 'Slot 0' } }
    ])
    // Slot 0은 옆판에서 밀려난다
    expect(pushed.balls[0][1] - r).toBeGreaterThan(-(r - 0.005) - 1e-3)
    // Slot 0 위만 덮는 좁은 천장 판이 5 mm 누른다(Slot 1에는 닿지 않는다)
    const ceiling: Box = {
      id: 'ceiling',
      center: [0, -0.03, r - 0.005 + 0.005],
      size: [0.2, 0.08, 0.01]
    }
    const squeezed = run(scene(r, [ceiling], pair))
    expect(squeezed.warnings).toEqual([
      { key: 'worldPreloadSqueezed', params: { name: 'Slot 0', target: 'R' } },
      { key: 'worldPreloadEmbedded', params: { name: 'Slot 1', target: 'Slot 0' } }
    ])
    // Slot 0은 판과 바닥 사이에 눌린 채다
    expect(r - squeezed.balls[0][2]).toBeGreaterThan(1e-3)
    // 앞 자리에 자기 겹침이 없으면 뒤 자리의 박힘 하나뿐이다
    expect(run(scene(r, [far], pair)).warnings).toEqual([
      { key: 'worldPreloadEmbedded', params: { name: 'Slot 1', target: 'Slot 0' } }
    ])
  })

  it('뒤판에 붙은 자리가 앞 자리 공과 얕게 겹치면 앞 공이 비켜 pushedOut이다(앞 공도 움직인다)', () => {
    // Slot 1은 −y 옆판 바로 앞(닿기만), Slot 0은 그 +y 쪽에 5 mm 겹침
    const objects = scene(
      r,
      [side('back', -(r + 0.0005), r)],
      [
        [0, 2 * r - 0.005, 0],
        [0, 0, 0]
      ]
    )
    const { warnings, balls } = run(objects)
    expect(warnings).toEqual([
      { key: 'worldPreloadOverlap', params: { name: 'Slot 1', target: 'Slot 0' } }
    ])
    const [a, b] = balls
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 2 * r).toBeGreaterThan(-1e-3)
  })
})

// 6c: 센서·웹캠이 보는 공 층(spec-6c §3). 인스펙터 편집 자세 값·기즈모·INIT 자기 가림 reach가 같은 층을 쓰므로, 층의 공은 시뮬레이터가
// 첫 틱(t = 0)에 만드는 공과 같아야 한다: 섀시 자리는 비트 단위로, 관절 몸체 자리는 1e-9 안에서.
describe('ballLayerFor (6c)', () => {
  const doc = { season: 'biobuzz' }
  const OPTIONS = { season: 'biobuzz', hiveTipped: [false, false] as const, gameElements: true }
  const near = (a: number, b: number, tolerance = 1e-9): void => {
    expect(Math.abs(a - b)).toBeLessThanOrEqual(tolerance)
  }

  // INIT과 같은 조립(playActions.worldFor: 빌더 → 실행의 시즌 → 경기 요소) → JSON → 메인과 같은 검사 → PhysicsWorld 첫 틱의 공
  function simBalls(
    objects: SceneObjects,
    hive: HiveState = { red: 'start', blue: 'start' }
  ): SimElementState[] {
    const field = runFieldOf(doc, hive, true)
    const built = withElements(
      withRunField(buildWorldSpec(objects, 'R', SETTINGS), doc, field, keyT),
      objects,
      'R',
      field,
      keyT
    )
    const parsed = parseWorldSpec(JSON.parse(JSON.stringify(built.spec)))
    if (typeof parsed === 'string') throw new Error(parsed)
    const world = new PhysicsWorld(parsed)
    world.step(0, {})
    return world.elementSnapshot()!
  }

  const chassisScene = (): SceneObjects => {
    const { R, hopper, slotA, slotB } = hopperScene()
    return { R, hopper, slotA, slotB }
  }

  it('섀시 Preload Slot의 공은 시뮬레이터 첫 틱의 공과 비트 단위로 같다(종류·반지름·번호 순서까지)', () => {
    const objects = chassisScene()
    const layer = ballLayerFor(objects, 'R', OPTIONS)!
    const sim = simBalls(objects)
    expect(layer.count).toBe(sim.length)
    expect(layer.count).toBe(PRELOAD_AT + 2)
    expect(layer.kinds).toEqual(sim.map((ball) => ball.kind))
    sim.forEach((ball, i) => {
      expect(layer.centers[3 * i]).toBe(ball.position.x)
      expect(layer.centers[3 * i + 1]).toBe(ball.position.y)
      expect(layer.centers[3 * i + 2]).toBe(ball.position.z)
      expect(layer.radii[i]).toBe(resolveElementType(BIOBUZZ, ball.kind)!.radius)
    })
    // 보이는 공만: 층의 표식은 모두 0
    expect([...layer.flags]).toEqual(new Array(layer.count).fill(0))
    expect(layer.centers).toHaveLength(3 * layer.count)
  })

  it('관절 몸체의 Preload Slot은 1e-9 안(섀시 자리는 비트 단위)이다', () => {
    const objects = hopperScene()
    const layer = ballLayerFor(objects, 'R', OPTIONS)!
    const sim = simBalls(objects)
    expect(layer.count).toBe(PRELOAD_AT + 3)
    sim.forEach((ball, i) => {
      const exact = i < PRELOAD_AT + 2
      for (const [k, value] of [ball.position.x, ball.position.y, ball.position.z].entries()) {
        if (exact) expect(layer.centers[3 * i + k]).toBe(value)
        else near(layer.centers[3 * i + k], value)
      }
    })
  })

  it('팀 Preload Slot이 없으면 자동 프리로드 넷도 센서에 보인다(시뮬레이터 첫 틱의 공과 같다)', () => {
    const objects: SceneObjects = { R: hopperScene().R }
    const layer = ballLayerFor(objects, 'R', OPTIONS)!
    const sim = simBalls(objects)
    expect(robotPreloads(objects, 'R', BIOBUZZ).source).toBe('auto')
    expect(layer.count).toBe(PRELOAD_AT + MAX_PRELOADS)
    expect(sim).toHaveLength(layer.count)
    sim.forEach((ball, i) => {
      expect(layer.centers[3 * i]).toBe(ball.position.x)
      expect(layer.centers[3 * i + 1]).toBe(ball.position.y)
      expect(layer.centers[3 * i + 2]).toBe(ball.position.z)
    })
    // 자동 자리는 POLLEN이다
    expect(layer.kinds.slice(PRELOAD_AT)).toEqual(Array(MAX_PRELOADS).fill('pollen'))
  })

  it('HIVE 시작 상태는 위로 향한 CELL의 NECTAR만 바꾼다(GARDEN·FLOWER·프리로드는 그대로)', () => {
    const objects = chassisScene()
    const states: HiveState[] = [
      { red: 'start', blue: 'start' },
      { red: 'tipped', blue: 'start' },
      { red: 'start', blue: 'tipped' },
      { red: 'tipped', blue: 'tipped' }
    ]
    const layers = states.map((hive) =>
      ballLayerFor(objects, 'R', {
        ...OPTIONS,
        hiveTipped: [hive.red === 'tipped', hive.blue === 'tipped']
      })!
    )
    layers.forEach((layer, i) => {
      const sim = simBalls(objects, states[i])
      expect(layer.count, `hive ${i}`).toBe(sim.length)
      sim.forEach((ball, k) => {
        expect(layer.centers[3 * k], `hive ${i} ball ${k}`).toBe(ball.position.x)
        expect(layer.centers[3 * k + 1]).toBe(ball.position.y)
        expect(layer.centers[3 * k + 2]).toBe(ball.position.z)
      })
    })
    // 시작 배치 가운데 GARDEN·FLOWER(앞 24)는 어느 상태에서나 같다
    const garden = BIOBUZZ.elements!.layout.filter((p) => p.group !== 'hiveCell').length
    const fixed = (layer: NonNullable<(typeof layers)[0]>): number[] => [
      ...layer.centers.slice(0, 3 * garden)
    ]
    for (const layer of layers) expect(fixed(layer)).toEqual(fixed(layers[0]))
    // 프리로드(뒤 둘)도 같다
    for (const layer of layers) {
      expect([...layer.centers.slice(3 * (layer.count - 2))]).toEqual([
        ...layers[0].centers.slice(3 * (layers[0].count - 2))
      ])
    }
    // 위로 향한 CELL이 바뀌므로 어느 상태에서는 CELL 공의 자리가 다르다
    const cell = (layer: NonNullable<(typeof layers)[0]>): string =>
      [...layer.centers.slice(3 * garden, 3 * (layer.count - 2))].join()
    expect(new Set(layers.map(cell)).size).toBeGreaterThan(1)
  })

  it('끄거나 시즌에 공이 없거나 로봇이 아니면 null(공 없는 필드와 같은 계산)', () => {
    const objects = chassisScene()
    expect(ballLayerFor(objects, 'R', OPTIONS)).not.toBeNull()
    expect(ballLayerFor(objects, 'R', { ...OPTIONS, gameElements: false })).toBeNull()
    expect(ballLayerFor(objects, 'R', { ...OPTIONS, gameElements: undefined })).toBeNull()
    expect(ballLayerFor(objects, 'R', { ...OPTIONS, season: 'none' })).toBeNull()
    // 모르는 시즌 문자열은 'none'처럼 공이 없다
    expect(ballLayerFor(objects, 'R', { ...OPTIONS, season: 'someFutureSeason' })).toBeNull()
    // 로봇이 아닌 오브젝트·없는 id
    expect(ballLayerFor(objects, 'hopper', OPTIONS)).toBeNull()
    expect(ballLayerFor(objects, 'missing', OPTIONS)).toBeNull()
  })

  it('관절 미리보기는 그 관절 하위의 팀 자리 공만 옮긴다(섀시 자리는 비트 단위로 그대로)', () => {
    const objects = hopperScene()
    const rest = ballLayerFor(objects, 'R', OPTIONS)!
    const lifted = ballLayerFor(objects, 'R', OPTIONS, { values: { lift: 0.1 } })!
    const last = lifted.count - 1
    // 리프트(직선 z) 하위의 마지막 자리만 0.1 m 올라간다
    for (let i = 0; i < last; i++)
      for (let k = 0; k < 3; k++) expect(lifted.centers[3 * i + k]).toBe(rest.centers[3 * i + k])
    near(lifted.centers[3 * last], rest.centers[3 * last], 1e-12)
    near(lifted.centers[3 * last + 1], rest.centers[3 * last + 1], 1e-12)
    near(lifted.centers[3 * last + 2] - rest.centers[3 * last + 2], 0.1, 1e-12)
    // 미리보기 값이 없거나 이 로봇의 관절이 아니면 미리보기가 없는 층과 같다
    const previews: JointPreviewState[] = [{ values: {} }, { values: { elsewhere: 0.3 } }]
    for (const preview of previews) {
      const same = ballLayerFor(objects, 'R', OPTIONS, preview)!
      expect([...same.centers]).toEqual([...rest.centers])
    }
  })

  it('편집 자세 층과 씬 뷰가 그리는 공(editElementLayers)이 같은 공이다(그린 공 = 센서가 보는 공)', () => {
    for (const objects of [chassisScene(), hopperScene(), { R: hopperScene().R }]) {
      const layer = ballLayerFor(objects, 'R', OPTIONS)!
      const layers = editElementLayers(objects, 'R', BIOBUZZ, [false, false])
      // 그림은 팀 자리(solid) → 자동 자리(preview) 순, 층은 시뮬레이터 번호 순이라 둘을 이으면 같다
      const drawn = [...layers.solid, ...layers.preview]
      expect(drawn).toHaveLength(layer.count)
      drawn.forEach((ball, i) => {
        expect(ball.kind).toBe(layer.kinds[i])
        for (let k = 0; k < 3; k++) near(ball.position[k], layer.centers[3 * i + k], 1e-12)
      })
    }
  })

  it('배치 부분은 (시즌 판, HIVE 상태)마다 한 번 만든다: 층을 고쳐도 다음 층에 새지 않는다', () => {
    const objects = chassisScene()
    const first = ballLayerFor(objects, 'R', OPTIONS)!
    first.centers.fill(0)
    first.radii.fill(0)
    const again = ballLayerFor(objects, 'R', OPTIONS)!
    expect(again.centers.some((value) => value !== 0)).toBe(true)
    expect(again.radii.every((value) => value > 0)).toBe(true)
    // 같은 입력의 편집 자세 공 목록은 같다
    expect(editBalls(objects, 'R', BIOBUZZ, [false, false])).toEqual(
      editBalls(objects, 'R', BIOBUZZ, [false, false])
    )
    // 로봇을 지정하지 않으면 시작 배치만
    expect(editBalls(objects, null, BIOBUZZ, [false, false])).toHaveLength(PRELOAD_AT)
    expect(editBalls(objects, 'R', resolveSeason('none'), [false, false])).toEqual([])
  })
})
