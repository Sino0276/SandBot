import { describe, expect, it } from 'vitest'
import { ballBlocks, withBalls, type BallRays } from './ballRays'
import { readColorSensor } from './colorSensor'
import { resolveElementType } from './elements/elementData'
import {
  FieldRaycaster,
  MIN_RAY_T,
  type PanelMirror,
  type RayCaster,
  type RayHit
} from './fieldRaycast'
import { readRangeSensor } from './rangeSensor'
import { resolveSeason } from './seasons/seasons'
import {
  aimedPose,
  ballField,
  ballLayer,
  DEG,
  emptyBallField,
  sensedBox,
  testField
} from './testkit'
import type { SimElementKind, Vec3 } from './worldSpec'

// 6c: 공 층(ballRays.ts, spec-6c §1)의 단위 시험. 구 교차는 사칙연산과 sqrt만 쓰므로 정확한 값(2의 거듭제곱 위치)은 비트까지 같다.

const BIOBUZZ = resolveSeason('biobuzz')
const POLLEN = resolveElementType(BIOBUZZ, 'pollen') as NonNullable<
  ReturnType<typeof resolveElementType>
>
const NECTAR_RED = resolveElementType(BIOBUZZ, 'nectarRed') as typeof POLLEN
const R = POLLEN.radius
const CORE = POLLEN.contact.coreDepthRatio * R
const X: Vec3 = { x: 1, y: 0, z: 0 }
const O: Vec3 = { x: 0, y: 0, z: 0.6 }

const F = emptyBallField()
const caster = (field = F): FieldRaycaster => new FieldRaycaster(field)
const castWith = (
  balls: BallRays | null,
  origin: Vec3 = O,
  dir: Vec3 = X,
  maxT = 2.5,
  field = F
): RayHit | null => withBalls(caster(field), field, balls).cast(origin, dir, maxT)

// 중심이 (cx, cy, cz)인 POLLEN 하나
const one = (cx: number, cy = 0, cz = O.z, extra: { flags?: number; kind?: SimElementKind } = {}) =>
  ballLayer([{ x: cx, y: cy, z: cz, ...extra }])

describe('withBalls 항등', () => {
  it('공이 없으면 같은 캐스터 객체를 돌려준다(null·undefined·count 0·비유한 count)', () => {
    const c = caster()
    expect(withBalls(c, F, null)).toBe(c)
    expect(withBalls(c, F, undefined)).toBe(c)
    const full = one(0.5)
    expect(withBalls(c, F, { ...full, count: 0 })).toBe(c)
    expect(withBalls(c, F, { ...full, count: NaN })).toBe(c)
    expect(withBalls(c, F, ballLayer([]))).toBe(c)
    expect(withBalls(c, F, full)).not.toBe(c)
  })

  it('ballBlocks: null·undefined·count 0은 false', () => {
    expect(ballBlocks(null, O, X, 2.5)).toBe(false)
    expect(ballBlocks(undefined, O, X, 2.5)).toBe(false)
    expect(ballBlocks(ballLayer([]), O, X, 2.5)).toBe(false)
    expect(ballBlocks({ ...one(0.5), count: 0 }, O, X, 2.5)).toBe(false)
  })
})

