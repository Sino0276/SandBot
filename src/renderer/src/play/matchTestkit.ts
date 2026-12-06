import type { OpModeInfo, PlayEvent } from '../../../shared/play'
import {
  emptyAllianceScore,
  type AllianceScore,
  type MatchClock,
  type MatchEvent,
  type MatchPhase,
  type MatchScore
} from '../../../shared/sim/match/types'

// 경기 탭(6d-1) 시험이 같이 쓰는 값 만들기. 제품 코드는 쓰지 않는다.

type MatchPlayEvent = Extract<PlayEvent, { type: 'match' }>
type TipEvent = Extract<MatchEvent, { kind: 'tip' }>
type FoulEvent = Extract<MatchEvent, { kind: 'foul' }>
type RuleEvent = Extract<MatchEvent, { kind: 'rule' }>

export const TELEOP_OPMODE: OpModeInfo = {
  className: 'org.firstinspires.ftc.teamcode.Drive',
  path: 'src/main/java/org/firstinspires/ftc/teamcode/Drive.java',
  line: 7,
  flavor: 'TeleOp',
  name: 'Drive',
  group: '',
  preselectTeleOp: ''
}

export const AUTO_OPMODE: OpModeInfo = {
  ...TELEOP_OPMODE,
  className: 'org.firstinspires.ftc.teamcode.Auto',
  path: 'src/main/java/org/firstinspires/ftc/teamcode/Auto.java',
  flavor: 'Autonomous',
  name: 'Auto'
}

export function clockAt(
  phase: MatchPhase,
  seconds: number,
  patch: Partial<MatchClock> = {}
): MatchClock {
  const remaining = phase === 'pre' || phase === 'ended' ? null : 10
  return { phase, seconds, periodRemaining: remaining, finalMinute: false, ...patch }
}

// 얼라이언스마다 덮어쓸 득점 내역(없는 칸은 0)
export function scoreOf(
  red: Partial<AllianceScore> = {},
  blue: Partial<AllianceScore> = {}
): MatchScore {
  return {
    red: { ...emptyAllianceScore(), ...red },
    blue: { ...emptyAllianceScore(), ...blue }
  }
}

export const phaseEvent = (phase: MatchPhase, tNanos = 0): MatchEvent => ({
  kind: 'phase',
  tNanos,
  phase
})

export const tipEvent = (patch: Partial<TipEvent> = {}): TipEvent => ({
  kind: 'tip',
  tNanos: 61_000_000_000,
  seconds: 61,
  hive: 'red',
  phase: 'teleop',
  points: 15,
  ...patch
})

export const foulEvent = (patch: Partial<FoulEvent> = {}): FoulEvent => ({
  kind: 'foul',
  tNanos: 75_000_000_000,
  seconds: 75.25,
  rule: 'G410',
  penalty: 'major',
  offender: 'red',
  credit: 'blue',
  points: 20,
  params: { structure: '11', nectar: '3', color: 'red' },
  ...patch
})

export const ruleEvent = (patch: Partial<RuleEvent> = {}): RuleEvent => ({
  kind: 'rule',
  tNanos: 80_000_000_000,
  seconds: 80,
  rule: 'G407',
  level: 'warning',
  params: { count: '2' },
  ...patch
})

export const finalEvent = (
  score: MatchScore = scoreOf({ total: 40 }, { total: 20 })
): Extract<MatchEvent, { kind: 'final' }> => ({
  kind: 'final',
  tNanos: 158_000_000_000,
  seconds: 158,
  score
})

// 메인이 보내는 `match` PlayEvent 하나
export function matchPlayEvent(
  runId: string,
  patch: Partial<Omit<MatchPlayEvent, 'type' | 'runId'>> = {}
): MatchPlayEvent {
  return {
    type: 'match',
    runId,
    tNanos: 1_000_000_000,
    clock: clockAt('teleop', 1),
    score: scoreOf(),
    events: [],
    ...patch
  }
}
