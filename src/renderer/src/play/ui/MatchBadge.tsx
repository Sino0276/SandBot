import { useTranslation } from 'react-i18next'
import { matchBadgeKey } from '../matchState'
import { usePlayStore } from '../playStore'

// 툴바 시계 옆의 경기 단계 배지(6d-1, spec-6d1 §6): AUTO · 전환 · TELEOP · 종료, STOP 뒤 정지 대기 중에는 "판정 중". 시계는
// 바꾸지 않는다(Autonomous는 30초에서 거꾸로, TeleOp는 올라가는 가상 시간). 경기 데이터가 없거나 START 전이면 아무것도 그리지
// 않는다. 경기 시계·점수는 약 10 Hz로 오므로 평평한 문자열 선택자(matchBadgeKey)만 구독해 단계가 바뀔 때만 다시 그린다.
function MatchBadge(): React.JSX.Element | null {
  const { t } = useTranslation()
  const key = usePlayStore((state) => matchBadgeKey(state.match))
  if (key === '') return null
  const label = key === 'judging' ? t('match.judgingBadge') : t(`match.phase.${key}`)
  return (
    <span
      className={`play-match-badge is-${key}`}
      role="status"
      title={t(key === 'judging' ? 'match.judgingTooltip' : 'match.badgeTooltip')}
      data-match-badge={key}
    >
      {label}
    </span>
  )
}

export default MatchBadge
