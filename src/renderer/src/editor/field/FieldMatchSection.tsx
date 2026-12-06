import { useTranslation } from 'react-i18next'
import type { Alliance } from '../../../../shared/sim/match/types'
import type { SeasonId } from '../../../../shared/sim/seasons/fieldSpec'
import { seasonHasScoring } from '../../play/matchOptions'
import { usePlayStore } from '../../play/playStore'
import { runLocksField, setAlliance } from './fieldDisplay'

const ALLIANCES: readonly Alliance[] = ['red', 'blue']

// Field 인스펙터 '경기' 구역(6d-1, spec-6d1 §6): 시뮬레이션하는 로봇의 얼라이언스(개인 실행 설정, 환경 설정 › 시뮬레이션의
// 같은 칸과 같은 값, HIVE 시작 상태처럼 프로젝트·실행 취소와 무관). 점수·경기 시계를 셀 수 있는 시즌(득점표가 있는 시즌)에만
// 보인다. 실행이 필드를 잠그면 그 실행의 값을 보이고 고칠 수 없다(INIT 때 정한 값).
function FieldMatchSection({ season }: { season: SeasonId }): React.JSX.Element | null {
  const { t } = useTranslation()
  const alliance = usePlayStore((state) => state.settings.alliance)
  const locked = usePlayStore((state) => runLocksField(state.run))
  const runAlliance = usePlayStore((state) =>
    runLocksField(state.run) ? (state.match.request?.alliance ?? null) : null
  )
  if (!seasonHasScoring(season)) return null
  const value = locked ? (runAlliance ?? alliance) : alliance
  return (
    <section className="inspector-section" aria-label={t('field.inspector.match.title')}>
      <header className="inspector-section-header">
        <span className="inspector-section-title">{t('field.inspector.match.title')}</span>
      </header>
      <label className="field-row">
        <span className="field-row-label">{t('field.inspector.match.alliance')}</span>
        <select
          className="field-select"
          data-field-match="alliance"
          value={value}
          disabled={locked}
          onChange={(event) => setAlliance(event.target.value === 'blue' ? 'blue' : 'red')}
        >
          {ALLIANCES.map((side) => (
            <option key={side} value={side}>
              {side === 'red'
                ? t('field.inspector.match.allianceRed')
                : t('field.inspector.match.allianceBlue')}
            </option>
          ))}
        </select>
      </label>
      <p className="inspector-note">{t('field.inspector.match.hint')}</p>
    </section>
  )
}

export default FieldMatchSection
