import { describe, expect, it } from 'vitest'
import { withBalls, type BallRays } from './ballRays'
import {
  COLOR_BACKGROUND_READING,
  COLOR_FOOTPRINT,
  COLOR_FOOTPRINT_SPREAD,
  COLOR_MIN_DISTANCE,
  PROXIMITY_NONE,
  readColorSensor,
  type ColorReading
} from './colorSensor'
import { resolveElementType } from './elements/elementData'
import { FieldRaycaster } from './fieldRaycast'
import type { FieldMaterial, FieldSpec } from './seasons/fieldSpec'
import { resolveSeason } from './seasons/seasons'
import { aimedPose, ballLayer, DEG, emptyBallField, emptyField, sensedBox } from './testkit'
import type { SimElementKind } from './worldSpec'

// REV Color Sensor V3 모델(4c, spec-4c §1.5 시험 A12–A14·A7·A23). 기대 정수는 부록 A(s4c2/ctab.py, Python)와 같다.

const NONE = resolveSeason('none')
const BIOBUZZ = resolveSeason('biobuzz')
const TILE = BIOBUZZ.floor.material
const RED = BIOBUZZ.tape[0].material
const BLUE = BIOBUZZ.tape[7].material

// 넓은 바닥 재질(빈 필드에 바닥을 덮는 테이프 하나)
function floorOf(mat: FieldMaterial): FieldSpec {
  return emptyField(
    mat === TILE
      ? {}
      : { tape: [{ key: 'garden', alliance: 'red', rect: [-9, -9, 9, 9], material: mat }] }
  )
}

const down = (field: FieldSpec, x: number, y: number, d: number, yaw = 0): ColorReading =>
  readColorSensor(new FieldRaycaster(field), aimedPose({ x, y, z: d }, yaw, -90 * DEG))

const values = (r: ColorReading): number[] => [r.red, r.green, r.blue, r.proximity]

const HEIGHTS = [0.005, 0.01, 0.015, 0.025, 0.05]
const TABLE: [FieldMaterial, number[][]][] = [
  [
    TILE,
    [
      [843, 902, 582, 836],
      [486, 520, 336, 472],
      [309, 331, 213, 288],
      [190, 203, 131, 160],
      [119, 128, 82, 80]
    ]
  ],
  [
    RED,
    [
      [1896, 766, 378, 2047],
      [1094, 442, 218, 1362],
      [696, 281, 139, 810],
      [428, 173, 85, 426],
      [269, 109, 54, 187]
    ]
  ],
  [
    BLUE,
    [
      [421, 1262, 1280, 2047],
      [243, 728, 738, 1139],
      [155, 463, 470, 679],
      [95, 285, 289, 360],
      [60, 179, 181, 161]
    ]
  ]
]

