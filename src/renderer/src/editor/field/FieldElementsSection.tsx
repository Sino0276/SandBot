import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_HUMAN_PLAYER_DELAY } from '../../../../shared/sim/match/humanPlayer'
import {
  humanPlayerCount,
  placementActive,
  type FieldSpec
} from '../../../../shared/sim/seasons/fieldSpec'
import { clampHumanPlayerDelay } from '../../play/playSettings'
import { usePlayStore } from '../../play/playStore'
import { RUN_ELEMENT_GROUPS } from '../../play/worldElements'
import type { SceneObjects } from '../../scene/model'
import { useSceneStore } from '../../scene/sceneStore'
import NumberField from '../NumberField'
import { preloadSourceText, robotPreloadSource } from '../preload/preloadCardModel'
import { documentSeasonId, hiveTippedOf, lockedRunField, runLocksField } from './fieldDisplay'

// Field 인스펙터 '경기 요소' 구역(6a, spec-6a §4; 6b spec-6b §8): 개인 실행 설정 gameElements(환경 설정 › 시뮬레이션과 같은 값,
// 다음 INIT부터), 보이는 시즌의 배치 묶음별 공 수(실행에 생기는 묶음은 수: HIVE CELL은 보이는 HIVE 시작 상태로 생기는 것만 센다.
// 사람 선수가 든 NECTAR는 필드 밖에서 기다리는 수), 사람 선수 투입 켜기·지연(6d-2, 개인 실행 설정), 실행 중이면 그 실행이 시작할 때 필드에 있던 공 수, 로봇마다 프리로드 출처(문서 시즌, 세계 설명 빌더와 같은
// 규칙). 시즌에 경기 요소가 없으면 그 사실만 보인다.

// 최상위 로봇(문서 순서)
function topRobots(objects: SceneObjects): { id: string; name: string }[] {
  return Object.values(objects)
    .filter((object) => object.kind === 'robot' && object.parentId === null)
    .map((object) => ({ id: object.id, name: object.name }))
}

function FieldElementsSection({ spec }: { spec: FieldSpec }): React.JSX.Element {
  const { t } = useTranslation()
  const objects = useSceneStore((state) => state.objects)
  const season = useSceneStore((state) => documentSeasonId(state.field))
  const gameElements = usePlayStore((state) => state.settings.gameElements)
  // 보이는 HIVE 시작 상태: 실행이 잠갔으면 실행의 것, 아니면 개인 실행 설정(HIVE CELL 공 수가 따른다)
  const hiveState = usePlayStore((state) => state.settings.hiveState)
  const lockedField = usePlayStore((state) => lockedRunField(state.run))
  const humanPlayer = usePlayStore((state) => state.settings.humanPlayer)
  const humanPlayerDelay = usePlayStore((state) => state.settings.humanPlayerDelay)
  const updateSettings = usePlayStore((state) => state.updateSettings)
  const locked = usePlayStore((state) => runLocksField(state.run))
  const runCount = usePlayStore((state) =>
    runLocksField(state.run)
      ? (state.run.elements?.spawns.filter((ball) => !ball.out).length ?? 0)
      : 0
  )
  const lines = useMemo(
    () =>
      topRobots(objects).map((robot) => ({
        ...robot,
        text: preloadSourceText(t, robotPreloadSource(objects, robot.id, season))
      })),
    [objects, season, t]
  )
  const elements = spec.elements
  const hiveTipped = lockedField?.hiveTipped ?? hiveTippedOf(hiveState)
  const groupCount = (group: string): number =>
    elements
      ? elements.layout.filter(
          (entry) => entry.group === group && placementActive(entry, hiveTipped)
        ).length
      : 0

  return (
    <section className="inspector-section" aria-label={t('field.inspector.elements.title')}>
      <header className="inspector-section-header">
        <span className="inspector-section-title">{t('field.inspector.elements.title')}</span>
      </header>
      <label className="field-check" title={t('field.inspector.elements.hint')}>
        <input
          type="checkbox"
          data-field-elements="enabled"
          checked={gameElements}
          onChange={(event) => updateSettings({ gameElements: event.target.checked })}
        />
        {t('field.inspector.elements.enabled')}
      </label>
      <p className="inspector-note">{t('field.inspector.elements.hint')}</p>
      {!elements ? (
        <p className="inspector-note" data-field-elements="none">
          {t('field.inspector.elements.none')}
        </p>
      ) : (
        <>
          {RUN_ELEMENT_GROUPS.map((group) => (
            <div key={group} className="field-row" data-field-elements-group={group}>
              <span className="field-row-label">
                {t(`field.inspector.elements.groups.${group}`)}
              </span>
              <output className="field-inspector-value">
                {t('field.inspector.elements.count', { count: groupCount(group) })}
              </output>
            </div>
          ))}
          {elements.humanPlayer && (
            <>
              <div className="field-row" data-field-elements-group="humanPlayer">
                <span className="field-row-label">
                  {t('field.inspector.elements.groups.humanPlayer')}
                </span>
                <output className="field-inspector-value">
                  {t('field.inspector.elements.count', {
                    count: humanPlayer ? humanPlayerCount(elements) : 0
                  })}
                </output>
              </div>
              <label className="field-check" title={t('preferences.simulation.humanPlayerHint')}>
                <input
                  type="checkbox"
                  data-field-elements="humanPlayer"
                  checked={humanPlayer}
                  disabled={!gameElements}
                  onChange={(event) => updateSettings({ humanPlayer: event.target.checked })}
                />
                {t('preferences.simulation.humanPlayer')}
              </label>
              <div className="field-row" data-field-elements="humanPlayerDelay">
                <span className="field-row-label">
                  {t('field.inspector.elements.humanPlayerDelay')}
                </span>
                <NumberField
                  ariaLabel={t('field.inspector.elements.humanPlayerDelay')}
                  value={humanPlayerDelay}
                  digits={1}
                  disabled={!gameElements || !humanPlayer}
                  title={t('preferences.simulation.humanPlayerDelayHint', {
                    max: MAX_HUMAN_PLAYER_DELAY
                  })}
                  onCommit={(seconds) =>
                    updateSettings({ humanPlayerDelay: clampHumanPlayerDelay(seconds) })
                  }
                />
              </div>
            </>
          )}
          {!gameElements && (
            <p className="inspector-note" data-field-elements="off">
              {t('field.inspector.elements.off')}
            </p>
          )}
        </>
      )}
      {locked && (
        <p className="inspector-note" data-field-elements="running">
          {runCount > 0
            ? t('field.inspector.elements.running', { count: runCount })
            : t('field.inspector.elements.runningOff')}
        </p>
      )}
      {elements && lines.length > 0 && (
        <>
          <span className="field-row-label">{t('field.inspector.elements.preloads')}</span>
          {lines.map((line) => (
            <p key={line.id} className="inspector-note" data-field-elements-robot={line.id}>
              {t('field.inspector.elements.robotLine', { robot: line.name, source: line.text })}
            </p>
          ))}
        </>
      )}
    </section>
  )
}

export default FieldElementsSection
