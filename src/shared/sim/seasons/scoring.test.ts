import { describe, expect, it } from 'vitest'
import { elementSpawns, restBodyFrames } from '../elements/spawn'
import { checkFieldSpec, type FieldScoring, type FieldSpec } from './fieldSpec'
import { resolveSeason } from './seasons'

// 6d-1 득점표 데이터(spec-6d1 §1.3): BIOBUZZ `scoring`의 공식 값, 시즌 데이터의 다른 곳(6b 트레이 부품·FLOWER 부품·시작 배치)과
// 맞는지, `checkFieldSpec`이 틀린 득점표를 잡는지. 'none' 시즌은 득점표가 없다

const BIOBUZZ = resolveSeason('biobuzz')
const SCORING = BIOBUZZ.scoring as FieldScoring

const withScoring = (change: Partial<FieldScoring>): FieldSpec => ({
  ...BIOBUZZ,
  scoring: { ...SCORING, ...change }
})
const errorsOf = (spec: FieldSpec): string[] => checkFieldSpec(spec)

describe('BIOBUZZ 득점표 값(CM 10.1·10.4, Table 10-2·10-4)', () => {
  it('구간 시간·마지막 1분·점수·페널티', () => {
    expect(SCORING.periods).toEqual({ auto: 30, transition: 8, teleop: 120 })
    expect(SCORING.finalSeconds).toBe(60)
    expect(SCORING.points).toEqual({
      leave: 3,
      parkAuto: 5,
      parkTeleop: 5,
      tipAuto: 20,
      tipTeleop: 20,
      cell: 2,
      flower: 2,
      bottomNectar: 5,
      garden: 1
    })
    expect(SCORING.fouls).toEqual({ minor: 5, major: 20 })
  })

  it("'none'은 득점표가 없고 데이터 검사를 그대로 통과한다", () => {
    const none = resolveSeason('none')
    expect(none.scoring).toBeNull()
    expect(checkFieldSpec(none)).toEqual([])
    expect(checkFieldSpec(BIOBUZZ)).toEqual([])
  })

  it('깊게 얼려 있다(시험이 바꾼 판은 얕은 복사)', () => {
    expect(Object.isFrozen(SCORING)).toBe(true)
    expect(Object.isFrozen(SCORING.points)).toBe(true)
    expect(Object.isFrozen(SCORING.cellCavity)).toBe(true)
    expect(Object.isFrozen(SCORING.flowerVolume)).toBe(true)
  })
})

