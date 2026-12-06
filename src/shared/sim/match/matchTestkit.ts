import { ELEMENT_FLAG_ASLEEP, ELEMENT_FLAG_OUT } from '../elements/gameState'
import { HALF, robotSpec } from '../driveTestkit'
import type { BallRays } from '../ballRays'
import type { Alliance } from '../seasons/fieldSpec'
import { resolveSeason } from '../seasons/seasons'
import type { SimElementKind, WorldSpec } from '../worldSpec'
import { MatchObserver } from './matchObserver'
import type { MatchFlavor, MatchHiveView, MatchView } from './types'

// 6d-1 경기 관측기 시험의 도구(시험 전용, 제품 코드는 쓰지 않는다): 가짜 MatchView(공 층·HIVE·자세)와 관측기 만들기

export const BIOBUZZ = resolveSeason('biobuzz')
export const SCORING = BIOBUZZ.scoring!
export const TICK = 5_000_000
export const SECOND = 1_000_000_000
export const POLLEN_R = 0.03555
export const NECTAR_R = 0.0457
export { HALF }

// FLOWER 구조물 순번(BIOBUZZ): 9 −X 벽, 10 +X 벽, 11 빨강 벽, 12 파랑 벽. 축은 위 고리 부품 중심
export const FLOWER_AXES = {
  9: { x: -1.728254, y: -0.59418 },
  10: { x: 1.728254, y: 0.59418 },
  11: { x: 0.59418, y: -1.728254 },
  12: { x: -0.59418, y: 1.728254 }
} as const

export type TestBall = {
  kind: SimElementKind
  x: number
  y: number
  z: number
  // 기본: 종류의 반지름
  r?: number
  asleep?: boolean
  out?: boolean
}

export const nectarRed = (
  x: number,
  y: number,
  z: number,
  extra: Partial<TestBall> = {}
): TestBall => ({
  kind: 'nectarRed',
  x,
  y,
  z,
  ...extra
})
export const nectarBlue = (
  x: number,
  y: number,
  z: number,
  extra: Partial<TestBall> = {}
): TestBall => ({
  kind: 'nectarBlue',
  x,
  y,
  z,
  ...extra
})
export const pollen = (
  x: number,
  y: number,
  z: number,
  extra: Partial<TestBall> = {}
): TestBall => ({
  kind: 'pollen',
  x,
  y,
  z,
  ...extra
})

const radiusOf = (kind: SimElementKind): number => (kind === 'pollen' ? POLLEN_R : NECTAR_R)

// 공 목록 → 6c 공 층(같은 꼴: 필드 좌표 centers, radii, kinds, flags 비트 1 잠듦·비트 2 필드 밖)
export function ballLayer(list: readonly TestBall[]): BallRays | null {
  if (list.length === 0) return null
  const centers = new Float64Array(3 * list.length)
  const radii = new Float64Array(list.length)
  const flags = new Uint8Array(list.length)
  list.forEach((b, i) => {
    centers.set([b.x, b.y, b.z], 3 * i)
    radii[i] = b.r ?? radiusOf(b.kind)
    flags[i] = (b.asleep ? ELEMENT_FLAG_ASLEEP : 0) | (b.out ? ELEMENT_FLAG_OUT : 0)
  })
  return { count: list.length, centers, radii, kinds: list.map((b) => b.kind), flags }
}

export type ViewInput = {
  pose?: { x: number; y: number; yaw?: number } | null
  balls?: readonly TestBall[]
  // [빨강 각, 파랑 각]과 넘어간 횟수. 기본: 시작 각, 0
  hives?: readonly { key: 'hiveRed' | 'hiveBlue'; angle: number; tips?: number }[]
  robotTouching?: number
}

const START_HIVES: readonly MatchHiveView[] = [
  { key: 'hiveRed', angle: BIOBUZZ.hives[0].startAngle, tips: 0, asleep: true },
  { key: 'hiveBlue', angle: BIOBUZZ.hives[1].startAngle, tips: 0, asleep: true }
]

// 가짜 MatchView(매번 새 객체: 관측기는 틱을 넘어 쥐지 않는다)
export function makeView(input: ViewInput = {}): MatchView {
  const pose = input.pose === undefined ? { x: 0, y: 0, yaw: 0 } : input.pose
  return {
    pose: pose ? { x: pose.x, y: pose.y, yaw: pose.yaw ?? 0, blocked: false } : null,
    balls: ballLayer(input.balls ?? []),
    hives: input.hives
      ? input.hives.map((h) => ({ key: h.key, angle: h.angle, tips: h.tips ?? 0, asleep: true }))
      : START_HIVES.map((h) => ({ ...h })),
    robotTouching: input.robotTouching ?? 0
  }
}

// 빨강 로봇 기본(HALF 상자, 어느 벽에도 안 닿는 가운데)
export function makeObserver(
  flavor: MatchFlavor,
  alliance: Alliance = 'red',
  spec: WorldSpec = robotSpec(),
  field = BIOBUZZ,
  stopAtEnd = false
): MatchObserver {
  return new MatchObserver(field, spec, { alliance, flavor, stopAtEnd })
}

// 빨강 벽(−Y)에 닿은 로봇의 자세(외곽 한 변이 벽 안쪽 면에 닿음)
export const WALL_POSE = { x: 0, y: -BIOBUZZ.perimeter.innerHalf + HALF, yaw: 0 }
// 빨강 LOADING ZONE 안에 놓인 로봇(외곽이 구역에 들어감)
export const PARK_POSE = { x: -0.9, y: -1.3, yaw: 0 }
// 어디에도 닿지 않는 자리
export const FREE_POSE = { x: 0, y: 0, yaw: 0 }
