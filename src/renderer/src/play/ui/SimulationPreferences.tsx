import { useTranslation } from 'react-i18next'
import {
  AUTONOMOUS_SECONDS,
  MAX_BATTERY_VOLTAGE,
  MIN_BATTERY_VOLTAGE
} from '../../../../shared/play'
import NumberField from '../../editor/NumberField'
import { MAX_HUMAN_PLAYER_DELAY } from '../../../../shared/sim/match/humanPlayer'
import {
  clampBatteryVoltage,
  clampHumanPlayerDelay,
  clampJitter,
  clampSeed,
  JITTER_CHOICES
} from '../playSettings'
import { usePlayStore } from '../playStore'

// HIVE 상태 칸 순서(빨강, 파랑: 세계 설명 field.hiveTipped의 순서)
const HIVE_SIDES = ['red', 'blue'] as const

const percent = (jitter: number): number => Math.round(jitter * 1000) / 10

function parseSeed(text: string): number | null {
  const trimmed = text.trim()
  if (!/^-?\d+$/.test(trimmed)) return null
  return clampSeed(Number(trimmed))
}

// 배터리 전압 입력: 수(뒤에 V를 붙여도 됨)를 받아 설정 범위로 자른다
function parseVoltage(text: string): number | null {
  const trimmed = text.trim().replace(/\s*[vV]$/, '')
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? clampBatteryVoltage(value) : null
}