describe('득점표와 시즌 데이터의 다른 곳이 맞는다', () => {
  it('CELL 공간은 6b CELL 트레이 부품의 안쪽 면과 같은 CAD 값이다', () => {
    const cavity = SCORING.cellCavity
    expect(cavity.xBack).toBe(0.239725)
    expect(cavity.xMouth).toBe(0.544982)
    expect(cavity.yHalf).toBe(0.256007)
    expect(cavity.zFloor).toBe(-0.037287)
    expect(cavity.zApex).toBe(0.327137)
    expect(cavity.roofSlope).toBe(0.6389)
    // 위로 향한 CELL이 시작 각 −30°(빨강, +X CELL이 위)인 것이 6b의 HIVE 부호와 같다
    expect(BIOBUZZ.hives[0].startAngle).toBe(-Math.PI / 6)
    expect(BIOBUZZ.hives[1].startAngle).toBe(Math.PI / 6)
    expect(BIOBUZZ.hives.map((h) => h.key)).toEqual(['hiveRed', 'hiveBlue'])
  })

  it('FLOWER 득점 부피는 가운데 고리 아래와 위 고리 위 사이이고, 반지름은 위 고리 구멍이다', () => {
    const volume = SCORING.flowerVolume
    expect(volume.zLow).toBeCloseTo(0.133452, 6)
    expect(volume.zHigh).toBeCloseTo(0.514452, 6)
    expect(volume.radius).toBeCloseTo(0.0507, 4)
    expect(volume.zLow).toBeLessThan(volume.zHigh)
  })

  it('FLOWER 축: 구조물마다 위 고리 부품 중심 하나(전부 같은 (x, y))이고 시험 도구의 좌표와 같다', () => {
    const axes = BIOBUZZ.structures.flatMap((s, i) => {
      if (s.key !== 'flower' || s.carrier !== 'field') return []
      const rings = (s.parts ?? []).filter((p) => p.key === 'flowerRingTop')
      expect(rings.length).toBeGreaterThanOrEqual(1)
      const centre = rings[0].shape.center
      for (const r of rings) {
        expect(r.shape.center.x).toBe(centre.x)
        expect(r.shape.center.y).toBe(centre.y)
      }
      return [{ i, x: centre.x, y: centre.y }]
    })
    expect(axes.map((a) => a.i)).toEqual([9, 10, 11, 12])
    const expected = [
      [-1.728254, -0.59418],
      [1.728254, 0.59418],
      [0.59418, -1.728254],
      [-0.59418, 1.728254]
    ]
    axes.forEach((a, k) => {
      expect(a.x).toBeCloseTo(expected[k][0], 6)
      expect(a.y).toBeCloseTo(expected[k][1], 6)
    })
  })

  it('GARDEN 구역은 벽에 붙은 띠이고, 시작 배치 POLLEN은 알라이언스마다 넷씩 자기 구역 안에 놓인다', () => {
    const spawns = elementSpawns(
      BIOBUZZ,
      { groups: ['garden'], preloads: [] },
      { x: 0, y: 0, yaw: 0 },
      restBodyFrames([]),
      [false, false]
    )
    expect(spawns).toHaveLength(8)
    const gardens = BIOBUZZ.zones.filter((z) => z.key === 'garden')
    expect(gardens.map((z) => z.alliance)).toEqual(['red', 'blue'])
    const inside = (g: (typeof gardens)[number]): number =>
      spawns.filter((s) => {
        const [x0, y0, x1, y1] = g.rect
        const r = 0.03555
        return (
          s.position.x >= x0 - r &&
          s.position.x <= x1 + r &&
          s.position.y >= y0 &&
          s.position.y <= y1
        )
      }).length
    expect(inside(gardens[0])).toBe(4)
    expect(inside(gardens[1])).toBe(4)
    // 둘 다 둘레 벽 안쪽 면에 닿는 띠(폭 약 2 in)다
    const half = BIOBUZZ.perimeter.innerHalf
    expect(gardens[0].rect[2]).toBeCloseTo(half, 5)
    expect(gardens[1].rect[0]).toBeCloseTo(-half, 5)
  })

  it('LOADING ZONE 구역은 알라이언스마다 하나이고 자기 벽 쪽에 있다(PARK 판정 대상)', () => {
    const zones = BIOBUZZ.zones.filter((z) => z.key === 'loadingZone')
    expect(zones.map((z) => z.alliance)).toEqual(['red', 'blue'])
    expect(zones[0].rect[1]).toBeCloseTo(-BIOBUZZ.perimeter.innerHalf, 5)
    expect(zones[1].rect[3]).toBeCloseTo(BIOBUZZ.perimeter.innerHalf, 5)
  })
})