describe('구 교차(cast)', () => {
  it('정면: t = 거리 − r, 법선 정면, 재질은 시즌 값, surface는 공 번호와 종류', () => {
    const hit = castWith(one(0.5)) as RayHit
    expect(hit.t).toBeCloseTo(0.5 - R, 12)
    expect(hit.cosIncidence).toBeCloseTo(1, 12)
    expect(hit.cosIncidence).toBeLessThanOrEqual(1)
    expect(hit.rgb).toBe(POLLEN.material.rgb)
    expect(hit.nir).toBe(POLLEN.material.nir)
    expect(hit.surface).toEqual({ kind: 'ball', index: 0, element: 'pollen' })
  })

  it('종류마다 재질: NECTAR 빨강', () => {
    const hit = castWith(one(0.5, 0, O.z, { kind: 'nectarRed' }), O, X) as RayHit
    expect(hit.surface).toEqual({ kind: 'ball', index: 0, element: 'nectarRed' })
    expect(hit.rgb).toBe(NECTAR_RED.material.rgb)
    expect(hit.nir).toBe(NECTAR_RED.material.nir)
    // 반지름은 층 값이다(NECTAR Ø 91.4 mm가 아니라 ballLayer가 넣은 값)
    expect(hit.t).toBeCloseTo(0.5 - NECTAR_RED.radius, 12)
  })

  it('옆으로 h 어긋난 공: t = 거리 − √(r² − h²), cos = √(r² − h²)/r', () => {
    for (const h of [0.1 * R, 0.5 * R, 0.9 * R]) {
      const hit = castWith(one(0.5, h)) as RayHit
      const chord = Math.sqrt(R * R - h * h)
      expect(hit.t).toBeCloseTo(0.5 - chord, 12)
      expect(hit.cosIncidence).toBeCloseTo(chord / R, 12)
    }
  })

  it('빗나감·스침: r보다 먼 옆은 null, 스치는 광선은 cos가 0이 되지 않는다', () => {
    expect(castWith(one(0.5, 1.001 * R))).toBeNull()
    expect(castWith(one(0.5, -1.001 * R))).toBeNull()
    const grazing = castWith(one(0.5, (1 - 1e-9) * R)) as RayHit
    expect(grazing).not.toBeNull()
    expect(grazing.cosIncidence).toBeGreaterThan(0)
    expect(grazing.cosIncidence).toBeLessThan(1e-3)
    // 정확히 접하는 광선은 맞든 안 맞든 cos는 0이 아니다
    const tangent = castWith(one(0.5, R))
    if (tangent) expect(tangent.cosIncidence).toBeGreaterThanOrEqual(1e-12)
  })

  it('공이 광선 뒤거나 maxT 밖이면 null, 경계는 닫힌 구간', () => {
    expect(castWith(one(-0.5))).toBeNull()
    expect(castWith(one(0.5), O, X, 0.4)).toBeNull()
    const t = 0.5 - R
    expect(castWith(one(0.5), O, X, t + 1e-9)).not.toBeNull()
    expect(castWith(one(0.5), O, X, t - 1e-9)).toBeNull()
  })

  it('원점이 공 안(심 깊이 안): 중심을 향하는 광선만 MIN_RAY_T에 맞고, 심보다 깊으면 무시', () => {
    // 공 중심을 원점에서 +x로 (R − depth)에 둔다: 원점은 공 표면에서 depth만큼 안쪽
    const at = (depth: number): BallRays => one(R - depth)
    for (const depth of [0, 0.25 * CORE, 0.5 * CORE, 0.99 * CORE]) {
      const toward = castWith(at(depth), { x: 0, y: 0, z: O.z }, X) as RayHit
      expect(toward.t).toBe(MIN_RAY_T)
      expect(toward.surface).toEqual({ kind: 'ball', index: 0, element: 'pollen' })
      expect(toward.cosIncidence).toBeCloseTo(1, 12)
      expect(castWith(at(depth), { x: 0, y: 0, z: O.z }, { x: -1, y: 0, z: 0 })).toBeNull()
      // 접선 방향은 (b = 0) 맞지 않는다
      expect(castWith(at(depth), { x: 0, y: 0, z: O.z }, { x: 0, y: 1, z: 0 })).toBeNull()
    }
    // 심 깊이보다 깊으면 그 공을 무시한다(중심 위도 포함)
    for (const depth of [1.01 * CORE, 2 * CORE, 0.9 * R, R]) {
      expect(castWith(at(depth), { x: 0, y: 0, z: O.z }, X)).toBeNull()
    }
  })

  it('원점이 공 안: 비스듬한 광선의 cos는 n = p/|p|와의 내적', () => {
    const depth = 0.5 * CORE
    const d = { x: Math.cos(30 * DEG), y: Math.sin(30 * DEG), z: 0 }
    const hit = castWith(one(R - depth), { x: 0, y: 0, z: O.z }, d) as RayHit
    expect(hit.t).toBe(MIN_RAY_T)
    // p = (−(R − depth), 0, 0), n = (−1, 0, 0)
    expect(hit.cosIncidence).toBeCloseTo(Math.cos(30 * DEG), 12)
  })

  it('깊이 넘게 박힌 공은 더 먼 공을 가리지 않는다', () => {
    const balls = ballLayer([
      { x: R - 2 * CORE, y: 0, z: O.z },
      { x: 0.5, y: 0, z: O.z }
    ])
    const hit = castWith(balls, { x: 0, y: 0, z: O.z }, X) as RayHit
    expect(hit.surface).toMatchObject({ kind: 'ball', index: 1 })
    expect(hit.t).toBeCloseTo(0.5 - R, 12)
  })

  it('필드 밖 공(비트 2)은 건너뛰고 잠든 공(비트 1)은 보인다', () => {
    expect(castWith(one(0.5, 0, O.z, { flags: 2 }))).toBeNull()
    expect(castWith(one(0.5, 0, O.z, { flags: 3 }))).toBeNull()
    expect(castWith(one(0.5, 0, O.z, { flags: 1 }))).not.toBeNull()
    // 필드 밖 공이 더 먼 보이는 공을 가리지 않는다
    const balls = ballLayer([
      { x: 0.3, y: 0, z: O.z, flags: 2 },
      { x: 0.8, y: 0, z: O.z }
    ])
    const hit = castWith(balls) as RayHit
    expect(hit.surface).toMatchObject({ kind: 'ball', index: 1 })
    // 원점이 필드 밖 공 안이어도 그 공은 없는 것이다
    expect(castWith(one(R - 0.5 * CORE, 0, O.z, { flags: 2 }), { x: 0, y: 0, z: O.z })).toBeNull()
  })

  it('공끼리: 가장 가까운 것, 같은 거리면 낮은 번호', () => {
    const near = castWith(
      ballLayer([
        { x: 0.8, y: 0, z: O.z },
        { x: 0.4, y: 0, z: O.z }
      ])
    ) as RayHit
    expect(near.surface).toMatchObject({ index: 1 })
    const same = castWith(
      ballLayer([
        { x: 0.6, y: 0, z: O.z },
        { x: 0.4, y: 0, z: O.z },
        { x: 0.4, y: 0, z: O.z },
        { x: 0.4, y: 0, z: O.z, kind: 'nectarRed', r: R }
      ])
    ) as RayHit
    expect(same.surface).toMatchObject({ index: 1, element: 'pollen' })
    // 두 공의 t가 비트까지 같아도 앞 번호
    const twin = castWith(
      ballLayer([
        { x: 0.5, y: 0, z: O.z, kind: 'nectarBlue', r: R },
        { x: 0.5, y: 0, z: O.z }
      ])
    ) as RayHit
    expect(twin.surface).toMatchObject({ index: 0, element: 'nectarBlue' })
  })

  it('시즌이 모르는 종류와 비유한 좌표는 건너뛴다(던지지 않고 더 먼 공을 가리지 않음)', () => {
    const bogus = ballLayer([
      { x: 0.3, y: 0, z: O.z, kind: 'bogus' as SimElementKind },
      { x: 0.7, y: 0, z: O.z }
    ])
    expect((castWith(bogus) as RayHit).surface).toMatchObject({ index: 1 })
    const nan = ballLayer([
      { x: NaN, y: 0, z: O.z },
      { x: 0.7, y: Infinity, z: O.z },
      { x: 0.9, y: 0, z: O.z }
    ])
    expect((castWith(nan) as RayHit).surface).toMatchObject({ index: 2 })
    // 공 표가 없는 필드(공 없는 시즌)는 재질이 없어 아무 공도 맞지 않는다
    const plain = testField({}, 10)
    expect(castWith(one(0.5), O, X, 2.5, plain)).toBeNull()
  })
})

