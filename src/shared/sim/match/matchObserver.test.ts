import { describe, expect, it } from 'vitest'
import { hivePoint } from '../elements/hiveTestkit'
import { resolveSeason } from '../seasons/seasons'
import { robotSpec } from '../driveTestkit'
import {
  CONTROL_MIN_BALLS,
  CONTROL_MIN_NANOS,
  MatchObserver,
  MAX_MATCH_EVENTS,
  MAX_RULE_EVENTS
} from './matchObserver'
import {
  BIOBUZZ,
  FLOWER_AXES,
  FREE_POSE,
  HALF,
  makeObserver,
  makeView,
  NECTAR_R,
  nectarBlue,
  nectarRed,
  PARK_POSE,
  POLLEN_R,
  pollen,
  SCORING,
  SECOND,
  TICK,
  WALL_POSE,
  type TestBall,
  type ViewInput
} from './matchTestkit'
import type { MatchEvent, MatchFlavor, MatchScore } from './types'

// 6d-1 경기 관측기(spec-6d1 §3·§4·§8.4): 시계·구간, LEAVE·PARK, TIP, CELL·GARDEN·FLOWER, G410·G407, 사건 한도, 마지막 평가

const S = SCORING
const sec = (s: number): number => Math.round(s * SECOND)

// 틱 하나: t(초)에 view를 관측한다(START는 startSec, 아직이면 null)
function at(obs: MatchObserver, t: number, startSec: number | null, input: ViewInput = {}): void {
  obs.observe(sec(t), startSec === null ? null : sec(startSec), makeView(input))
}

const kinds = (events: MatchEvent[]): string[] => events.map((e) => e.kind)
const phases = (events: MatchEvent[]): string[] =>
  events.flatMap((e) => (e.kind === 'phase' ? [e.phase] : []))

describe('득점표 데이터(BIOBUZZ)', () => {
  it('구간·점수·페널티는 공식 값이다(CM 10.1·10.4·Table 10-2·10-4)', () => {
    expect(S.periods).toEqual({ auto: 30, transition: 8, teleop: 120 })
    expect(S.finalSeconds).toBe(60)
    expect(S.points).toEqual({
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
    expect(S.fouls).toEqual({ minor: 5, major: 20 })
  })

  it("'none' 시즌은 득점표가 없고 관측기는 아무것도 하지 않는다", () => {
    const none = resolveSeason('none')
    expect(none.scoring ?? null).toBeNull()
    const obs = new MatchObserver(none, robotSpec(), {
      alliance: 'red',
      flavor: 'teleop',
      stopAtEnd: false
    })
    obs.observe(0, 0, makeView({ balls: [pollen(1.75, -1.5, POLLEN_R)] }))
    obs.stop(sec(1), 0, makeView())
    obs.finish(sec(2), 0, makeView())
    expect(obs.clock()).toEqual({
      phase: 'pre',
      seconds: 0,
      periodRemaining: null,
      finalMinute: false
    })
    expect(obs.score().red.total).toBe(0)
    expect(obs.drainEvents()).toEqual([])
  })
})

describe('경기 시계와 구간(§3.1)', () => {
  it('TeleOp: START 전 pre, 0 ≤ s < 120 teleop, 이후 ended. 마지막 1분(s ≥ 60)은 ended에서도 true', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, null)
    expect(obs.clock()).toEqual({
      phase: 'pre',
      seconds: 0,
      periodRemaining: null,
      finalMinute: false
    })
    at(obs, 1, 1)
    expect(obs.clock()).toEqual({
      phase: 'teleop',
      seconds: 0,
      periodRemaining: 120,
      finalMinute: false
    })
    at(obs, 1 + 59.995, 1)
    expect(obs.clock().finalMinute).toBe(false)
    at(obs, 1 + 60, 1)
    expect(obs.clock()).toMatchObject({ phase: 'teleop', seconds: 60, periodRemaining: 60 })
    expect(obs.clock().finalMinute).toBe(true)
    at(obs, 1 + 119.995, 1)
    expect(obs.clock().phase).toBe('teleop')
    at(obs, 1 + 120, 1)
    expect(obs.clock()).toEqual({
      phase: 'ended',
      seconds: 120,
      periodRemaining: null,
      finalMinute: true
    })
    const events = obs.drainEvents()
    expect(phases(events)).toEqual(['teleop', 'ended'])
    expect(events[0]).toEqual({ kind: 'phase', tNanos: sec(1), phase: 'teleop' })
    expect(obs.drainEvents()).toEqual([])
  })

  it('Autonomous: pre → auto(30 s) → transition(8 s) → ended. 마지막 1분 표시는 늘 false', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0)
    expect(obs.clock()).toEqual({
      phase: 'auto',
      seconds: 0,
      periodRemaining: 30,
      finalMinute: false
    })
    at(obs, 29.995, 0)
    expect(obs.clock().phase).toBe('auto')
    at(obs, 30, 0)
    expect(obs.clock()).toEqual({
      phase: 'transition',
      seconds: 30,
      periodRemaining: 8,
      finalMinute: false
    })
    at(obs, 34, 0)
    expect(obs.clock().periodRemaining).toBe(4)
    at(obs, 38, 0)
    expect(obs.clock()).toEqual({
      phase: 'ended',
      seconds: 38,
      periodRemaining: null,
      finalMinute: false
    })
    at(obs, 100, 0)
    expect(obs.clock().finalMinute).toBe(false)
    expect(phases(obs.drainEvents())).toEqual(['auto', 'transition', 'ended'])
  })

  it('구간 끝 전에 stop하면 바로 ended가 되고 시간이 더 흘러도 ended다', () => {
    for (const flavor of ['autonomous', 'teleop'] as MatchFlavor[]) {
      const obs = makeObserver(flavor)
      at(obs, 0, 0)
      at(obs, 5, 0)
      obs.stop(sec(12), sec(0), makeView())
      expect(obs.clock()).toMatchObject({ phase: 'ended', seconds: 12, periodRemaining: null })
      at(obs, 13, 0)
      expect(obs.clock().phase).toBe('ended')
      expect(phases(obs.drainEvents())).toEqual([flavor === 'teleop' ? 'teleop' : 'auto', 'ended'])
      // 두 번째 stop은 무시된다
      obs.stop(sec(14), sec(0), makeView())
      expect(obs.drainEvents()).toEqual([])
    }
  })

  it('STOP 뒤 정지 대기 동안 시계 표시는 STOP 시각에 멈춘다(사건·final은 실제 시각)', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0)
    at(obs, 50, 0)
    obs.stop(sec(50), sec(0), makeView())
    expect(obs.clock()).toEqual({
      phase: 'ended',
      seconds: 50,
      periodRemaining: null,
      finalMinute: false
    })
    // 정지 대기에서 시간이 61 s까지 흘러도 표시는 그대로고 "마지막 1분"이 새로 켜지지 않는다
    for (const t of [52, 58, 61]) at(obs, t, 0)
    expect(obs.clock()).toEqual({
      phase: 'ended',
      seconds: 50,
      periodRemaining: null,
      finalMinute: false
    })
    obs.drainEvents()
    obs.finish(sec(61), sec(0), makeView())
    const final = obs.drainEvents().find((e) => e.kind === 'final')
    expect(final).toMatchObject({ kind: 'final', seconds: 61 })
    // 마지막 1분 안에서 멈췄으면 finalMinute는 켜진 채 멈춘다
    const late = makeObserver('teleop')
    at(late, 0, 0)
    at(late, 70, 0)
    late.stop(sec(70), sec(0), makeView())
    at(late, 75, 0)
    expect(late.clock()).toMatchObject({ seconds: 70, finalMinute: true })
  })

  it('START 전에 stop하면 점수 없이 ended만 된다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, null, { pose: PARK_POSE })
    obs.stop(sec(1), null, makeView({ pose: PARK_POSE }))
    expect(obs.clock()).toEqual({
      phase: 'ended',
      seconds: 0,
      periodRemaining: null,
      finalMinute: false
    })
    expect(obs.score().red.total).toBe(0)
  })

  it('START 전 틱은 점수도 사건도 만들지 않는다(GARDEN 공이 놓여 있어도 0)', () => {
    const obs = makeObserver('teleop')
    const garden = [pollen(1.7573, -1.5, POLLEN_R)]
    at(obs, 0, null, { balls: garden, pose: PARK_POSE })
    at(obs, 1, null, { balls: garden, pose: PARK_POSE })
    expect(obs.score()).toEqual(makeObserver('teleop').score())
    expect(obs.drainEvents()).toEqual([])
    at(obs, 2, 2, { balls: garden, pose: PARK_POSE })
    expect(obs.score().red.gardenCount).toBe(1)
  })
})

