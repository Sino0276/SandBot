import type { OpModeFlavor, PlayEvent, PlayMatchOptions } from '../../../shared/play'
import {
  emptyAllianceScore,
  type Alliance,
  type MatchClock,
  type MatchEvent,
  type MatchScore
} from '../../../shared/sim/match/types'
import type { SeasonId } from '../../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import type { ConsoleBody } from './consoleModel'

// 경기 관측기(6d-1, spec-6d1 §6)의 렌더러 쪽 상태: 메인이 보내는 `match` PlayEvent(경기 시계·점수·사건)를 playStore의
// `match` 조각으로 받는다. 순수 함수만 둔다(스토어에 쓰는 일은 playStore.ts). 번역하지 않은 값만 두고 글자는 그릴 때
// 번역한다(consoleModel.ts·MatchView.tsx).

// 보관하는 사건 수(오래된 것부터 버린다). 화면 목록 전용이라 넘쳐도 점수에는 영향이 없다
export const MATCH_EVENT_LIMIT = 200

// 한 실행의 경기 데이터. 다음 INIT이나 프로젝트를 열 때까지 남는다(실행이 끝나도 잔상처럼 점수·사건을 본다).
export type MatchData = {
  // 이 조각이 속한 실행(INIT 때 정함). 아직 실행하지 않았으면 null
  runId: string | null
  // 실행의 시즌(사건 글자의 구조물 이름을 찾는다. 모르는 시즌은 'none')
  season: SeasonId
  // INIT에 보낸 경기 관측기 설정. 보내지 않았으면(세계 설명·득점표가 없음) null
  request: PlayMatchOptions | null
  // 실행한 OpMode의 종류(Autonomous면 CELL·FLOWER·GARDEN은 개수만 센다 안내)
  flavor: OpModeFlavor | null
  clock: MatchClock | null
  score: MatchScore | null
  // 받은 사건 전부(순서대로, MATCH_EVENT_LIMIT개까지)
  events: readonly MatchEvent[]
  // STOP 뒤 정지 대기 중("판정 중"): 마지막(final) 이벤트가 오면 끝난다
  judging: boolean
  // 마지막 이벤트를 받았다(그 뒤의 이벤트는 받지 않는다)
  final: boolean
}

export const EMPTY_MATCH: MatchData = Object.freeze({
  runId: null,
  season: 'none',
  request: null,
  flavor: null,
  clock: null,
  score: null,
  events: Object.freeze([] as MatchEvent[]),
  judging: false,
  final: false
})

// INIT 때: 이 실행의 빈 경기 조각(이전 실행의 점수·사건은 여기서 지운다)
export function initialMatch(init: {
  runId: string
  season: SeasonId
  request: PlayMatchOptions | null
  flavor: OpModeFlavor
}): MatchData {
  return {
    ...EMPTY_MATCH,
    runId: init.runId,
    season: init.season,
    request: init.request,
    flavor: init.flavor
  }
}

// ---- 이벤트 모양 확인(메인이 만든 값이지만 렌더러가 모양이 다른 값으로 그리다 멈추지 않게) ----

const PHASES: readonly string[] = ['pre', 'auto', 'transition', 'teleop', 'ended']
const SCORE_KEYS = Object.keys(emptyAllianceScore())

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const isAlliance = (value: unknown): value is Alliance => value === 'red' || value === 'blue'

export function isMatchClock(value: unknown): value is MatchClock {
  return (
    isRecord(value) &&
    typeof value.phase === 'string' &&
    PHASES.includes(value.phase) &&
    isNumber(value.seconds) &&
    (value.periodRemaining === null || isNumber(value.periodRemaining)) &&
    typeof value.finalMinute === 'boolean'
  )
}

function isAllianceScore(value: unknown): boolean {
  return isRecord(value) && SCORE_KEYS.every((key) => isNumber(value[key]))
}

export function isMatchScore(value: unknown): value is MatchScore {
  return isRecord(value) && isAllianceScore(value.red) && isAllianceScore(value.blue)
}

function isMatchEvent(value: unknown): value is MatchEvent {
  if (!isRecord(value) || !isNumber(value.tNanos)) return false
  switch (value.kind) {
    case 'phase':
      return typeof value.phase === 'string' && PHASES.includes(value.phase)
    case 'tip':
      return (
        isNumber(value.seconds) &&
        isAlliance(value.hive) &&
        typeof value.phase === 'string' &&
        PHASES.includes(value.phase) &&
        isNumber(value.points)
      )
    case 'foul':
      return (
        isNumber(value.seconds) &&
        typeof value.rule === 'string' &&
        (value.penalty === 'minor' || value.penalty === 'major') &&
        isAlliance(value.offender) &&
        isAlliance(value.credit) &&
        isNumber(value.points) &&
        isRecord(value.params)
      )
    case 'rule':
      return (
        isNumber(value.seconds) &&
        typeof value.rule === 'string' &&
        (value.level === 'info' || value.level === 'warning') &&
        isRecord(value.params)
      )
    case 'final':
      return isNumber(value.seconds) && isMatchScore(value.score)
    default:
      return false
  }
}

// ---- Console 본문 ----

// FLOWER 순번 글자("3")를 그 시즌의 구조물 이름을 찾을 수 있는 목표로. 시즌에 없는 순번·숫자가 아닌 글자는 원래 글자다(그릴
// 때 이름을 찾다 멈추지 않게, collisionOverlapBody와 같은 규칙)
function structureTarget(
  season: SeasonId,
  text: string | undefined
): Extract<ConsoleBody, { type: 'matchFoul' }>['structure'] {
  const raw = text ?? ''
  if (/^\d+$/.test(raw) && Number(raw) < resolveSeason(season).structures.length)
    return { kind: 'structure', index: Number(raw) }
  return { kind: 'raw', text: raw }
}