describe('바탕 면과의 순서(엄격히 가까울 때만 공)', () => {
  // 모두 2의 거듭제곱 위치라 t = 1이 비트까지 정확하다: 중심 (1.25, 0, 0), r 0.25, 원점 0, +x
  const big = {
    ...POLLEN,
    radius: 0.25
  }
  const bigField = (structures: ReturnType<typeof sensedBox>[] = []) =>
    ballField(
      {
        elements: { types: [big, ...(BIOBUZZ.elements?.types.slice(1) ?? [])], layout: [] },
        structures
      },
      10
    )
  const bigBall = ballLayer([{ x: 1.25, y: 0, z: 0, r: 0.25 }])
  const zero: Vec3 = { x: 0, y: 0, z: 0 }

  it('구조물과 t가 같으면 구조물, 공이 조금이라도 가까우면 공', () => {
    const tie = bigField([sensedBox({ x: 1.5, y: 0, z: 0 }, { x: 1, y: 4, z: 4 })])
    const hit = castWith(bigBall, zero, X, 2.5, tie) as RayHit
    expect(hit.t).toBe(1)
    expect(hit.surface).toEqual({ kind: 'structure', index: 0 })
    const behind = bigField([sensedBox({ x: 1.5 + 1e-6, y: 0, z: 0 }, { x: 1, y: 4, z: 4 })])
    const ball = castWith(bigBall, zero, X, 2.5, behind) as RayHit
    expect(ball.t).toBe(1)
    expect(ball.surface).toMatchObject({ kind: 'ball' })
    // 구조물이 공보다 가까우면 구조물
    const front = bigField([sensedBox({ x: 0.5, y: 0, z: 0 }, { x: 0.2, y: 4, z: 4 })])
    expect((castWith(bigBall, zero, X, 2.5, front) as RayHit).surface).toEqual({
      kind: 'structure',
      index: 0
    })
  })

  it('바닥과 t가 같으면(원점이 바닥 위, 공이 바닥에 눌림) 바닥, 위로 가면 공', () => {
    // 공 중심 (0, 0, R − 5 mm): 바닥에 5 mm 눌렸다. 원점 (1 cm, 0, 0)은 바닥 위이고 공 안(깊이 3.4 mm < 심 10.7 mm)
    const balls = ballLayer([{ x: 0, y: 0, z: R - 0.005 }])
    const origin = { x: 0.01, y: 0, z: 0 }
    const down = { x: -1 / Math.hypot(1, 0.1), y: 0, z: -0.1 / Math.hypot(1, 0.1) }
    const floor = castWith(balls, origin, down) as RayHit
    expect(floor.t).toBe(MIN_RAY_T)
    expect(floor.surface).toEqual({ kind: 'floor' })
    const up = { x: down.x, y: 0, z: -down.z }
    const ball = castWith(balls, origin, up) as RayHit
    expect(ball.t).toBe(MIN_RAY_T)
    expect(ball.surface).toMatchObject({ kind: 'ball', index: 0 })
  })

  it('벽 판 앞의 공은 공, 벽 뒤(판 너머)의 공은 보이지 않고 벽이 맞는다', () => {
    const field = ballField()
    const wall = field.perimeter.innerHalf + field.perimeter.panelInset
    const origin = { x: wall - 0.6, y: 0, z: 0.1 }
    const base = new FieldRaycaster(field).cast(origin, X, 2.5) as RayHit
    expect(base.surface).toMatchObject({ kind: 'panel' })
    const front = withBalls(
      new FieldRaycaster(field),
      field,
      ballLayer([{ x: wall - 0.3, y: 0, z: 0.1 }])
    ).cast(origin, X, 2.5) as RayHit
    expect(front.surface).toMatchObject({ kind: 'ball' })
    // 벽 너머: 바탕 면이 더 가깝다
    const beyond = withBalls(
      new FieldRaycaster(field),
      field,
      ballLayer([{ x: wall + 0.3, y: 0, z: 0.1 }])
    ).cast(origin, X, 2.5) as RayHit
    expect(beyond).toEqual(base)
  })
})