describe('LEAVE(§3.3, autonomous만)', () => {
  const wall = (t: number, input: ViewInput): [number, ViewInput] => [t, input]
  void wall

  it('START에 벽에 닿았고 30 s에 닿지 않으면 3점(그 전에는 지금 값 미리보기)', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: WALL_POSE })
    expect(obs.score().red.leave).toBe(0)
    at(obs, 2, 0, { pose: FREE_POSE })
    expect(obs.score().red.leave).toBe(3)
    expect(obs.score().red.total).toBe(3)
    at(obs, 30, 0, { pose: FREE_POSE })
    expect(obs.score().red.leave).toBe(3)
    // 확정된 뒤에는 벽에 돌아와도 그대로다
    at(obs, 31, 0, { pose: WALL_POSE })
    expect(obs.score().red.leave).toBe(3)
  })

  it('30 s에 다시 벽에 닿아 있으면 0점(그 전의 미리보기는 사라진다)', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: WALL_POSE })
    at(obs, 10, 0, { pose: FREE_POSE })
    expect(obs.score().red.leave).toBe(3)
    at(obs, 29, 0, { pose: WALL_POSE })
    expect(obs.score().red.leave).toBe(0)
    at(obs, 30, 0, { pose: WALL_POSE })
    at(obs, 31, 0, { pose: FREE_POSE })
    expect(obs.score().red.leave).toBe(0)
  })

  it('START에 벽에 닿지 않았으면 떠난 것이 아니다(늘 0점)', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: FREE_POSE })
    at(obs, 15, 0, { pose: FREE_POSE })
    at(obs, 30, 0, { pose: FREE_POSE })
    expect(obs.score().red.leave).toBe(0)
  })

  it('30 s 전에 stop하면 그때 상태로 확정한다', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: WALL_POSE })
    at(obs, 9, 0, { pose: FREE_POSE })
    obs.stop(sec(10), sec(0), makeView({ pose: FREE_POSE }))
    at(obs, 20, 0, { pose: WALL_POSE })
    expect(obs.score().red.leave).toBe(3)
  })

  it('접촉 허용 오차(1 mm): 벽 안쪽 면에서 1 mm 안이면 닿은 것이다', () => {
    const touching = { ...WALL_POSE, y: WALL_POSE.y + 0.0009 }
    const away = { ...WALL_POSE, y: WALL_POSE.y + 0.0011 }
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: touching })
    at(obs, 1, 0, { pose: away })
    expect(obs.score().red.leave).toBe(3)
    const never = makeObserver('autonomous')
    at(never, 0, 0, { pose: away })
    at(never, 1, 0, { pose: FREE_POSE })
    expect(never.score().red.leave).toBe(0)
  })

  it('TeleOp OpMode에서는 LEAVE가 늘 0이다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { pose: WALL_POSE })
    at(obs, 2, 0, { pose: FREE_POSE })
    expect(obs.score().red.leave).toBe(0)
  })

  it('둘레 벽은 네 쪽 모두 본다(회전한 외곽의 꼭짓점도)', () => {
    // 45° 돌린 로봇: 꼭짓점이 −Y 벽에 닿는다
    const half = BIOBUZZ.perimeter.innerHalf
    const diamond = { x: 0, y: -half + HALF * Math.SQRT2, yaw: Math.PI / 4 }
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: diamond })
    at(obs, 1, 0, { pose: FREE_POSE })
    expect(obs.score().red.leave).toBe(3)
    // +X 벽
    const east = makeObserver('autonomous')
    at(east, 0, 0, { pose: { x: half - HALF, y: 0, yaw: 0 } })
    at(east, 1, 0, { pose: FREE_POSE })
    expect(east.score().red.leave).toBe(3)
  })
})