// G410 사건 params.color(들어간 NECTAR의 색): 빨강·파랑만 받고 빠졌거나 모르는 글자면 null
function nectarColorOf(text: string | undefined): Alliance | null {
  return text === 'red' || text === 'blue' ? text : null
}

// 사건 하나의 Console 본문. 단계 알림(phase)은 툴바 배지가 보이므로 Console에 남기지 않는다(null)
export function matchEventBody(
  event: MatchEvent,
  context: { alliance: Alliance | null; season: SeasonId }
): ConsoleBody | null {
  switch (event.kind) {
    case 'phase':
      return null
    case 'tip':
      return { type: 'matchTip', hive: event.hive, phase: event.phase, points: event.points }
    case 'foul':
      return {
        type: 'matchFoul',
        rule: event.rule,
        penalty: event.penalty,
        credit: event.credit,
        points: event.points,
        structure: structureTarget(context.season, event.params.structure),
        nectarColor: nectarColorOf(event.params.color),
        season: context.season
      }
    case 'rule':
      return {
        type: 'matchRule',
        rule: event.rule,
        level: event.level,
        count: event.params.count ?? ''
      }
    case 'final':
      return { type: 'matchFinal', score: event.score, alliance: context.alliance }
  }
}

// ---- 이벤트 반영 ----

export type MatchRunInfo = {
  runId: string
  opMode: { flavor: OpModeFlavor }
  field: { season: SeasonId }
}

export type MatchApplied = {
  match: MatchData
  // 이번 이벤트가 남기는 Console 항목(본문과 가상 시간, 순서대로)
  console: { body: ConsoleBody; tNanos: number }[]
}

// `match` PlayEvent 하나를 경기 조각에 반영한다. 모양이 틀린 이벤트와 마지막(final) 뒤의 이벤트는 받지 않는다(null).
// 이 실행의 조각이 아니면(INIT 때 만든 조각이 없는 시험·떼어 놓기 전의 어긋남) 새로 만든다. 끝난(finished) 실행의 이벤트도
// 받는다: 정지 대기를 마친 마지막 평가는 finished 뒤에 올 수 있다. 실행에서 떼어 놓은 실행(detached)은 호출하는 쪽이 거른다.
export function applyMatchEvent(
  match: MatchData,
  run: MatchRunInfo,
  event: Extract<PlayEvent, { type: 'match' }>
): MatchApplied | null {
  const base =
    match.runId === run.runId
      ? match
      : initialMatch({
          runId: run.runId,
          season: run.field.season,
          request: null,
          flavor: run.opMode.flavor
        })
  if (base.final) return null
  if (!isMatchClock(event.clock) || !isMatchScore(event.score) || !Array.isArray(event.events))
    return null
  const events = event.events.filter(isMatchEvent)
  const final = event.final === true
  const context = { alliance: base.request?.alliance ?? null, season: base.season }
  const consoleLines: MatchApplied['console'] = []
  for (const entry of events) {
    const body = matchEventBody(entry, context)
    if (body) consoleLines.push({ body, tNanos: entry.tNanos })
  }
  const merged = events.length === 0 ? base.events : [...base.events, ...events]
  return {
    match: {
      ...base,
      clock: event.clock,
      score: event.score,
      events: merged.length > MATCH_EVENT_LIMIT ? merged.slice(-MATCH_EVENT_LIMIT) : merged,
      // 정지 대기 중(마지막 이벤트가 오면 끝)
      judging: event.judging === true && !final,
      final
    },
    console: consoleLines
  }
}

// ---- 실행이 끝났을 때 ----

// 실행이 끝났다(phase finished·finished): 관측기가 finish에서 던졌거나 실행이 중간에 잘려 마지막(final) 이벤트가 오지 않아도
// "판정 중"은 끝난다(그대로 두면 다음 INIT까지 탭과 툴바 배지가 판정 중으로 남는다). 이 실행의 조각이고 판정 중일 때만 새 조각을
// 돌려주고, 아니면 같은 객체다(스토어가 다시 그리지 않게). final·점수·사건은 그대로 둔다: 정지 대기를 마친 마지막 평가는
// finished 뒤에 올 수도 있어 그때 final을 받는다. [결정: 6d-1 리뷰 — final 없이 finished만 온 실행의 "판정 중" 고착]
export function endMatchJudging(match: MatchData, runId: string): MatchData {
  if (match.runId !== runId || !match.judging) return match
  return { ...match, judging: false }
}

// ---- 툴바 배지 ----

// 툴바 배지가 보일 것의 평평한 키(스토어 선택자용: 값이 문자열이라 10 Hz로 오는 시계·점수 갱신에는 다시 그리지 않고,
// 단계가 바뀔 때와 판정이 시작·끝날 때만 바뀐다). ''은 배지 없음(경기 데이터가 없거나 START 전)
export type MatchBadgeKey = '' | 'auto' | 'transition' | 'teleop' | 'ended' | 'judging'

export function matchBadgeKey(match: Pick<MatchData, 'clock' | 'judging'>): MatchBadgeKey {
  const clock = match.clock
  if (!clock || clock.phase === 'pre') return ''
  return match.judging ? 'judging' : clock.phase
}