describe('blocked·ballBlocks', () => {
  it('두 플래그 모두 공이 가리고, 구간은 열려 있다', () => {
    const c = withBalls(caster(), F, one(0.5))
    const entry = 0.5 - R
    for (const flag of ['sensed', 'occludes'] as const) {
      expect(c.blocked(O, X, 2.5, flag)).toBe(true)
      expect(c.blocked(O, X, entry + 1e-9, flag)).toBe(true)
      expect(c.blocked(O, X, entry - 1e-9, flag)).toBe(false)
      expect(c.blocked(O, { x: -1, y: 0, z: 0 }, 2.5, flag)).toBe(false)
      expect(c.blocked(O, { x: 0, y: 1, z: 0 }, 2.5, flag)).toBe(false)
    }
    expect(ballBlocks(one(0.5), O, X, 2.5)).toBe(true)
    // 열린 구간: maxT가 들어가는 점과 같으면 가리지 않는다(t < maxT)
    const hit = castWith(one(0.5)) as RayHit
    expect(ballBlocks(one(0.5), O, X, hit.t)).toBe(false)
  })

  it('원점이 공 안이면 그 공은 가리지 않고, 필드 밖 공도 가리지 않는다', () => {
    expect(ballBlocks(one(R * 0.5), { x: 0, y: 0, z: O.z }, X, 2.5)).toBe(false)
    expect(ballBlocks(one(0.5, 0, O.z, { flags: 2 }), O, X, 2.5)).toBe(false)
    expect(ballBlocks(one(0.5, 0, O.z, { flags: 1 }), O, X, 2.5)).toBe(true)
    // 안인 공이 있어도 밖의 다른 공은 가린다
    const balls = ballLayer([
      { x: R * 0.5, y: 0, z: O.z },
      { x: 0.5, y: 0, z: O.z }
    ])
    expect(ballBlocks(balls, { x: 0, y: 0, z: O.z }, X, 2.5)).toBe(true)
  })

  it('바탕 구조물과 공 가운데 하나만 막아도 막힌다', () => {
    const field = emptyBallField({
      structures: [sensedBox({ x: 1, y: 0, z: O.z }, { x: 0.2, y: 1, z: 1 })]
    })
    const plain = withBalls(caster(field), field, one(-1))
    expect(plain.blocked(O, X, 2.5, 'sensed')).toBe(true)
    const both = withBalls(caster(field), field, one(0.4))
    expect(both.blocked(O, X, 2.5, 'occludes')).toBe(true)
    expect(both.blocked(O, X, 0.2, 'occludes')).toBe(false)
  })
})