// 환경 설정 > 시뮬레이션: Hub 타이밍 오차·시드, 배터리 전압, Autonomous 30초 자동 정지, 센서 잡음, 경기 요소(6a), HIVE 상태, 경기(6d-1: 로봇의 얼라이언스·점수·TeleOp 자동 정지). 개인 설정(localStorage)이고
// 다음 INIT부터 쓴다(HIVE 상태는 실행 중이 아니면 씬 뷰가 바로 따른다).
function SimulationPreferences(): React.JSX.Element {
  const { t } = useTranslation()
  const settings = usePlayStore((state) => state.settings)
  const updateSettings = usePlayStore((state) => state.updateSettings)
  // TeleOp 자동 STOP은 점수·경기 시계를 끄면 적용되지 않는다(관측기가 없다)
  const inactive = !settings.matchScore
  const choices = JITTER_CHOICES.includes(settings.jitter)
    ? JITTER_CHOICES
    : [...JITTER_CHOICES, settings.jitter].sort((a, b) => a - b)

  return (
    <section className="preferences-page" aria-labelledby="preferences-simulation">
      <h2 id="preferences-simulation" className="preferences-page-title">
        {t('preferences.simulation.title')}
      </h2>
      <label className="preferences-row">
        <span className="preferences-row-label">{t('preferences.simulation.jitter')}</span>
        <select
          className="field-select"
          value={String(settings.jitter)}
          onChange={(event) => updateSettings({ jitter: clampJitter(Number(event.target.value)) })}
        >
          {choices.map((jitter) => (
            <option key={jitter} value={String(jitter)}>
              {jitter === 0
                ? t('preferences.simulation.jitterOff')
                : t('preferences.simulation.jitterValue', { percent: percent(jitter) })}
            </option>
          ))}
        </select>
      </label>
      <p className="inspector-note">{t('preferences.simulation.jitterHint')}</p>
      <div className="preferences-row">
        <span className="preferences-row-label">{t('preferences.simulation.seed')}</span>
        <NumberField
          ariaLabel={t('preferences.simulation.seed')}
          value={settings.seed}
          digits={0}
          // 센서 잡음도 이 시드를 쓴다(spec-4c §1.6) — 오차를 꺼도 잡음을 켰으면 고를 수 있다
          disabled={settings.jitter === 0 && !settings.sensorNoise}
          parse={parseSeed}
          title={t('preferences.simulation.seedHint')}
          onCommit={(seed) => updateSettings({ seed: clampSeed(seed) })}
        />
      </div>
      <div className="preferences-row has-unit">
        <span className="preferences-row-label">{t('preferences.simulation.battery')}</span>
        <NumberField
          ariaLabel={t('preferences.simulation.battery')}
          value={settings.batteryVoltage}
          digits={2}
          parse={parseVoltage}
          title={t('preferences.simulation.batteryHint', {
            min: MIN_BATTERY_VOLTAGE,
            max: MAX_BATTERY_VOLTAGE
          })}
          onCommit={(volts) => updateSettings({ batteryVoltage: clampBatteryVoltage(volts) })}
        />
        <span className="preferences-row-unit">{t('preferences.simulation.batteryUnit')}</span>
      </div>
      <p className="inspector-note">
        {t('preferences.simulation.batteryHint', {
          min: MIN_BATTERY_VOLTAGE,
          max: MAX_BATTERY_VOLTAGE
        })}
      </p>
      <label className="preferences-check">
        <input
          type="checkbox"
          checked={settings.autoStopAutonomous}
          onChange={(event) => updateSettings({ autoStopAutonomous: event.target.checked })}
        />
        {t('preferences.simulation.autoStop', { seconds: AUTONOMOUS_SECONDS })}
      </label>
      {/* 센서 잡음(spec-4c §1.6): 거리 센서만, 시드는 위 Hub 타이밍 시드 칸과 같다 */}
      <label className="preferences-check" title={t('preferences.simulation.sensorNoiseHint')}>
        <input
          type="checkbox"
          checked={settings.sensorNoise}
          onChange={(event) => updateSettings({ sensorNoise: event.target.checked })}
        />
        {t('preferences.simulation.sensorNoise')}
      </label>
      <p className="inspector-note">{t('preferences.simulation.sensorNoiseHint')}</p>
      {/* 경기 요소(6a, 기본 켬): Field 인스펙터 '경기 요소' 구역의 같은 칸과 같은 값 */}
      <label className="preferences-check" title={t('preferences.simulation.gameElementsHint')}>
        <input
          type="checkbox"
          checked={settings.gameElements}
          onChange={(event) => updateSettings({ gameElements: event.target.checked })}
        />
        {t('preferences.simulation.gameElements')}
      </label>
      <p className="inspector-note">{t('preferences.simulation.gameElementsHint')}</p>
      {/* 사람 선수(6d-2, 기본 켬·3초): Field 인스펙터 '경기 요소' 구역의 같은 칸과 같은 값. 공을 끄면 적용되지 않아 흐리게 보인다 */}
      <label
        className={settings.gameElements ? 'preferences-check' : 'preferences-check is-inactive'}
        title={t('preferences.simulation.humanPlayerHint')}
      >
        <input
          type="checkbox"
          data-human-player="enabled"
          checked={settings.humanPlayer}
          onChange={(event) => updateSettings({ humanPlayer: event.target.checked })}
        />
        {t('preferences.simulation.humanPlayer')}
      </label>
      <div className="preferences-row has-unit" data-human-player="delay">
        <span className="preferences-row-label">
          {t('preferences.simulation.humanPlayerDelay')}
        </span>
        <NumberField
          ariaLabel={t('preferences.simulation.humanPlayerDelay')}
          value={settings.humanPlayerDelay}
          digits={1}
          disabled={!settings.gameElements || !settings.humanPlayer}
          title={t('preferences.simulation.humanPlayerDelayHint', { max: MAX_HUMAN_PLAYER_DELAY })}
          onCommit={(seconds) =>
            updateSettings({ humanPlayerDelay: clampHumanPlayerDelay(seconds) })
          }
        />
        <span className="preferences-row-unit">{t('preferences.simulation.secondsUnit')}</span>
      </div>
      <p className="inspector-note">{t('preferences.simulation.humanPlayerHint')}</p>
      <p className="inspector-note">
        {t('preferences.simulation.humanPlayerDelayHint', { max: MAX_HUMAN_PLAYER_DELAY })}
      </p>
      <p className="inspector-note">{t('preferences.simulation.nextRun')}</p>
      {/* HIVE 시작 상태(spec-4ab §2.3, 6b spec-6b §8): Field 인스펙터의 같은 칸과 같은 값(개인 실행 설정, 프로젝트·실행 취소와
          무관) */}
      <section className="preferences-subsection" aria-labelledby="preferences-hive">
        <h3 id="preferences-hive" className="preferences-subtitle">
          {t('preferences.simulation.hiveState')}
        </h3>
        {HIVE_SIDES.map((side) => (
          <label className="preferences-row" key={side}>
            <span className="preferences-row-label">
              {t(
                side === 'red'
                  ? 'preferences.simulation.hiveRed'
                  : 'preferences.simulation.hiveBlue'
              )}
            </span>
            <select
              className="field-select"
              value={settings.hiveState[side]}
              onChange={(event) =>
                updateSettings({
                  hiveState: {
                    ...settings.hiveState,
                    [side]: event.target.value === 'tipped' ? 'tipped' : 'start'
                  }
                })
              }
            >
              <option value="start">{t('preferences.simulation.hiveStart')}</option>
              <option value="tipped">{t('preferences.simulation.hiveTipped')}</option>
            </select>
          </label>
        ))}
        <p className="inspector-note">{t('preferences.simulation.hiveHint')}</p>
      </section>
      {/* 경기(6d-1, 사용자 결정 2026-12-06): 로봇의 얼라이언스는 개인 실행 설정이다(Field 인스펙터의 같은 칸과 같은 값) */}
      <section className="preferences-subsection" aria-labelledby="preferences-match">
        <h3 id="preferences-match" className="preferences-subtitle">
          {t('preferences.simulation.match')}
        </h3>
        <label className="preferences-row">
          <span className="preferences-row-label">{t('preferences.simulation.alliance')}</span>
          <select
            className="field-select"
            data-match-setting="alliance"
            value={settings.alliance}
            onChange={(event) =>
              updateSettings({ alliance: event.target.value === 'blue' ? 'blue' : 'red' })
            }
          >
            <option value="red">{t('preferences.simulation.allianceRed')}</option>
            <option value="blue">{t('preferences.simulation.allianceBlue')}</option>
          </select>
        </label>
        <p className="inspector-note">{t('preferences.simulation.allianceHint')}</p>
        <label className="preferences-check" title={t('preferences.simulation.matchScoreHint')}>
          <input
            type="checkbox"
            data-match-setting="matchScore"
            checked={settings.matchScore}
            onChange={(event) => updateSettings({ matchScore: event.target.checked })}
          />
          {t('preferences.simulation.matchScore')}
        </label>
        <p className="inspector-note">{t('preferences.simulation.matchScoreHint')}</p>
        {/* TeleOp 자동 STOP은 경기 관측기(점수·경기 시계)가 시각을 알려 주므로 점수·경기 시계를 끄면 적용되지 않는다. 칸은 그대로
            눌러지고 값도 남지만 흐리게 보이고 이유를 덧붙인다(6d-1 리뷰) */}
        <label
          className={inactive ? 'preferences-check is-inactive' : 'preferences-check'}
          title={t('preferences.simulation.autoStopTeleopHint')}
        >
          <input
            type="checkbox"
            data-match-setting="autoStopTeleop"
            checked={settings.autoStopTeleop}
            aria-describedby="preferences-auto-stop-teleop-note"
            onChange={(event) => updateSettings({ autoStopTeleop: event.target.checked })}
          />
          {t('preferences.simulation.autoStopTeleop')}
        </label>
        <p id="preferences-auto-stop-teleop-note" className="inspector-note">
          <span className={inactive ? 'is-inactive' : undefined}>
            {t('preferences.simulation.autoStopTeleopHint')}
          </span>
          {inactive && (
            <>
              {' '}
              <span
                className="preferences-inactive-reason"
                data-match-setting="autoStopTeleopInactive"
              >
                {t('preferences.simulation.autoStopTeleopInactive')}
              </span>
            </>
          )}
        </p>
      </section>
    </section>
  )
}

export default SimulationPreferences
