import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { Alliance } from '../../../../shared/sim/match/types'
import { allianceText } from '../consoleModel'
import {
  BALL_ONLY_ROWS,
  formatMatchTime,
  matchEmptyReason,
  matchLogLines,
  matchRows,
  opponentOf,
  penaltyGiven,
  TELEOP_ONLY_ROWS,
  type MatchCell,
  type MatchRow
} from '../matchModel'
import { usePlayStore } from '../playStore'

const ALLIANCES: readonly Alliance[] = ['red', 'blue']

// 점수 표 한 칸: 점수와 개수(LEAVE·PARK·페널티·합계는 점수만, FLOWER는 소유한 FLOWER 수와 안의 공 수)
function ScoreCell({ row, cell }: { row: MatchRow; cell: MatchCell }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <>
      {row.key === 'flower' && cell.owned !== null && cell.count !== null && (
        <span className="match-count">
          {t('match.flowerCount', { owned: cell.owned, count: cell.count })}
        </span>
      )}
      {row.key !== 'flower' && cell.count !== null && (
        <span className="match-count">{t('match.count', { count: cell.count })}</span>
      )}
      <span className="match-points">{cell.points}</span>
    </>
  )
}

// 경기 탭(6d-1, spec-6d1 §6): 경기 단계·시계, 얼라이언스별 "예상 점수" 표, 상대에게 준 점수, 사건 목록, 도움말. 경기 시계·점수는
// 약 10 Hz로 오므로 이 탭이 보일 때만 match 조각을 구독한다(툴바 배지는 평평한 선택자라 이 갱신에 다시 그리지 않는다).
function MatchView(): React.JSX.Element {
  const { t } = useTranslation()
  const match = usePlayStore((state) => state.match)
  const settingsAlliance = usePlayStore((state) => state.settings.alliance)
  // 이 조각의 실행(조각의 runId와 같은 실행)이 끝났는지, 경기 요소(공)를 끄고 실행했는지(평평한 선택자: 시계가 바뀔 때마다 다시
  // 그리지 않는다)
  const runEnded = usePlayStore(
    (state) =>
      state.run !== null && state.run.runId === state.match.runId && state.run.phase === 'finished'
  )
  const elementsOff = usePlayStore(
    (state) =>
      state.run !== null &&
      state.run.runId === state.match.runId &&
      state.run.field.gameElements === false
  )
  const { clock, score } = match
  const rows = useMemo(() => (score ? matchRows(score) : []), [score])
  const lines = useMemo(
    () =>
      matchLogLines(
        match.events,
        { alliance: match.request?.alliance ?? null, season: match.season },
        t
      ),
    [match.events, match.request, match.season, t]
  )

  if (!clock || !score) {
    return (
      <div className="match-view" data-match-view="empty">
        <p className="match-empty">{t(`match.empty.${matchEmptyReason(match, runEnded)}`)}</p>
        <p className="match-help">{t('match.help')}</p>
      </div>
    )
  }

  // 강조할 열: 그 실행의 로봇 얼라이언스(실행이 정한 값), 모르면 지금 설정
  const mine = match.request?.alliance ?? settingsAlliance
  const autonomous = match.flavor === 'Autonomous'
  // 점수를 세는 실행인데 경기 요소(공)를 끄고 실행했다: 공이 필요한 행은 0이라고 알린다
  const noBalls = elementsOff && match.request?.scoring === true
  const remaining = clock.periodRemaining

  return (
    <div className="match-view" data-match-view="data">
      <div className="match-clock">
        <span className={`match-phase is-${clock.phase}`} data-match-phase={clock.phase}>
          {t(`match.phase.${clock.phase}`)}
        </span>
        <span className="match-time" role="timer" aria-label={t('match.timeLabel')}>
          {formatMatchTime(clock.seconds)}
        </span>
        {remaining !== null && (
          <span className="match-remaining">
            {t('match.remaining', { time: formatMatchTime(remaining) })}
          </span>
        )}
        {clock.finalMinute && (
          <span className="match-final-minute" title={t('match.finalMinuteHint')}>
            {t('match.finalMinute')}
          </span>
        )}
        {match.judging && (
          <span className="match-judging" role="status">
            {t('match.judgingBadge')}
          </span>
        )}
        {match.final && <span className="match-final-tag">{t('match.finalTag')}</span>}
      </div>
      {match.judging && <p className="match-note">{t('match.judgingHint')}</p>}

      <h3 className="match-heading">{t('match.estimated')}</h3>
      <table className="match-table" aria-label={t('match.estimated')}>
        <thead>
          <tr>
            <th scope="col" className="match-item">
              {t('match.item')}
            </th>
            {ALLIANCES.map((alliance) => (
              <th
                key={alliance}
                scope="col"
                className={['match-alliance', `is-${alliance}`, alliance === mine && 'is-mine']
                  .filter(Boolean)
                  .join(' ')}
                aria-current={alliance === mine ? 'true' : undefined}
              >
                {allianceText(alliance, t)}
                {alliance === mine && <span className="match-mine">{t('match.mine')}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className={
                [
                  row.key === 'total' && 'is-total',
                  autonomous && TELEOP_ONLY_ROWS.includes(row.key) && 'is-teleop-only',
                  noBalls && BALL_ONLY_ROWS.includes(row.key) && 'is-no-balls'
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              data-match-row={row.key}
            >
              <th scope="row" className="match-item" title={t(`match.rowHints.${row.key}`)}>
                {t(`match.rows.${row.key}`)}
              </th>
              {ALLIANCES.map((alliance) => (
                <td
                  key={alliance}
                  className={['match-cell', alliance === mine && 'is-mine']
                    .filter(Boolean)
                    .join(' ')}
                  data-match-cell={`${row.key}.${alliance}`}
                >
                  <ScoreCell row={row} cell={row.cells[alliance]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="match-given" data-match="given" title={t('match.givenHint')}>
        {t('match.given', {
          alliance: allianceText(opponentOf(mine), t),
          points: penaltyGiven(score, mine)
        })}
      </p>
      {noBalls && (
        <p className="match-note" data-match="noBalls">
          {t('match.noBalls')}
        </p>
      )}
      {autonomous && (
        <p className="match-note" data-match="autonomousNote">
          {t('match.autonomousNote')}
        </p>
      )}

      <h3 className="match-heading">{t('match.events')}</h3>
      {lines.length === 0 ? (
        <p className="match-note" data-match="noEvents">
          {t('match.noEvents')}
        </p>
      ) : (
        <ol className="match-events" aria-label={t('match.events')}>
          {lines.map((line) => (
            <li key={line.key} className={`match-event is-${line.kind} is-${line.level}`}>
              <span className="match-event-time">{line.time}</span>
              <span className="match-event-text">{line.text}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="match-help">{t('match.help')}</p>
    </div>
  )
}

export default MatchView