describe('panelMirrors: 공이 가린 수선은 거울 후보에서 뺀다', () => {
  const field = ballField()
  const wall = field.perimeter.innerHalf + field.perimeter.panelInset
  const origin = { x: wall - 0.6, y: 0, z: 0.1 }

  it('수선 위의 공은 후보를 지우고, 옆·벽 너머의 공은 지우지 않는다', () => {
    const base = new FieldRaycaster(field).panelMirrors(origin, X)
    expect(base).toHaveLength(1)
    const mirrors = (balls: BallRays | null): PanelMirror[] =>
      withBalls(new FieldRaycaster(field), field, balls).panelMirrors(origin, X)
    expect(mirrors(one(wall - 0.3, 0, 0.1))).toEqual([])
    expect(mirrors(one(wall - 0.3, 3 * R, 0.1))).toEqual(base)
    expect(mirrors(one(wall + 0.3, 0, 0.1))).toEqual(base)
    expect(mirrors(one(wall - 0.3, 0, 0.1, { flags: 2 }))).toEqual(base)
    expect(mirrors(null)).toEqual(base)
  })

  it('남은 후보의 순서는 바뀌지 않는다', () => {
    const candidates: PanelMirror[] = [
      { wall: 'plusX', distance: 1, angle: 0.1 },
      { wall: 'plusY', distance: 1, angle: 0.2 },
      { wall: 'minusX', distance: 1, angle: 0.3 },
      { wall: 'minusY', distance: 1, angle: 0.4 }
    ]
    const stub: RayCaster = {
      cast: () => null,
      blocked: () => false,
      panelMirrors: () => candidates
    }
    // 원점에서 +y 방향 수선(plusY)과 −x 방향 수선(minusX) 위에 공
    const balls = ballLayer([
      { x: 0, y: 0.5, z: 0 },
      { x: -0.5, y: 0, z: 0 }
    ])
    const kept = withBalls(stub, F, balls).panelMirrors({ x: 0, y: 0, z: 0 }, X)
    expect(kept.map((m) => m.wall)).toEqual(['plusX', 'minusY'])
  })

  it('벽을 보는 낮은 센서 앞의 공: 공 거리를 읽고 거울(+수십 mm)이 섞이지 않는다', () => {
    // 센서 높이 = 공 반지름, 바닥에 놓인 공. 거울 후보가 가려지지 않으면 판 거울 반환이 신호에 섞여 값이 밀린다
    const sensorX = 0.5
    const pose = aimedPose({ x: sensorX, y: 0, z: R })
    const gap = [0.05, 0.1, 0.2, 0.4]
    const reads = gap.map((D) => {
      const balls = ballLayer([{ x: sensorX + D + R, y: 0, z: R }])
      return readRangeSensor(withBalls(new FieldRaycaster(field), field, balls), pose)
    })
    // 거울을 가리지 않는 캐스터(공 cast만): 같은 장면의 값이 크게 밀린다
    const blind = gap.map((D) => {
      const balls = ballLayer([{ x: sensorX + D + R, y: 0, z: R }])
      const full = withBalls(new FieldRaycaster(field), field, balls)
      const noMirror: RayCaster = {
        cast: (o, d, m) => full.cast(o, d, m),
        blocked: (o, d, m, f) => full.blocked(o, d, m, f),
        panelMirrors: (o, a) => new FieldRaycaster(field).panelMirrors(o, a)
      }
      return readRangeSensor(noMirror, pose)
    })
    // 조사 표(5/10/20/40 cm → 51/102/206/396 mm): 곡률로 5–20 cm는 조금 길고, 40 cm는 낮은 센서의 바닥 광선이 4 mm 당긴다
    expect(reads.map((r) => r.distance)).toEqual([0.051, 0.102, 0.206, 0.396])
    expect(reads.map((r) => r.surface)).toEqual(
      gap.map(() => ({ kind: 'ball', index: 0, element: 'pollen' }))
    )
    // 거울을 가리지 않으면 같은 장면이 53/114/279/784 mm로 밀린다
    expect(blind.map((r) => r.distance)).toEqual([0.053, 0.114, 0.279, 0.784])
    // 20 cm에서 거울을 못 가리면 +73 mm 밀린다(조사 +80 mm)
    expect((blind[2].distance as number) - (reads[2].distance as number)).toBeGreaterThan(0.06)
  })
})