describe('PARK(§3.3)', () => {
  it('외곽이 자기 알라이언스 LOADING ZONE과 일부라도 겹치면 5점: 겹침 / 닿기만 / 떨어짐', () => {
    const zone = BIOBUZZ.zones.find((z) => z.key === 'loadingZone' && z.alliance === 'red')!
    const edge = zone.rect[3] + HALF // 외곽 아래 변이 구역 위 변에 닿는 중심 y
    const live = (y: number, flavor: MatchFlavor = 'teleop'): number => {
      const obs = makeObserver(flavor)
      at(obs, 0, 0, { pose: { x: -0.9, y, yaw: 0 } })
      return obs.score().red.park
    }
    expect(live(edge - 0.015)).toBe(5)
    expect(live(edge - 1e-6)).toBe(5)
    expect(live(edge)).toBe(0)
    expect(live(edge + 0.1)).toBe(0)
    expect(live(edge - 0.015, 'autonomous')).toBe(5)
  })

  it('회전한 외곽: 경계 상자는 겹치지만 모양은 겹치지 않는 자리는 0, 꼭짓점이 들어가면 5', () => {
    const zone = BIOBUZZ.zones.find((z) => z.key === 'loadingZone' && z.alliance === 'red')!
    const diag = HALF * Math.SQRT2
    const park = (x: number, y: number): number => {
      const obs = makeObserver('teleop')
      at(obs, 0, 0, { pose: { x, y, yaw: Math.PI / 4 } })
      return obs.score().red.park
    }
    // 아래 꼭짓점이 구역 위 변에서 0.0098 m 안으로: 구역 x 범위 안
    expect(park(-0.9, zone.rect[3] + diag - 0.0098)).toBe(5)
    // 꼭짓점이 구역 x 범위 밖(오른쪽 −0.55)이고 대각 변이 구역 모서리 위로 지나간다
    expect(park(-0.55, zone.rect[3] + diag - 0.0098)).toBe(0)
    // 구역 모서리를 변이 지나면 겹친다
    expect(park(-0.6, zone.rect[3] + diag - 0.0098)).toBe(5)
  })

  it('파랑 로봇은 파랑 LOADING ZONE을 본다(빨강 구역은 아니다)', () => {
    const blue = makeObserver('teleop', 'blue')
    at(blue, 0, 0, { pose: { x: 0.9, y: 1.3, yaw: 0 } })
    expect(blue.score().blue.park).toBe(5)
    expect(blue.score().red.park).toBe(0)
    const wrong = makeObserver('teleop', 'blue')
    at(wrong, 0, 0, { pose: PARK_POSE })
    expect(wrong.score().blue.park).toBe(0)
  })

  it('Autonomous: 30 s에 확정(AUTO PARK), 그 뒤 떠나도 그대로. 점수는 parkAuto 열', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: FREE_POSE })
    at(obs, 20, 0, { pose: PARK_POSE })
    expect(obs.score().red.park).toBe(5)
    at(obs, 29.995, 0, { pose: PARK_POSE })
    at(obs, 30, 0, { pose: PARK_POSE })
    at(obs, 35, 0, { pose: FREE_POSE })
    expect(obs.score().red.park).toBe(5)
    // 30 s에 구역 밖이면 그 전에 있었어도 0
    const away = makeObserver('autonomous')
    at(away, 0, 0, { pose: FREE_POSE })
    at(away, 20, 0, { pose: PARK_POSE })
    at(away, 30, 0, { pose: FREE_POSE })
    at(away, 31, 0, { pose: PARK_POSE })
    expect(away.score().red.park).toBe(0)
  })

  it('TeleOp: 2:00(또는 stop)에 확정한다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { pose: FREE_POSE })
    at(obs, 100, 0, { pose: PARK_POSE })
    expect(obs.score().red.park).toBe(5)
    at(obs, 119, 0, { pose: FREE_POSE })
    expect(obs.score().red.park).toBe(0)
    at(obs, 120, 0, { pose: PARK_POSE })
    at(obs, 121, 0, { pose: FREE_POSE })
    expect(obs.score().red.park).toBe(5)
    // stop 시점에 확정
    const early = makeObserver('teleop')
    at(early, 0, 0, { pose: PARK_POSE })
    early.stop(sec(50), sec(0), makeView({ pose: PARK_POSE }))
    at(early, 60, 0, { pose: FREE_POSE })
    expect(early.score().red.park).toBe(5)
  })

  it('로봇 자세가 없으면(null) LEAVE·PARK는 0이고 던지지 않는다', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: null })
    at(obs, 31, 0, { pose: null })
    expect(obs.score().red.total).toBe(0)
  })
})

describe('HIVE TIP(§3.3)', () => {
  const hives = (red: number, blue: number): ViewInput['hives'] => [
    { key: 'hiveRed', angle: BIOBUZZ.hives[0].tippedAngle, tips: red },
    { key: 'hiveBlue', angle: BIOBUZZ.hives[1].tippedAngle, tips: blue }
  ]

  it('넘어간 횟수가 늘면 그 HIVE 색 알라이언스가 20점: 한 틱에 둘이면 둘, 파랑은 파랑', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { hives: hives(0, 0) })
    at(obs, 1, 0, { hives: hives(1, 0) })
    expect(obs.score().red).toMatchObject({ tipsTeleop: 1, tipsAuto: 0, tipPoints: 20 })
    at(obs, 2, 0, { hives: hives(3, 1) })
    expect(obs.score().red).toMatchObject({ tipsTeleop: 3, tipPoints: 60, total: 60 })
    expect(obs.score().blue).toMatchObject({ tipsTeleop: 1, tipPoints: 20, total: 20 })
    const events = obs.drainEvents().filter((e) => e.kind === 'tip')
    expect(events).toHaveLength(4)
    expect(events[0]).toEqual({
      kind: 'tip',
      tNanos: sec(1),
      seconds: 1,
      hive: 'red',
      phase: 'teleop',
      points: 20
    })
    expect(events.map((e) => (e.kind === 'tip' ? e.hive : ''))).toEqual([
      'red',
      'red',
      'red',
      'blue'
    ])
    // 같은 횟수가 이어지면 더하지 않는다
    at(obs, 3, 0, { hives: hives(3, 1) })
    expect(obs.score().red.tipPoints).toBe(60)
  })

  it('열은 OpMode 종류가 정한다: Autonomous는 tipsAuto, 전환 구간·끝난 뒤 정지 대기도 AUTO', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { hives: hives(0, 0) })
    at(obs, 10, 0, { hives: hives(1, 0) })
    at(obs, 32, 0, { hives: hives(2, 0) })
    at(obs, 40, 0, { hives: hives(3, 0) })
    expect(obs.score().red).toMatchObject({ tipsAuto: 3, tipsTeleop: 0, tipPoints: 60 })
    const labels = obs.drainEvents().flatMap((e) => (e.kind === 'tip' ? [e.phase] : []))
    expect(labels).toEqual(['auto', 'transition', 'ended'])
  })

  it('START 전에 넘어간 것은 세지 않고 기준만 바꾼다. 첫 관측의 횟수가 기준이다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, null, { hives: hives(2, 0) })
    at(obs, 1, null, { hives: hives(3, 0) })
    at(obs, 2, 2, { hives: hives(3, 0) })
    expect(obs.score().red.tipPoints).toBe(0)
    at(obs, 3, 2, { hives: hives(4, 0) })
    expect(obs.score().red.tipPoints).toBe(20)
  })

  it('경기가 끝난 뒤(stop 다음, finish 전)에도 센다. finish 뒤에는 세지 않는다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { hives: hives(0, 0) })
    obs.stop(sec(10), sec(0), makeView({ hives: hives(0, 0) }))
    at(obs, 11, 0, { hives: hives(1, 0) })
    expect(obs.score().red.tipPoints).toBe(20)
    const tip = obs.drainEvents().find((e) => e.kind === 'tip')
    expect(tip).toMatchObject({ phase: 'ended', points: 20 })
    obs.finish(sec(12), sec(0), makeView({ hives: hives(1, 0) }))
    at(obs, 13, 0, { hives: hives(2, 0) })
    expect(obs.score().red.tipPoints).toBe(20)
  })

  it('움직이는 HIVE가 없는 월드(hives 빈 배열)도 던지지 않는다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { hives: [] })
    at(obs, 1, 0, { hives: [] })
    expect(obs.score().red.total).toBe(0)
  })
})