describe('컬러 센서 모델', () => {
  it('발자국 7방향: 축 + atan(0.6) 기운 6광선', () => {
    expect(COLOR_FOOTPRINT).toHaveLength(7)
    expect(COLOR_FOOTPRINT[0]).toEqual({ x: 1, y: 0, z: 0 })
    for (const d of COLOR_FOOTPRINT.slice(1)) {
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 15)
      expect(Math.hypot(d.y, d.z) / d.x).toBeCloseTo(COLOR_FOOTPRINT_SPREAD, 14)
    }
  })

  it('A12 정면 균일 면: 부록 A 표와 정수로 같다', () => {
    for (const [mat, rows] of TABLE) {
      const field = floorOf(mat)
      HEIGHTS.forEach((d, i) => {
        const r = down(field, 0, 0, d)
        expect(values(r)).toEqual(rows[i])
        expect(r.distance).toBeCloseTo(d, 12)
        expect(r.footprint.every((t) => t !== null)).toBe(true)
        // 바깥 6점은 반경 0.6·d(정면 평면)
        for (const t of r.footprint.slice(1))
          expect(t as number).toBeCloseTo(d * Math.hypot(1, 0.6), 12)
      })
    }
  })

  it('A12 BIOBUZZ 빨강 GARDEN 2 in 테이프 중심', () => {
    expect(values(down(BIOBUZZ, 1.76746, -1.5, 0.015))).toEqual(TABLE[1][1][2])
    expect(values(down(BIOBUZZ, 1.76746, -1.5, 0.025))).toEqual(TABLE[1][1][3])
    expect(down(BIOBUZZ, 1.76746, -1.5, 0.015).surface).toEqual({ kind: 'tape', index: 3 })
  })

  it('A12 축 빗나감은 배경 79·85·55·27, 판 정면은 헤이즈 + 판 너머 배경', () => {
    const up = readColorSensor(
      new FieldRaycaster(NONE),
      aimedPose({ x: 0, y: 0, z: 0.14 }, 0, 90 * DEG)
    )
    expect(values(up)).toEqual([79, 85, 55, PROXIMITY_NONE])
    expect(up).toEqual(COLOR_BACKGROUND_READING)
    expect(up.distance).toBeNull()
    expect(up.surface).toBeNull()
    const ih = NONE.perimeter.innerHalf + NONE.perimeter.panelInset
    const panel = readColorSensor(
      new FieldRaycaster(NONE),
      aimedPose({ x: ih - 0.05, y: 0, z: 0.14 })
    )
    expect(values(panel)).toEqual([68, 73, 47, 30])
    expect(panel.surface).toEqual({ kind: 'panel', wall: 'plusX' })
  })

  it('A13 테이프 가장자리: 단조 비감소 309 → 696, 요 0° 네 수준·45° 여덟 수준', () => {
    const edge = -1.53886
    const levels = (yaw: number): number[] => {
      const seq: number[] = []
      for (let k = -30; k <= 25; k++)
        seq.push(down(BIOBUZZ, -0.9, edge + 1e-6 + k * 0.0005, 0.015, yaw).red)
      for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeGreaterThanOrEqual(seq[i - 1])
      expect(seq[0]).toBe(309)
      expect(seq[seq.length - 1]).toBe(696)
      return [...new Set(seq)]
    }
    expect(levels(0)).toEqual([309, 420, 585, 696])
    expect(levels(45 * DEG)).toEqual([309, 364, 420, 475, 530, 585, 640, 696])
    // 가장자리 1e-6 m 안
    expect(down(BIOBUZZ, -0.9, edge + 1e-6, 0.015).red).toBe(585)
    expect(down(BIOBUZZ, -0.9, edge + 1e-6, 0.015, 45 * DEG).red).toBe(530)
  })

  it('A14 근거리는 0.25 in에서 자른다', () => {
    const field = floorOf(TILE)
    expect(values(down(field, 0, 0, 0.002))).toEqual(values(down(field, 0, 0, COLOR_MIN_DISTANCE)))
    expect(down(field, 0, 0, 0.002).distance).toBeCloseTo(0.002, 12)
  })

  it('A7 정면 타일 d 0.0064–0.10: raw·PS 단조 비증가', () => {
    const field = floorOf(TILE)
    let previous = values(down(field, 0, 0, 0.0064))
    for (let d = 0.0065; d <= 0.1; d += 0.0001) {
      const now = values(down(field, 0, 0, d))
      now.forEach((v, i) => expect(v).toBeLessThanOrEqual(previous[i]))
      previous = now
    }
  })

  it('A23 바닥 높이 하우징: o_z 0·−1e-6은 0.25 in 값, −3 mm는 축 빗나감', () => {
    const near = values(down(BIOBUZZ, 0.3, 0.3, COLOR_MIN_DISTANCE))
    expect(near).toEqual(TABLE[0][1][0])
    expect(values(down(BIOBUZZ, 0.3, 0.3, 0))).toEqual(near)
    expect(values(down(BIOBUZZ, 0.3, 0.3, -1e-6))).toEqual(near)
    expect(down(BIOBUZZ, 0.3, 0.3, -0.003)).toEqual(COLOR_BACKGROUND_READING)
  })

  it('모든 값이 범위 안 정수', () => {
    for (let d = 0.001; d < 0.3; d += 0.01) {
      const r = down(BIOBUZZ, -0.9, -1.52, d)
      for (const v of values(r)) expect(Number.isInteger(v)).toBe(true)
      expect(r.proximity).toBeLessThanOrEqual(2047)
      for (const v of [r.red, r.green, r.blue]) expect(v).toBeLessThanOrEqual(65535)
    }
  })
})