describe('센서 읽기와의 결합', () => {
  it('거리 센서: 공 하나를 정면으로 5/10/20 cm → 51/102/206 mm(조사 표), 최대 약 0.5 m', () => {
    const pose = aimedPose(O)
    const read = (D: number): ReturnType<typeof readRangeSensor> =>
      readRangeSensor(withBalls(caster(), F, one(D + R)), pose)
    expect(read(0.05).distance).toBe(0.051)
    expect(read(0.1).distance).toBe(0.102)
    expect(read(0.2).distance).toBe(0.206)
    // 정면 평면이면 D 그대로인데 곡률로 늘 조금 길다(+0.6/+2.3/+5.6 mm)
    expect(read(0.05).raw as number).toBeGreaterThan(0.05)
    expect(read(0.2).raw as number).toBeLessThan(0.2 + 0.0075)
    expect(read(0.1).surface).toEqual({ kind: 'ball', index: 0, element: 'pollen' })
    // 광선 수: 10 cm까지 61/61, 20 cm에서 37
    expect(read(0.1).rays.filter((t) => t !== null)).toHaveLength(61)
    expect(read(0.2).rays.filter((t) => t !== null)).toHaveLength(37)
    // 읽을 수 있는 가장 먼 거리(고립된 POLLEN): 0.5 m 근처에서 문턱을 넘어 범위 밖(null)
    expect(read(0.5).distance).not.toBeNull()
    let max = 0
    for (let D = 0.3; D <= 1; D += 0.01) if (read(D).distance !== null) max = D
    expect(max).toBeGreaterThan(0.5)
    expect(max).toBeLessThan(0.6)
    expect(read(0.8).distance).toBeNull()
  })

  it('컬러 센서: 정면 평면 POLLEN과 3 cm까지 같고 4 cm에서 발자국이 공 밖으로 나간다(알려진 절벽)', () => {
    const sensor = aimedPose({ x: 0, y: 0, z: 0 }, 0, 90 * DEG)
    const pollenMaterial = POLLEN.material
    for (const d of [0.01, 0.02, 0.03]) {
      const ball = readColorSensor(withBalls(caster(), F, one(0, 0, R + d)), sensor)
      // 같은 재질의 넓은 판(면이 센서에서 d 위)
      const plateField = emptyBallField({
        structures: [sensedBox({ x: 0, y: 0, z: d + 0.5 }, { x: 4, y: 4, z: 1 }, 0, pollenMaterial)]
      })
      const plate = readColorSensor(new FieldRaycaster(plateField), sensor)
      expect([ball.red, ball.green, ball.blue, ball.proximity]).toEqual([
        plate.red,
        plate.green,
        plate.blue,
        plate.proximity
      ])
      expect(ball.surface).toMatchObject({ kind: 'ball' })
      expect(ball.distance).toBeCloseTo(d, 12)
    }
    // 4 cm: 바깥 여섯 광선이 공을 빗나가 배경(0.2)만 더해져 판보다 훨씬 어둡다
    const d = 0.04
    const ball = readColorSensor(withBalls(caster(), F, one(0, 0, R + d)), sensor)
    const plateField = emptyBallField({
      structures: [sensedBox({ x: 0, y: 0, z: d + 0.5 }, { x: 4, y: 4, z: 1 }, 0, pollenMaterial)]
    })
    const plate = readColorSensor(new FieldRaycaster(plateField), sensor)
    expect(ball.footprint.filter((t) => t !== null)).toHaveLength(1)
    expect(plate.footprint.filter((t) => t !== null)).toHaveLength(7)
    expect(ball.proximity).toBeLessThan(plate.proximity / 3)
    expect(ball.red).toBeLessThan(plate.red / 2)
  })

  it('컬러 센서: 축이 빗나가면 공 가장자리가 발자국에 닿아도 배경값(4c 규칙 유지)', () => {
    const sensor = aimedPose({ x: 0, y: 0, z: 0 }, 0, 90 * DEG)
    // 공 가장자리가 센서 위 2 cm에서 축 밖 3 cm: 축은 빗나가고 기울어진 발자국 광선은 공을 스칠 수 있다
    const reading = readColorSensor(withBalls(caster(), F, one(R + 0.001, 0, 0.02 + R)), sensor)
    expect([reading.red, reading.green, reading.blue, reading.proximity]).toEqual([79, 85, 55, 27])
    expect(reading.surface).toBeNull()
  })

  it('컬러 색조 순서: POLLEN 노랑, 빨강 NECTAR 빨강, 파랑 NECTAR 파랑, 타일은 회색', () => {
    const sensor = aimedPose({ x: 0, y: 0, z: 0 }, 0, 90 * DEG)
    const hue = (kind: SimElementKind, d: number): number => {
      const type = resolveElementType(BIOBUZZ, kind) as typeof POLLEN
      const c = readColorSensor(
        withBalls(caster(), F, ballLayer([{ x: 0, y: 0, z: type.radius + d, kind }])),
        sensor
      )
      const max = Math.max(c.red, c.green, c.blue)
      const min = Math.min(c.red, c.green, c.blue)
      // HSV 색조(°). 드라이버 보정(red × 1.07, blue × 1.55)을 적용한 값
      const r = Math.min(65535, c.red * 1.07)
      const g = c.green
      const b = Math.min(65535, c.blue * 1.55)
      const top = Math.max(r, g, b)
      const bottom = Math.min(r, g, b)
      if (top === bottom || max === min) return 0
      let h: number
      if (top === r) h = ((g - b) / (top - bottom)) % 6
      else if (top === g) h = (b - r) / (top - bottom) + 2
      else h = (r - g) / (top - bottom) + 4
      return (h * 60 + 360) % 360
    }
    for (const d of [0.01, 0.02]) {
      expect(hue('pollen', d)).toBeGreaterThan(30)
      expect(hue('pollen', d)).toBeLessThan(70)
      const red = hue('nectarRed', d)
      expect(red < 20 || red > 340).toBe(true)
      expect(hue('nectarBlue', d)).toBeGreaterThan(200)
      expect(hue('nectarBlue', d)).toBeLessThan(250)
    }
    // 근접(PS): 공 없는 필드(배경 27)보다 크다
    const near = readColorSensor(withBalls(caster(), F, one(0, 0, R + 0.02)), sensor)
    expect(near.proximity).toBeGreaterThan(27)
  })
})