describe('CELL 안 공(§3.3, TeleOp 점수)', () => {
  const cavity = SCORING.cellCavity
  const inCell = (
    k: number,
    theta: number,
    local: { x: number; y: number; z: number },
    kind: TestBall['kind'] = 'nectarRed'
  ): TestBall => {
    const p = hivePoint(BIOBUZZ, k, theta, local)
    return { kind, x: p.x, y: p.y, z: p.z }
  }
  const rest = {
    x: cavity.xBack + NECTAR_R,
    y: 0,
    z: cavity.zFloor + NECTAR_R
  }
  const withAngles = (red: number, blue: number, balls: TestBall[]): ViewInput => ({
    hives: [
      { key: 'hiveRed', angle: red },
      { key: 'hiveBlue', angle: blue }
    ],
    balls
  })
  const count = (red: number, balls: TestBall[], blue = -red): number => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, withAngles(red, blue, balls))
    return obs.score().red.cellCount
  }

  it('위로 향한 CELL만: θ < 0이면 +X, θ > 0이면 −X, θ = 0이면 없음. 점수는 공마다 2점', () => {
    const start = BIOBUZZ.hives[0].startAngle
    const tipped = BIOBUZZ.hives[0].tippedAngle
    const plus = (theta: number): TestBall => inCell(0, theta, rest)
    const minus = (theta: number): TestBall => inCell(0, theta, { ...rest, x: -rest.x })
    expect(count(start, [plus(start)])).toBe(1)
    expect(count(start, [minus(start)])).toBe(0)
    expect(count(tipped, [plus(tipped)])).toBe(0)
    expect(count(tipped, [minus(tipped)])).toBe(1)
    expect(count(0, [plus(0), minus(0)], 0)).toBe(0)
    const obs = makeObserver('teleop')
    at(obs, 0, 0, withAngles(start, -start, [plus(start), minus(start)]))
    expect(obs.score().red).toMatchObject({ cellCount: 1, cellPoints: 2, total: 2 })
  })

  it('점수는 그 HIVE 색 알라이언스 몫이다(파랑 HIVE의 CELL은 파랑)', () => {
    const blueStart = BIOBUZZ.hives[1].startAngle
    const ball = inCell(1, blueStart, { ...rest, x: -rest.x }, 'nectarBlue')
    const obs = makeObserver('teleop')
    at(obs, 0, 0, withAngles(BIOBUZZ.hives[0].startAngle, blueStart, [ball]))
    expect(obs.score().blue).toMatchObject({ cellCount: 1, cellPoints: 2 })
    expect(obs.score().red.cellCount).toBe(0)
  })

  it('공간의 가장자리(몸체 틀): 뒷벽·입구·옆벽·밑판·지붕', () => {
    const start = BIOBUZZ.hives[0].startAngle
    const e = 1e-4
    const lowZ = 0
    const near = (local: { x: number; y: number; z: number }): number =>
      count(start, [inCell(0, start, local)])
    expect(near({ x: cavity.xBack + e, y: 0, z: lowZ })).toBe(1)
    expect(near({ x: cavity.xBack - e, y: 0, z: lowZ })).toBe(0)
    expect(near({ x: cavity.xMouth - e, y: 0, z: lowZ })).toBe(1)
    expect(near({ x: cavity.xMouth + e, y: 0, z: lowZ })).toBe(0)
    expect(near({ x: 0.4, y: cavity.yHalf - e, z: lowZ })).toBe(1)
    expect(near({ x: 0.4, y: cavity.yHalf + e, z: lowZ })).toBe(0)
    expect(near({ x: 0.4, y: -cavity.yHalf + e, z: lowZ })).toBe(1)
    expect(near({ x: 0.4, y: -cavity.yHalf - e, z: lowZ })).toBe(0)
    expect(near({ x: 0.4, y: 0, z: cavity.zFloor + e })).toBe(1)
    expect(near({ x: 0.4, y: 0, z: cavity.zFloor - e })).toBe(0)
    const roof = cavity.zApex - cavity.roofSlope * 0.1
    expect(near({ x: 0.4, y: 0.1, z: roof - e })).toBe(1)
    expect(near({ x: 0.4, y: 0.1, z: roof + e })).toBe(0)
    expect(near({ x: 0.4, y: -0.1, z: roof - e })).toBe(1)
    expect(near({ x: 0.4, y: -0.1, z: roof + e })).toBe(0)
  })

  it('필드 밖 공은 세지 않는다. 공 종류(POLLEN·NECTAR)는 가리지 않는다', () => {
    const start = BIOBUZZ.hives[0].startAngle
    const p = inCell(0, start, rest, 'pollen')
    const q = inCell(0, start, { ...rest, y: 0.1 }, 'nectarBlue')
    expect(count(start, [p, q])).toBe(2)
    expect(count(start, [{ ...p, out: true }, q])).toBe(1)
  })

  it('Autonomous OpMode: 개수는 보이지만 점수는 0', () => {
    const start = BIOBUZZ.hives[0].startAngle
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, withAngles(start, -start, [inCell(0, start, rest)]))
    expect(obs.score().red).toMatchObject({ cellCount: 1, cellPoints: 0, total: 0 })
  })
})

