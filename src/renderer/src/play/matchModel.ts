import type { TFunction } from 'i18next'
import type { Alliance, MatchEvent, MatchScore } from '../../../shared/sim/match/types'
import type { SeasonId } from '../../../shared/sim/seasons/fieldSpec'
import { entryHeadline } from './consoleModel'
import { matchEventBody, type MatchData } from './matchState'

// 경기 탭(6d-1, MatchView.tsx)이 보이는 값의 모델: 점수 표 행, 시간 글자, 사건 목록, 빈 상태의 이유. 순수 함수만 둔다.

export function opponentOf(alliance: Alliance): Alliance {
  return alliance === 'red' ? 'blue' : 'red'
}

// 경기 시간 m:ss.s(START 뒤 흐른 가상 시간, 0.1초 단위로 내림). 음수·유한하지 않은 값은 0으로 본다
export function formatMatchTime(seconds: number): string {
  const tenths = Math.floor(Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 10 + 1e-9)
  const minutes = Math.floor(tenths / 600)
  const whole = Math.floor((tenths % 600) / 10)
  return `${minutes}:${String(whole).padStart(2, '0')}.${tenths % 10}`
}

// ---- 점수 표 ----

export type MatchRowKey =
  'leave' | 'park' | 'tip' | 'cell' | 'flower' | 'bottomNectar' | 'garden' | 'foul' | 'total'

// 한 칸: points는 점수, count는 그 항목의 개수(LEAVE·PARK·페널티·합계는 null), owned는 FLOWER 행의 소유한 FLOWER 수
export type MatchCell = { points: number; count: number | null; owned: number | null }
export type MatchRow = { key: MatchRowKey; cells: Record<Alliance, MatchCell> }

export const MATCH_ROW_KEYS: readonly MatchRowKey[] = [
  'leave',
  'park',
  'tip',
  'cell',
  'flower',
  'bottomNectar',
  'garden',
  'foul',
  'total'
]

function cellOf(key: MatchRowKey, score: MatchScore[Alliance]): MatchCell {
  switch (key) {
    case 'leave':
      return { points: score.leave, count: null, owned: null }
    case 'park':
      return { points: score.park, count: null, owned: null }
    case 'tip':
      return { points: score.tipPoints, count: score.tipsAuto + score.tipsTeleop, owned: null }
    case 'cell':
      return { points: score.cellPoints, count: score.cellCount, owned: null }
    case 'flower':
      return { points: score.flowerPoints, count: score.flowerCount, owned: score.flowersOwned }
    case 'bottomNectar':
      return { points: score.bottomNectarPoints, count: score.bottomNectar, owned: null }
    case 'garden':
      return { points: score.gardenPoints, count: score.gardenCount, owned: null }
    case 'foul':
      return { points: score.foulPoints, count: null, owned: null }
    case 'total':
      return { points: score.total, count: null, owned: null }
  }
}

// 얼라이언스별 점수 표의 행(위에서 아래로). 항목마다 점수와 개수를 함께 둔다
export function matchRows(score: MatchScore): MatchRow[] {
  return MATCH_ROW_KEYS.map((key) => ({
    key,
    cells: { red: cellOf(key, score.red), blue: cellOf(key, score.blue) }
  }))
}

// 이 로봇의 얼라이언스가 낸 페널티로 상대 얼라이언스가 받은 점수("상대에게 준 점수", 내 합계에는 들어가지 않는다)
export function penaltyGiven(score: MatchScore, alliance: Alliance): number {
  return score[opponentOf(alliance)].foulPoints
}

// Autonomous OpMode 실행에서는 CELL·FLOWER·Bottom NECTAR·GARDEN이 개수만 세고 0점이다(Table 10-2의 TELEOP 열에만 있다,
// spec-6d1 §3.2). 그 항목들
export const TELEOP_ONLY_ROWS: readonly MatchRowKey[] = ['cell', 'flower', 'bottomNectar', 'garden']

// ---- 사건 목록 ----

export type MatchLogLine = {
  key: string
  // START 뒤 흐른 시간 글자
  time: string
  text: string
  kind: 'tip' | 'foul' | 'rule' | 'final'
  level: 'info' | 'warning'
}

// 경기 탭의 사건 목록 줄: Console과 같은 글자(entryHeadline)다. 단계 알림(phase)은 시계 줄이 보이므로 뺀다
export function matchLogLines(
  events: readonly MatchEvent[],
  context: { alliance: Alliance | null; season: SeasonId },
  t: TFunction
): MatchLogLine[] {
  const lines: MatchLogLine[] = []
  events.forEach((event, index) => {
    const body = matchEventBody(event, context)
    if (!body || event.kind === 'phase') return
    lines.push({
      key: `${index}:${event.tNanos}`,
      time: formatMatchTime(event.seconds),
      text: entryHeadline(body, t),
      kind: event.kind,
      level:
        event.kind === 'foul' || (event.kind === 'rule' && event.level === 'warning')
          ? 'warning'
          : 'info'
    })
  })
  return lines
}

// ---- 빈 상태 ----

// 경기 데이터가 없을 때 이유: noRun 아직 실행하지 않음, unavailable 이 실행은 점수를 세지 않음(시즌에 득점표가 없거나 로봇이
// 없음), off 점수·경기 시계를 껐음, waiting 켰지만 아직 첫 값이 오지 않음, noData 켰는데 실행이 첫 값을 보내기 전에 끝남
// (컴파일 오류·INIT 취소·사이드카가 처음 틱 전에 멈춤)
export type MatchEmptyReason = 'noRun' | 'unavailable' | 'off' | 'waiting' | 'noData'

// runEnded: 이 조각의 실행이 끝났다(MatchView가 평평한 선택자로 구한다). 끝난 실행은 늦은 마지막 이벤트가 올 수 있어 조각을 지우지
// 않으므로 "기다리는 중"을 계속 보이지 않게 이 값으로 가른다. 요청이 점수를 켰고 시계를 한 번도 받지 못한 경우에만 쓴다
export function matchEmptyReason(
  match: Pick<MatchData, 'runId' | 'request' | 'clock'>,
  runEnded: boolean
): MatchEmptyReason {
  if (match.runId === null) return 'noRun'
  if (match.request === null) return 'unavailable'
  if (!match.request.scoring) return 'off'
  return match.clock === null && runEnded ? 'noData' : 'waiting'
}

// ---- 경기 요소(공)를 끈 실행 ----

// 경기 요소(공)를 끄고 실행하면 TIP(HIVE는 공으로 넘어간다)·CELL·FLOWER·Bottom NECTAR·GARDEN은 세지 않는다(LEAVE·PARK만 센다).
// 표에서 흐리게 보일 행들
export const BALL_ONLY_ROWS: readonly MatchRowKey[] = [
  'tip',
  'cell',
  'flower',
  'bottomNectar',
  'garden'
]