// ---- 차분·무작위 ----

// 결정적 의사 난수(mulberry32)
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('차분: 공이 광선에 닿지 않으면 읽기가 비트까지 같다', () => {
  it('원뿔 밖(뒤)·필드 밖 공: 거리·컬러 읽기 전체가 공 층 없는 값과 같다(BIOBUZZ 필드)', () => {
    const field = BIOBUZZ
    const base = new FieldRaycaster(field)
    const rand = rng(61)
    for (let n = 0; n < 40; n++) {
      const origin = {
        x: (rand() * 2 - 1) * 1.6,
        y: (rand() * 2 - 1) * 1.6,
        z: 0.02 + rand() * 0.3
      }
      const yaw = (rand() * 2 - 1) * Math.PI
      const pitch = (rand() * 2 - 1) * 0.6
      const pose = aimedPose(origin, yaw, pitch)
      const axis = { x: pose.rotation[0], y: pose.rotation[3], z: pose.rotation[6] }
      const list: Parameters<typeof ballLayer>[0][number][] = []
      // 센서 뒤쪽(원점에서 축 반대 방향 1 cm 이상) 공들: 앞쪽 반공간의 광선은 닿지 않는다
      for (let k = 0; k < 6; k++) {
        const behind = 0.05 + rand() * 0.8
        list.push({
          x: origin.x - axis.x * behind + (rand() - 0.5) * 0.02,
          y: origin.y - axis.y * behind + (rand() - 0.5) * 0.02,
          z: origin.z - axis.z * behind + (rand() - 0.5) * 0.02
        })
      }
      // 축 바로 앞이지만 필드 밖 표식인 공
      for (let k = 0; k < 4; k++) {
        const ahead = 0.03 + rand() * 0.6
        list.push({
          x: origin.x + axis.x * ahead,
          y: origin.y + axis.y * ahead,
          z: origin.z + axis.z * ahead,
          flags: 2
        })
      }
      const layer = ballLayer(list)
      // 센서 뒤 공이 원점을 품는 드문 경우(반지름 안)는 원점이 공 안이라 보이므로 건너뛴다
      const insideSome = list.some(
        (b) => Math.hypot(b.x - origin.x, b.y - origin.y, b.z - origin.z) <= 0.05 && !b.flags
      )
      if (insideSome) continue
      const composite = withBalls(base, field, layer)
      expect(readRangeSensor(composite, pose)).toStrictEqual(readRangeSensor(base, pose))
      expect(readColorSensor(composite, pose)).toStrictEqual(readColorSensor(base, pose))
    }
  })

  it('빈 층은 같은 캐스터라 모든 호출의 결과가 같은 객체 모양이다', () => {
    const base = new FieldRaycaster(BIOBUZZ)
    expect(withBalls(base, BIOBUZZ, ballLayer([]))).toBe(base)
  })
})