describe('GARDEN(§3.3, TeleOp 점수)', () => {
  const garden = BIOBUZZ.zones.find((z) => z.key === 'garden' && z.alliance === 'red')!.rect
  const redGardenX = garden[0]
  const scoreOf = (balls: TestBall[], flavor: MatchFlavor = 'teleop'): MatchScore => {
    const obs = makeObserver(flavor)
    at(obs, 0, 0, { balls })
    return obs.score()
  }

  it('공의 수평 원판이 구역 사각형과 겹치면 센다: 반지름만큼 밖까지(축 방향), 그보다 멀면 아니다', () => {
    const y = -1.5
    expect(scoreOf([pollen(redGardenX - POLLEN_R + 0.001, y, POLLEN_R)]).red.gardenCount).toBe(1)
    expect(scoreOf([pollen(redGardenX - POLLEN_R - 0.001, y, POLLEN_R)]).red.gardenCount).toBe(0)
    // 윗 변(y = −1.1939) 쪽
    expect(scoreOf([pollen(1.76, garden[3] + POLLEN_R - 0.001, POLLEN_R)]).red.gardenCount).toBe(1)
    expect(scoreOf([pollen(1.76, garden[3] + POLLEN_R + 0.001, POLLEN_R)]).red.gardenCount).toBe(0)
    // 모서리: 반지름 안의 대각선 거리만 센다(정사각형으로 부풀린 사각형이 아니다) [결정]
    const d = POLLEN_R * 0.75
    expect(scoreOf([pollen(redGardenX - d, garden[3] + d, POLLEN_R)]).red.gardenCount).toBe(0)
    const d2 = POLLEN_R * 0.65
    expect(scoreOf([pollen(redGardenX - d2, garden[3] + d2, POLLEN_R)]).red.gardenCount).toBe(1)
  })

  it('누가 넣었든 그 GARDEN 색 몫이다(파랑 NECTAR도 빨강 GARDEN이면 빨강). 높이 제한이 없다', () => {
    const score = scoreOf([
      nectarBlue(1.7, -1.4, 1.5),
      pollen(1.76, -1.6, POLLEN_R),
      nectarRed(-1.7, 1.4, NECTAR_R)
    ])
    expect(score.red).toMatchObject({ gardenCount: 2, gardenPoints: 2, total: 2 })
    expect(score.blue).toMatchObject({ gardenCount: 1, gardenPoints: 1 })
  })

  it('필드 밖 공은 건너뛴다. 구역 밖 공도 센다고 하지 않는다', () => {
    expect(scoreOf([pollen(1.76, -1.6, POLLEN_R, { out: true })]).red.gardenCount).toBe(0)
    expect(scoreOf([pollen(0, 0, POLLEN_R)]).red.gardenCount).toBe(0)
  })

  it('Autonomous OpMode: 개수만, 점수 0', () => {
    const score = scoreOf([pollen(1.76, -1.6, POLLEN_R)], 'autonomous')
    expect(score.red).toMatchObject({ gardenCount: 1, gardenPoints: 0, total: 0 })
  })
})

describe('FLOWER(§3.3, TeleOp 점수)', () => {
  const vol = SCORING.flowerVolume
  const axis = FLOWER_AXES[11]
  const scoreOf = (balls: TestBall[], flavor: MatchFlavor = 'teleop'): MatchScore => {
    const obs = makeObserver(flavor)
    // 마지막 1분 이후에 관측해 G410(이 시험의 관심이 아니다)이 점수에 끼지 않게 한다
    at(obs, 70, 0, { balls })
    return obs.score()
  }

  it('득점 부피의 가장자리: 높이(아래·위)와 반지름', () => {
    const e = 1e-6
    const inVolume = (x: number, y: number, z: number): boolean =>
      scoreOf([nectarRed(x, y, z)]).red.flowersOwned === 1
    expect(inVolume(axis.x, axis.y, vol.zLow - NECTAR_R + e)).toBe(true)
    expect(inVolume(axis.x, axis.y, vol.zLow - NECTAR_R - e)).toBe(false)
    expect(inVolume(axis.x, axis.y, vol.zHigh + NECTAR_R - e)).toBe(true)
    expect(inVolume(axis.x, axis.y, vol.zHigh + NECTAR_R + e)).toBe(false)
    expect(inVolume(axis.x + vol.radius + NECTAR_R - e, axis.y, 0.3)).toBe(true)
    expect(inVolume(axis.x + vol.radius + NECTAR_R + e, axis.y, 0.3)).toBe(false)
    expect(inVolume(axis.x, axis.y - vol.radius - NECTAR_R + e, 0.3)).toBe(true)
  })

  it('NECTAR 하나: 소유(그 색)와 Bottom NECTAR, 안의 모든 공이 2점', () => {
    const score = scoreOf([
      nectarRed(axis.x, axis.y, 0.3),
      pollen(axis.x, axis.y, 0.2),
      pollen(axis.x + 0.01, axis.y, 0.4)
    ])
    expect(score.red).toMatchObject({
      flowersOwned: 1,
      flowerCount: 3,
      flowerPoints: 6,
      bottomNectar: 1,
      bottomNectarPoints: 5,
      total: 11
    })
    expect(score.blue).toMatchObject({ flowersOwned: 0, flowerCount: 0, bottomNectar: 0 })
  })

  it('소유는 가장 위 NECTAR의 색, Bottom NECTAR는 가장 아래 NECTAR의 색(둘 다 안의 모든 NECTAR 가운데)', () => {
    const score = scoreOf([
      nectarRed(axis.x, axis.y, 0.25),
      pollen(axis.x, axis.y, 0.35),
      nectarBlue(axis.x + 0.005, axis.y, 0.45)
    ])
    // 위는 파랑 NECTAR → 파랑이 소유, 공 셋(NECTAR 둘 + POLLEN 하나) 6점. 아래는 빨강 NECTAR → 빨강이 Bottom NECTAR
    expect(score.blue).toMatchObject({ flowersOwned: 1, flowerCount: 3, flowerPoints: 6 })
    expect(score.blue.bottomNectar).toBe(0)
    expect(score.red).toMatchObject({
      flowersOwned: 0,
      flowerPoints: 0,
      bottomNectar: 1,
      bottomNectarPoints: 5,
      total: 5
    })
  })

  it('높이가 같으면 낮은 공 번호가 이긴다(소유도 Bottom NECTAR도)', () => {
    const a = scoreOf([nectarRed(axis.x, axis.y, 0.3), nectarBlue(axis.x, axis.y + 0.002, 0.3)])
    expect(a.red).toMatchObject({ flowersOwned: 1, bottomNectar: 1 })
    expect(a.blue).toMatchObject({ flowersOwned: 0, bottomNectar: 0 })
    const b = scoreOf([nectarBlue(axis.x, axis.y, 0.3), nectarRed(axis.x, axis.y + 0.002, 0.3)])
    expect(b.blue).toMatchObject({ flowersOwned: 1, bottomNectar: 1 })
    expect(b.red).toMatchObject({ flowersOwned: 0, bottomNectar: 0 })
  })

  it('POLLEN만 있는 FLOWER는 주인이 없고 0점이다. 부피 밖 NECTAR는 소유하지 못한다', () => {
    const only = scoreOf([pollen(axis.x, axis.y, 0.3), pollen(axis.x, axis.y, 0.2)])
    expect(only.red.total + only.blue.total).toBe(0)
    expect(only.red.flowerCount + only.blue.flowerCount).toBe(0)
    const out = scoreOf([nectarRed(axis.x, axis.y, vol.zHigh + 0.2), pollen(axis.x, axis.y, 0.3)])
    expect(out.red.flowersOwned).toBe(0)
  })

  it('FLOWER마다 따로 센다(네 FLOWER, 서로 다른 주인)', () => {
    const a9 = FLOWER_AXES[9]
    const a12 = FLOWER_AXES[12]
    const score = scoreOf([
      nectarRed(a9.x, a9.y, 0.3),
      nectarBlue(a12.x, a12.y, 0.3),
      pollen(a12.x, a12.y, 0.2),
      nectarBlue(axis.x, axis.y, 0.3)
    ])
    expect(score.red).toMatchObject({ flowersOwned: 1, flowerCount: 1, bottomNectar: 1 })
    expect(score.blue).toMatchObject({ flowersOwned: 2, flowerCount: 3, bottomNectar: 2 })
  })

  it('필드 밖 공은 세지 않고 Autonomous OpMode는 개수만(점수 0)이다', () => {
    const out = scoreOf([nectarRed(axis.x, axis.y, 0.3, { out: true })])
    expect(out.red.flowersOwned).toBe(0)
    const auto = scoreOf(
      [nectarRed(axis.x, axis.y, 0.3), pollen(axis.x, axis.y, 0.2)],
      'autonomous'
    )
    expect(auto.red).toMatchObject({
      flowersOwned: 1,
      flowerCount: 2,
      flowerPoints: 0,
      bottomNectar: 1,
      bottomNectarPoints: 0,
      total: 0
    })
  })
})