// 6c: 공 층을 얹은 컬러 센서 값(조사 map6c-out/map_rays.json 사실 7). 센서는 원점에서 위(+z)를 보고 공은 그 위에 있다.
describe('컬러 센서가 보는 공(6c)', () => {
  const POLLEN = resolveElementType(BIOBUZZ, 'pollen') as NonNullable<
    ReturnType<typeof resolveElementType>
  >
  const R = POLLEN.radius
  const F = emptyBallField()
  const caster = (field = F): FieldRaycaster => new FieldRaycaster(field)
  const one = (cx: number, cy = 0, cz = 0.6): BallRays => ballLayer([{ x: cx, y: cy, z: cz }])
  const sensor = aimedPose({ x: 0, y: 0, z: 0 }, 0, 90 * DEG)

  it('정면 평면 POLLEN과 3 cm까지 같고(1·2·3 cm의 조사 값) 4 cm에서 절벽', () => {
    const pollenMaterial = POLLEN.material
    const expected: Record<number, number[]> = {
      0.01: [1580, 1430, 134, 1584],
      0.02: [754, 682, 64, 652],
      0.03: [534, 484, 45, 394]
    }
    for (const d of [0.01, 0.02, 0.03]) {
      const ball = readColorSensor(withBalls(caster(), F, one(0, 0, R + d)), sensor)
      // 같은 재질의 넓은 판(면이 센서에서 d 위)
      const plateField = emptyBallField({
        structures: [sensedBox({ x: 0, y: 0, z: d + 0.5 }, { x: 4, y: 4, z: 1 }, 0, pollenMaterial)]
      })
      const plate = readColorSensor(new FieldRaycaster(plateField), sensor)
      expect(values(ball)).toEqual(values(plate))
      expect(values(ball)).toEqual(expected[d])
      expect(ball.surface).toMatchObject({ kind: 'ball' })
      expect(ball.distance).toBeCloseTo(d, 12)
    }
    // 4 cm: 바깥 여섯 광선이 공을 빗나가 배경(0.2)만 더해져 판보다 훨씬 어둡다(알려진 절벽: 간격 > 0.94·r = 3.35 cm)
    const d = 0.04
    const ball = readColorSensor(withBalls(caster(), F, one(0, 0, R + d)), sensor)
    const plateField = emptyBallField({
      structures: [sensedBox({ x: 0, y: 0, z: d + 0.5 }, { x: 4, y: 4, z: 1 }, 0, pollenMaterial)]
    })
    const plate = readColorSensor(new FieldRaycaster(plateField), sensor)
    expect(ball.footprint.filter((t) => t !== null)).toHaveLength(1)
    expect(plate.footprint.filter((t) => t !== null)).toHaveLength(7)
    expect(values(ball)).toEqual([117, 115, 43, 63])
    expect(ball.proximity).toBeLessThan(plate.proximity / 3)
    expect(ball.red).toBeLessThan(plate.red / 2)
  })

  it('축이 빗나가면 공 가장자리가 발자국에 닿아도 배경값(4c 규칙 유지)', () => {
    // 공 가장자리가 센서 위 2 cm: 축은 3.65 cm 옆으로 빗나가고 기울어진 발자국 광선은 공을 스칠 수 있다
    const reading = readColorSensor(withBalls(caster(), F, one(R + 0.001, 0, 0.02 + R)), sensor)
    expect(values(reading)).toEqual([79, 85, 55, 27])
    expect(reading.surface).toBeNull()
    expect(reading).toStrictEqual(readColorSensor(caster(), sensor))
  })

  it('색조 순서: POLLEN 노랑, 빨강 NECTAR 빨강, 파랑 NECTAR 파랑(1·2 cm), 타일은 채도 0', () => {
    // 드라이버 보정(red × 1.07, blue × 1.55)을 적용한 HSV 색조(°)
    const hue = (c: ColorReading): number => {
      const r = Math.min(65535, c.red * 1.07)
      const g = c.green
      const b = Math.min(65535, c.blue * 1.55)
      const top = Math.max(r, g, b)
      const bottom = Math.min(r, g, b)
      if (top === bottom) return 0
      const delta = top - bottom
      let h: number
      if (top === r) h = ((g - b) / delta) % 6
      else if (top === g) h = (b - r) / delta + 2
      else h = (r - g) / delta + 4
      return (h * 60 + 360) % 360
    }
    const read = (kind: SimElementKind, d: number): ColorReading => {
      const type = resolveElementType(BIOBUZZ, kind) as typeof POLLEN
      return readColorSensor(
        withBalls(caster(), F, ballLayer([{ x: 0, y: 0, z: type.radius + d, kind }])),
        sensor
      )
    }
    for (const d of [0.01, 0.02]) {
      const pollen = hue(read('pollen', d))
      expect(pollen).toBeGreaterThan(30)
      expect(pollen).toBeLessThan(70)
      const red = hue(read('nectarRed', d))
      expect(red < 20 || red > 340).toBe(true)
      const blue = hue(read('nectarBlue', d))
      expect(blue).toBeGreaterThan(200)
      expect(blue).toBeLessThan(250)
      // 근접(PS)은 물체 없음(27)보다 크다
      for (const kind of ['pollen', 'nectarRed', 'nectarBlue'] as const)
        expect(read(kind, d).proximity).toBeGreaterThan(27)
    }
    // 타일(회색)은 채도가 낮아 세 채널이 드라이버 보정 뒤 거의 같다
    const tile = down(BIOBUZZ, 0.3, 0.3, 0.02)
    const spread = (c: ColorReading): number => {
      const r = c.red * 1.07
      const b = c.blue * 1.55
      return (Math.max(r, c.green, b) - Math.min(r, c.green, b)) / Math.max(r, c.green, b)
    }
    expect(spread(tile)).toBeLessThan(0.15)
    expect(spread(read('pollen', 0.02))).toBeGreaterThan(0.5)
  })

  it('원점이 공 안(눌림)이면 닿음: 근접이 포화하고 공이 맞은 면이다', () => {
    // 센서가 공 표면 2 mm 안: 닿음(t = MIN_RAY_T)이라 d는 0.25 in로 자른다
    const pressed = readColorSensor(withBalls(caster(), F, one(0, 0, R - 0.002)), sensor)
    expect(pressed.proximity).toBe(2047)
    expect(pressed.surface).toMatchObject({ kind: 'ball' })
  })
})