describe('무작위: 독립 식과 대조', () => {
  it('원점이 공 밖인 광선: 안정형 근 q/(−b + √disc)와 t·cos가 1e-9 안에서 같다', () => {
    const rand = rng(7)
    let hits = 0
    for (let n = 0; n < 400; n++) {
      // 광선이 위로 가도록(바닥·벽을 맞지 않는다) 공은 원점보다 늘 높다
      const c = { x: rand() * 2 - 1, y: rand() * 2 - 1, z: 1 + rand() * 0.5 }
      const r = 0.02 + rand() * 0.04
      const o = { x: rand() * 2 - 1, y: rand() * 2 - 1, z: 0.3 + rand() * 0.5 }
      const aimTo = {
        x: c.x - o.x + (rand() - 0.5) * 0.15,
        y: c.y - o.y + (rand() - 0.5) * 0.15,
        z: c.z - o.z + (rand() - 0.5) * 0.15
      }
      const len = Math.hypot(aimTo.x, aimTo.y, aimTo.z)
      const d = { x: aimTo.x / len, y: aimTo.y / len, z: aimTo.z / len }
      const p = { x: o.x - c.x, y: o.y - c.y, z: o.z - c.z }
      const b = p.x * d.x + p.y * d.y + p.z * d.z
      const q = p.x * p.x + p.y * p.y + p.z * p.z - r * r
      if (q <= 0) continue
      const disc = b * b - q
      // 접하는 근방은 부등호가 반올림에 걸린다
      if (Math.abs(disc) < 1e-9) continue
      const layer = ballLayer([{ x: c.x, y: c.y, z: c.z, r }])
      const hit = castWith(layer, o, d, 5, emptyBallField())
      if (disc < 0 || b >= 0) {
        expect(hit).toBeNull()
        continue
      }
      hits++
      const tStable = q / (-b + Math.sqrt(disc))
      expect(hit).not.toBeNull()
      expect(Math.abs((hit as RayHit).t - Math.max(tStable, MIN_RAY_T))).toBeLessThan(1e-9)
      const hp = { x: o.x + tStable * d.x, y: o.y + tStable * d.y, z: o.z + tStable * d.z }
      const cos = Math.abs((d.x * (hp.x - c.x) + d.y * (hp.y - c.y) + d.z * (hp.z - c.z)) / r)
      expect(Math.abs((hit as RayHit).cosIncidence - Math.max(cos, 1e-12))).toBeLessThan(1e-7)
    }
    expect(hits).toBeGreaterThan(100)
  })
})