describe('G410(§3.4)', () => {
  const axis = FLOWER_AXES[11]
  const outside = (): TestBall => nectarRed(0, 0, NECTAR_R)
  const inside = (extra: Partial<TestBall> = {}): TestBall => nectarRed(axis.x, axis.y, 0.3, extra)

  it('NECTAR가 득점 부피로 들어오는 순간 MAJOR FOUL 20점이 상대(파랑)에게 간다. 사건은 한 번', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { balls: [outside()] })
    at(obs, 10, 0, { balls: [inside()] })
    at(obs, 11, 0, { balls: [inside()] })
    expect(obs.score().blue.foulPoints).toBe(20)
    expect(obs.score().blue.total).toBe(20)
    expect(obs.score().red.foulPoints).toBe(0)
    const fouls = obs.drainEvents().filter((e) => e.kind === 'foul')
    expect(fouls).toEqual([
      {
        kind: 'foul',
        tNanos: sec(10),
        seconds: 10,
        rule: 'G410',
        penalty: 'major',
        offender: 'red',
        credit: 'blue',
        points: 20,
        params: { structure: '11', nectar: '0', color: 'red' }
      }
    ])
  })

  it('파랑 로봇이면 점수는 빨강에게 간다', () => {
    const obs = makeObserver('teleop', 'blue')
    at(obs, 0, 0, { balls: [outside()] })
    at(obs, 10, 0, { balls: [inside()] })
    expect(obs.score().red.foulPoints).toBe(20)
    expect(obs.score().blue.foulPoints).toBe(0)
  })

  it('들어올 때만(진입): 처음 관측에 이미 안이거나 START 전에 들어온 것은 반칙이 아니다', () => {
    const first = makeObserver('teleop')
    at(first, 0, 0, { balls: [inside()] })
    at(first, 1, 0, { balls: [inside()] })
    expect(first.score().blue.foulPoints).toBe(0)
    const pre = makeObserver('teleop')
    at(pre, 0, null, { balls: [outside()] })
    at(pre, 1, null, { balls: [inside()] })
    at(pre, 2, 2, { balls: [inside()] })
    expect(pre.score().blue.foulPoints).toBe(0)
  })

  it('NECTAR마다 한 번: 나갔다 다시 들어와도 다시 내지 않고, 다른 NECTAR는 따로다', () => {
    const obs = makeObserver('teleop')
    const balls = (a: boolean, b: boolean): TestBall[] => [
      a ? inside() : outside(),
      b ? nectarBlue(axis.x, axis.y, 0.35) : nectarBlue(0.3, 0, NECTAR_R)
    ]
    at(obs, 0, 0, { balls: balls(false, false) })
    at(obs, 1, 0, { balls: balls(true, false) })
    at(obs, 2, 0, { balls: balls(false, false) })
    at(obs, 3, 0, { balls: balls(true, false) })
    expect(obs.score().blue.foulPoints).toBe(20)
    at(obs, 4, 0, { balls: balls(true, true) })
    expect(obs.score().blue.foulPoints).toBe(40)
    const fouls = obs.drainEvents().filter((e) => e.kind === 'foul')
    expect(fouls.map((e) => (e.kind === 'foul' ? e.params.nectar : ''))).toEqual(['0', '1'])
  })

  it('POLLEN이 들어오는 것은 반칙이 아니다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { balls: [pollen(0, 0, POLLEN_R)] })
    at(obs, 10, 0, { balls: [pollen(axis.x, axis.y, 0.3)] })
    expect(obs.score().blue.foulPoints).toBe(0)
  })

  it('마지막 1분(남은 시간 60 s 이하)에는 면제된다(경계 포함), 그 전에는 아니다', () => {
    const late = makeObserver('teleop')
    at(late, 0, 0, { balls: [outside()] })
    at(late, 60, 0, { balls: [inside()] })
    expect(late.score().blue.foulPoints).toBe(0)
    // 면제 구간에 들어오면 점수가 된다
    expect(late.score().red).toMatchObject({ flowersOwned: 1, flowerPoints: 2, bottomNectar: 1 })
    const early = makeObserver('teleop')
    at(early, 0, 0, { balls: [outside()] })
    at(early, 59.995, 0, { balls: [inside()] })
    expect(early.score().blue.foulPoints).toBe(20)
  })

  it('Autonomous OpMode는 마지막 1분이 없다: 늘 반칙(30 s 안)', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { balls: [outside()] })
    at(obs, 29, 0, { balls: [inside()] })
    expect(obs.score().blue.foulPoints).toBe(20)
  })

  it('경기가 끝난 뒤(ended)에 들어온 것은 반칙이 아니다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { balls: [outside()] })
    obs.stop(sec(5), sec(0), makeView({ balls: [outside()] }))
    at(obs, 6, 0, { balls: [inside()] })
    expect(obs.score().blue.foulPoints).toBe(0)
  })

  it('필드 밖 NECTAR는 들어온 것이 아니다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { balls: [outside()] })
    at(obs, 10, 0, { balls: [inside({ out: true })] })
    expect(obs.score().blue.foulPoints).toBe(0)
  })
})