describe('checkFieldSpec: 틀린 득점표를 잡는다', () => {
  it('득점표와 경기 요소는 같이 있거나 같이 없다', () => {
    expect(errorsOf({ ...BIOBUZZ, scoring: null })).toContain(
      'scoring: missing without matching elements'
    )
    const none = resolveSeason('none')
    expect(errorsOf({ ...none, scoring: SCORING })).toContain(
      'scoring: present without matching elements'
    )
  })

  const cases: [string, Partial<FieldScoring>, string][] = [
    [
      '구간이 양수가 아님',
      { periods: { auto: 0, transition: 8, teleop: 120 } },
      'scoring.periods: not positive'
    ],
    ['마지막 1분이 TELEOP보다 김', { finalSeconds: 120 }, 'scoring.finalSeconds'],
    ['마지막 1분이 0', { finalSeconds: 0 }, 'scoring.finalSeconds'],
    ['음수 점수', { points: { ...SCORING.points, cell: -1 } }, 'scoring.points: cell'],
    ['유한하지 않은 점수', { points: { ...SCORING.points, garden: NaN } }, 'scoring'],
    ['음수 페널티', { fouls: { minor: 5, major: -20 } }, 'scoring.points: major'],
    [
      'FLOWER 부피 높이 순서',
      { flowerVolume: { zLow: 0.5, zHigh: 0.1, radius: 0.05 } },
      'scoring.flowerVolume: z not ordered'
    ],
    [
      'FLOWER 부피 반지름',
      { flowerVolume: { zLow: 0.1, zHigh: 0.5, radius: 0 } },
      'scoring.flowerVolume: radius'
    ],
    [
      'CELL 공간 순서(뒷벽이 입구보다 멈)',
      { cellCavity: { ...SCORING.cellCavity, xBack: 0.6 } },
      'scoring.cellCavity: not ordered'
    ],
    [
      'CELL 공간 지붕이 바닥 아래',
      { cellCavity: { ...SCORING.cellCavity, zApex: -0.1 } },
      'scoring.cellCavity: not ordered'
    ],
    ['LEAVE 허용 오차가 음수', { leaveClearance: -0.001 }, 'scoring.leaveClearance']
  ]
  for (const [name, change, expected] of cases)
    it(name, () => {
      const errors = errorsOf(withScoring(change))
      expect(errors.some((e) => e.includes(expected))).toBe(true)
    })

  it('LOADING ZONE·GARDEN은 얼라이언스마다 정확히 하나여야 한다(빠지거나 겹치면 PARK·GARDEN 점수가 틀린다)', () => {
    const dropped = (key: string, alliance: string): FieldSpec => ({
      ...BIOBUZZ,
      zones: BIOBUZZ.zones.filter((z) => !(z.key === key && z.alliance === alliance))
    })
    const doubled = (key: string, alliance: string): FieldSpec => ({
      ...BIOBUZZ,
      zones: [
        ...BIOBUZZ.zones,
        BIOBUZZ.zones.find((z) => z.key === key && z.alliance === alliance)!
      ]
    })
    for (const key of ['loadingZone', 'garden'])
      for (const alliance of ['red', 'blue']) {
        const expected = `scoring: needs exactly one ${key} zone for ${alliance}`
        expect(errorsOf(dropped(key, alliance))).toContain(expected)
        expect(errorsOf(doubled(key, alliance))).toContain(expected)
      }
  })

  it('FLOWER 구조물에 위 고리 부품이 없거나 중심이 어긋나면 오류다', () => {
    const flowerAt = BIOBUZZ.structures.findIndex((s) => s.key === 'flower')
    const withParts = (
      parts: NonNullable<FieldSpec['structures'][number]['parts']>
    ): FieldSpec => ({
      ...BIOBUZZ,
      structures: BIOBUZZ.structures.map((s, i) => (i === flowerAt ? { ...s, parts } : s))
    })
    const parts = BIOBUZZ.structures[flowerAt].parts!
    const without = parts.filter((p) => p.key !== 'flowerRingTop')
    expect(errorsOf(withParts(without)).some((e) => e.includes('flowerRingTop axis'))).toBe(true)
    const moved = parts.map((p, i) =>
      p.key === 'flowerRingTop' && i === parts.findIndex((q) => q.key === 'flowerRingTop')
        ? { ...p, shape: { ...p.shape, center: { ...p.shape.center, x: p.shape.center.x + 0.01 } } }
        : p
    )
    const rings = parts.filter((p) => p.key === 'flowerRingTop')
    // 위 고리 부품이 여럿이어야(데이터는 17개) 하나만 옮겨 중심이 어긋난다
    expect(rings.length).toBeGreaterThan(1)
    expect(
      errorsOf(withParts(moved as typeof parts)).some((e) => e.includes('flowerRingTop axis'))
    ).toBe(true)
  })
})