describe('G407 CONTROL 근사(§3.4)', () => {
  const touching = (n: number, t: number, obs: MatchObserver, start = 0): void =>
    at(obs, t, start, { robotTouching: n })

  it('닿은 공 5개 이상이 1.0 s 이어지면 에피소드마다 알림 하나(점수 없음)', () => {
    expect(CONTROL_MIN_BALLS).toBe(5)
    expect(CONTROL_MIN_NANOS).toBe(SECOND)
    const obs = makeObserver('teleop')
    touching(4, 0, obs)
    touching(5, 1, obs)
    touching(6, 1.995, obs)
    expect(obs.drainEvents().filter((e) => e.kind === 'rule')).toEqual([])
    touching(6, 2, obs)
    touching(7, 3, obs)
    const rules = obs.drainEvents().filter((e) => e.kind === 'rule')
    expect(rules).toEqual([
      {
        kind: 'rule',
        tNanos: sec(2),
        seconds: 2,
        rule: 'G407',
        level: 'warning',
        params: { count: '6' }
      }
    ])
    expect(obs.score().red.total + obs.score().blue.total).toBe(0)
    // 4개로 떨어졌다가 다시 5개 이상이 1 s 이어지면 새 에피소드
    touching(4, 4, obs)
    touching(5, 5, obs)
    touching(5, 6, obs)
    expect(obs.drainEvents().filter((e) => e.kind === 'rule')).toHaveLength(1)
  })

  it('1 s 안에 떨어지면 알림이 없다', () => {
    const obs = makeObserver('teleop')
    touching(5, 1, obs)
    touching(5, 1.9, obs)
    touching(0, 1.95, obs)
    touching(5, 2, obs)
    touching(5, 2.9, obs)
    expect(obs.drainEvents().filter((e) => e.kind === 'rule')).toEqual([])
  })

  it(`알림은 실행마다 ${MAX_RULE_EVENTS}개까지`, () => {
    const obs = makeObserver('teleop')
    for (let k = 0; k < MAX_RULE_EVENTS + 5; k++) {
      touching(5, 3 * k, obs)
      touching(5, 3 * k + 1.5, obs)
      touching(0, 3 * k + 2, obs)
    }
    expect(obs.drainEvents().filter((e) => e.kind === 'rule')).toHaveLength(MAX_RULE_EVENTS)
  })

  it('START 전·경기가 끝난 뒤에는 알리지 않는다', () => {
    const pre = makeObserver('teleop')
    at(pre, 0, null, { robotTouching: 6 })
    at(pre, 5, null, { robotTouching: 6 })
    expect(pre.drainEvents()).toEqual([])
    const ended = makeObserver('teleop')
    at(ended, 0, 0, { robotTouching: 0 })
    ended.stop(sec(1), sec(0), makeView({ robotTouching: 6 }))
    at(ended, 5, 0, { robotTouching: 6 })
    expect(ended.drainEvents().filter((e) => e.kind === 'rule')).toEqual([])
  })
})

describe('OpMode 종류의 점수 열(§3.2)', () => {
  it('Autonomous: LEAVE·PARK·TIP만 점수, CELL·FLOWER·Bottom NECTAR·GARDEN은 개수만', () => {
    const start = BIOBUZZ.hives[0].startAngle
    const axis = FLOWER_AXES[11]
    const obs = makeObserver('autonomous')
    const cell = hivePoint(BIOBUZZ, 0, start, {
      x: SCORING.cellCavity.xBack + NECTAR_R,
      y: 0,
      z: SCORING.cellCavity.zFloor + NECTAR_R
    })
    const view = (tips: number, pose: ViewInput['pose']): ViewInput => ({
      pose,
      hives: [
        { key: 'hiveRed', angle: start, tips },
        { key: 'hiveBlue', angle: -start }
      ],
      balls: [
        nectarRed(cell.x, cell.y, cell.z),
        nectarRed(axis.x, axis.y, 0.3),
        pollen(1.76, -1.6, POLLEN_R)
      ]
    })
    at(obs, 0, 0, view(0, WALL_POSE))
    at(obs, 20, 0, view(1, PARK_POSE))
    at(obs, 30, 0, view(1, PARK_POSE))
    const red = obs.score().red
    expect(red).toMatchObject({
      leave: 3,
      park: 5,
      tipsAuto: 1,
      tipPoints: 20,
      cellCount: 1,
      cellPoints: 0,
      flowersOwned: 1,
      flowerPoints: 0,
      bottomNectar: 1,
      bottomNectarPoints: 0,
      gardenCount: 1,
      gardenPoints: 0,
      total: 28
    })
  })

  it('TeleOp: PARK·TIP·CELL·FLOWER·Bottom NECTAR·GARDEN 점수, LEAVE 0', () => {
    const start = BIOBUZZ.hives[0].startAngle
    const axis = FLOWER_AXES[11]
    const obs = makeObserver('teleop')
    const cell = hivePoint(BIOBUZZ, 0, start, {
      x: SCORING.cellCavity.xBack + NECTAR_R,
      y: 0,
      z: SCORING.cellCavity.zFloor + NECTAR_R
    })
    const view = (tips: number): ViewInput => ({
      pose: PARK_POSE,
      hives: [
        { key: 'hiveRed', angle: start, tips },
        { key: 'hiveBlue', angle: -start }
      ],
      balls: [
        nectarRed(cell.x, cell.y, cell.z),
        nectarRed(axis.x, axis.y, 0.3),
        pollen(1.76, -1.6, POLLEN_R)
      ]
    })
    at(obs, 0, 0, view(0))
    at(obs, 70, 0, view(1))
    at(obs, 120, 0, view(1))
    expect(obs.score().red).toMatchObject({
      leave: 0,
      park: 5,
      tipsTeleop: 1,
      tipPoints: 20,
      cellPoints: 2,
      flowerPoints: 2,
      bottomNectarPoints: 5,
      gardenPoints: 1,
      total: 35
    })
  })
})

describe('사건 목록과 마지막 평가(§3.5)', () => {
  it(`사건은 ${MAX_MATCH_EVENTS}개까지 남고 오래된 것부터 버린다. drainEvents가 비운다`, () => {
    const obs = makeObserver('teleop')
    const tipped = BIOBUZZ.hives[0].tippedAngle
    at(obs, 0, 0, { hives: [{ key: 'hiveRed', angle: tipped, tips: 0 }] })
    for (let k = 1; k <= MAX_MATCH_EVENTS + 100; k++)
      obs.observe(k * TICK, 0, makeView({ hives: [{ key: 'hiveRed', angle: tipped, tips: k }] }))
    const events = obs.drainEvents()
    expect(events).toHaveLength(MAX_MATCH_EVENTS)
    // 마지막 사건은 마지막 틱의 TIP이고 가장 오래된 것은 앞 100개 + phase가 밀려난 뒤다
    expect(events[events.length - 1]).toMatchObject({
      kind: 'tip',
      tNanos: (MAX_MATCH_EVENTS + 100) * TICK
    })
    expect(events[0]).toMatchObject({ kind: 'tip', tNanos: 101 * TICK })
    expect(obs.drainEvents()).toEqual([])
    // 점수는 사건 목록과 상관없이 센 값이다
    expect(obs.score().red.tipsTeleop).toBe(MAX_MATCH_EVENTS + 100)
  })

  it('finish: 평가하지 않은 LEAVE·PARK를 확정하고 final 사건 하나를 낸다. 그 뒤 호출은 무시한다', () => {
    const obs = makeObserver('autonomous')
    at(obs, 0, 0, { pose: WALL_POSE })
    at(obs, 10, 0, { pose: PARK_POSE })
    obs.drainEvents()
    // stop 없이 끝난 실행(OpMode가 스스로 끝남): 20 s에 finish
    obs.finish(sec(20), sec(0), makeView({ pose: PARK_POSE }))
    const events = obs.drainEvents()
    expect(kinds(events)).toEqual(['phase', 'final'])
    const final = events[1]
    expect(final).toMatchObject({ kind: 'final', tNanos: sec(20), seconds: 20 })
    if (final.kind !== 'final') throw new Error('final')
    expect(final.score).toEqual(obs.score())
    expect(final.score.red).toMatchObject({ leave: 3, park: 5, total: 8 })
    expect(obs.clock().phase).toBe('ended')
    at(obs, 21, 0, { pose: FREE_POSE })
    obs.finish(sec(22), sec(0), makeView())
    obs.stop(sec(23), sec(0), makeView())
    expect(obs.drainEvents()).toEqual([])
    expect(obs.score().red.park).toBe(5)
  })

  it('stop 뒤 정지 대기 관측이 이어지고 finish가 그때의 점수로 final을 낸다(공이 가라앉은 뒤의 CELL·GARDEN)', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, { balls: [] })
    obs.stop(sec(10), sec(0), makeView({ balls: [pollen(0, 0, POLLEN_R)] }))
    expect(obs.score().red.gardenCount).toBe(0)
    at(obs, 11, 0, { balls: [pollen(1.76, -1.6, POLLEN_R)] })
    expect(obs.score().red.gardenCount).toBe(1)
    obs.finish(sec(12), sec(0), makeView({ balls: [pollen(1.76, -1.6, POLLEN_R)] }))
    const final = obs.drainEvents().find((e) => e.kind === 'final')
    expect(final).toMatchObject({ kind: 'final', seconds: 12 })
    expect(final?.kind === 'final' && final.score.red.gardenPoints).toBe(1)
  })

  it('START 없이 끝난 실행의 finish도 던지지 않고 final을 낸다(점수 0)', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, null)
    obs.finish(sec(1), null, makeView())
    const events = obs.drainEvents()
    expect(kinds(events)).toEqual(['phase', 'final'])
    expect(obs.score().red.total).toBe(0)
  })

  it('같은 입력열은 같은 출력이다(결정성): 두 관측기의 시계·점수·사건이 JSON까지 같다', () => {
    const run = (): string => {
      const obs = makeObserver('teleop')
      const out: unknown[] = []
      const axis = FLOWER_AXES[10]
      for (let k = 0; k < 200; k++) {
        const t = k * 0.1
        obs.observe(
          sec(t),
          sec(0.5),
          makeView({
            pose: k < 100 ? FREE_POSE : PARK_POSE,
            balls: [nectarBlue(axis.x, axis.y, k < 50 ? 1 : 0.3), pollen(1.76, -1.6, POLLEN_R)],
            robotTouching: k > 120 ? 5 : 0
          })
        )
        out.push([obs.clock(), obs.score(), obs.drainEvents()])
      }
      return JSON.stringify(out)
    }
    expect(run()).toBe(run())
  })
})

describe('비유한 입력(방어)', () => {
  it('좌표가 NaN인 공은 어느 CELL에도 들지 않는다', () => {
    const obs = makeObserver('teleop')
    const start = BIOBUZZ.hives[0].startAngle
    at(obs, 0, 0, {
      hives: [
        { key: 'hiveRed', angle: start },
        { key: 'hiveBlue', angle: -start }
      ],
      balls: [
        { kind: 'pollen', x: NaN, y: NaN, z: NaN },
        { kind: 'nectarRed', x: Infinity, y: 0, z: 0.1 }
      ]
    })
    expect(obs.score().red.cellCount).toBe(0)
    expect(obs.score().blue.cellCount).toBe(0)
    expect(obs.score().red.total).toBe(0)
    expect(obs.score().blue.total).toBe(0)
  })

  it('HIVE 각이 비유한이면 그 CELL은 세지 않는다', () => {
    const obs = makeObserver('teleop')
    at(obs, 0, 0, {
      hives: [{ key: 'hiveRed', angle: NaN }],
      balls: [{ kind: 'nectarRed', x: 0, y: 0, z: 0.3 }]
    })
    expect(obs.score().red.cellCount).toBe(0)
  })

  it('닿은 공 수가 비유한이면 CONTROL 알림이 없다', () => {
    for (const bad of [NaN, Infinity]) {
      const obs = makeObserver('teleop')
      at(obs, 0, 0, { robotTouching: bad })
      at(obs, 5, 0, { robotTouching: bad })
      expect(obs.drainEvents().filter((e) => e.kind === 'rule')).toEqual([])
    }
  })
})
