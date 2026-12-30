import i18n from 'i18next'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { initReactI18next } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OpModeInfo } from '../../../../shared/play'
import { placementActive, type FieldSpec } from '../../../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../../../shared/sim/seasons/seasons'
import type { SimElementState } from '../../../../shared/sim/worldSpec'
import ko from '../../i18n/locales/ko'
import { DEFAULT_PLAY_SETTINGS } from '../../play/playSettings'
import { newRun, usePlayStore } from '../../play/playStore'
import type { SceneObject, SceneObjects } from '../../scene/model'
import { useSceneStore } from '../../scene/sceneStore'
import { partsSpec } from '../scene/fieldPartsTestkit'
import { useSceneVisibilityStore } from '../sceneVisibility'
import FieldElementsSection from './FieldElementsSection'
import FieldInspector from './FieldInspector'

// Field 인스펙터 '경기 요소' 구역(6a): 공 켜기(개인 실행 설정), 묶음별 공 수, 사람 선수 켜기·지연(6d-2), 실행의 공 수, 로봇 프리로드 출처.

vi.hoisted(() => {
  const storage = { getItem: () => null, setItem: () => {} }
  Object.assign(globalThis, { localStorage: storage })
})

type TestStore<T> = { getInitialState: () => T; setState: (patch: Partial<T>) => void }
const restores: (() => void)[] = []
function setStore<T extends object>(store: TestStore<T>, patch: Partial<T>): void {
  const initial = store.getInitialState()
  const saved = { ...initial }
  restores.push(() => Object.assign(initial, saved))
  Object.assign(initial, patch)
  store.setState(patch)
}

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    resources: { ko: { translation: ko } },
    lng: 'ko',
    initAsync: false,
    interpolation: { escapeValue: false }
  })
})

const t = (key: string, params?: Record<string, unknown>): string =>
  (i18n.t as unknown as (key: string, params?: Record<string, unknown>) => string)(key, params)

const node = (
  id: string,
  kind: SceneObject['kind'],
  parentId: string | null,
  position: [number, number, number] = [0, 0, 0],
  extra: Partial<SceneObject> = {}
): SceneObject => ({
  id,
  name: id,
  kind,
  parentId,
  transform: { position, rotation: [0, 0, 0] },
  ...extra
})
const POLLEN_STATE: SimElementState = {
  kind: 'pollen',
  position: { x: 0, y: 0, z: 0.04 },
  orientation: [1, 0, 0, 0],
  velocity: { x: 0, y: 0, z: 0 },
  angularVelocity: { x: 0, y: 0, z: 0 },
  asleep: true,
  out: false
}
const SCENE: SceneObjects = {
  Alpha: node('Alpha', 'robot', null, [-0.9, -0.9, 0]),
  Beta: node('Beta', 'robot', null, [0.9, 0.9, 0]),
  hopper: node('hopper', 'group', 'Beta', [0, 0, 0.1], {
    preload: { kind: 'pollen', center: [0, 0, 0] }
  })
}

beforeEach(() => {
  setStore(useSceneStore, { objects: SCENE, field: { season: 'biobuzz' } })
  setStore(usePlayStore, { run: null, settings: DEFAULT_PLAY_SETTINGS })
  setStore(useSceneVisibilityStore, { fieldHidden: false, isolated: null })
})

afterEach(() => {
  while (restores.length > 0) restores.pop()!()
})

const html = (season: 'biobuzz' | 'none' = 'biobuzz'): string =>
  renderToStaticMarkup(<FieldElementsSection spec={resolveSeason(season)} />)

type Element = ReactElement<Record<string, unknown>>
function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}
function capture(render: () => ReactNode): Element[] {
  let captured: ReactNode = null
  function Capture(): null {
    captured = render()
    return null
  }
  renderToStaticMarkup(<Capture />)
  return elements(captured)
}

describe("Field 인스펙터 '경기 요소'", () => {
  it('BIOBUZZ: GARDEN POLLEN 8개, FLOWER·CELL은 수(6b), 사람 선수 NECTAR 10개(6d-2), 로봇마다 프리로드 출처(문서 순서)', () => {
    const text = html()
    expect(text).toContain(t('field.inspector.elements.title'))
    expect(text).toContain(t('field.inspector.elements.enabled'))
    expect(text).toContain(
      `${t('field.inspector.elements.groups.garden')}</span><output class="field-inspector-value">${t('field.inspector.elements.count', { count: 8 })}`
    )
    // 6b 계약: FLOWER·CELL 묶음은 실행에 생기는 묶음이라 수를 보인다(시즌 데이터는 다음 커밋이 넣는다)
    const biobuzz = resolveSeason('biobuzz').elements!.layout
    for (const group of ['flower', 'hiveCell'] as const)
      expect(text).toContain(
        `${t(`field.inspector.elements.groups.${group}`)}</span><output class="field-inspector-value">${t('field.inspector.elements.count', { count: biobuzz.filter((p) => p.group === group && p.when !== 'tipped').length })}`
      )
    expect(text).toContain(
      `${t('field.inspector.elements.groups.humanPlayer')}</span><output class="field-inspector-value">${t('field.inspector.elements.count', { count: 10 })}`
    )
    const alpha = text.indexOf(
      t('field.inspector.elements.robotLine', {
        robot: 'Alpha',
        source: t('preload.source.auto', { count: 4, face: t('preload.faces.front') })
      })
    )
    const beta = text.indexOf(
      t('field.inspector.elements.robotLine', {
        robot: 'Beta',
        source: t('preload.source.slots', { count: 1 })
      })
    )
    expect(alpha).toBeGreaterThan(0)
    expect(beta).toBeGreaterThan(alpha)
    expect(text).not.toContain(t('field.inspector.elements.off'))
  })

  it("'none'은 경기 요소가 없다고만, 끄면 다음 실행에 공이 없다고 알린다", () => {
    const none = html('none')
    expect(none).toContain(t('field.inspector.elements.none'))
    expect(none).not.toContain(t('field.inspector.elements.preloads'))
    setStore(usePlayStore, { settings: { ...DEFAULT_PLAY_SETTINGS, gameElements: false } })
    expect(html()).toContain(t('field.inspector.elements.off'))
  })

  it('확인란은 개인 설정 gameElements를 바꾼다', () => {
    const updateSettings = vi.fn()
    setStore(usePlayStore, { updateSettings })
    const box = capture(() => FieldElementsSection({ spec: resolveSeason('biobuzz') })).find(
      (element) => element.props['data-field-elements'] === 'enabled'
    )!
    expect(box.props.checked).toBe(true)
    ;(box.props.onChange as (event: unknown) => void)({ target: { checked: false } })
    expect(updateSettings).toHaveBeenCalledExactlyOnceWith({ gameElements: false })
  })

  // 6d-2: 사람 선수 켜기와 지연(환경 설정 › 시뮬레이션의 같은 값)
  it('사람 선수: 확인란·지연 칸이 개인 설정을 바꾸고, 끄면 0개, 공을 끄면 둘 다 비활성', () => {
    const updateSettings = vi.fn()
    setStore(usePlayStore, { updateSettings })
    const find = (): { box: Element; delay: Element } => {
      const all = capture(() => FieldElementsSection({ spec: resolveSeason('biobuzz') }))
      return {
        box: all.find((element) => element.props['data-field-elements'] === 'humanPlayer')!,
        delay: all.find(
          (element) =>
            element.props.ariaLabel === t('field.inspector.elements.humanPlayerDelay') &&
            'onCommit' in element.props
        )!
      }
    }
    const { box, delay } = find()
    expect(box.props).toMatchObject({ checked: true, disabled: false })
    expect(delay.props).toMatchObject({ value: 3, disabled: false })
    ;(box.props.onChange as (event: unknown) => void)({ target: { checked: false } })
    ;(delay.props.onCommit as (seconds: number) => void)(5.5)
    ;(delay.props.onCommit as (seconds: number) => void)(99)
    expect(updateSettings.mock.calls).toEqual([
      [{ humanPlayer: false }],
      [{ humanPlayerDelay: 5.5 }],
      [{ humanPlayerDelay: 30 }]
    ])
    setStore(usePlayStore, { settings: { ...DEFAULT_PLAY_SETTINGS, humanPlayer: false } })
    expect(find().delay.props.disabled).toBe(true)
    expect(html()).toContain(
      `${t('field.inspector.elements.groups.humanPlayer')}</span><output class="field-inspector-value">${t('field.inspector.elements.count', { count: 0 })}`
    )
    setStore(usePlayStore, { settings: { ...DEFAULT_PLAY_SETTINGS, gameElements: false } })
    expect(find().box.props.disabled).toBe(true)
    expect(find().delay.props.disabled).toBe(true)
  })

  it('실행이 잠그면 그 실행이 필드에 공 몇 개로 시작했는지(사람 선수가 든 공은 뺀다, 경기 요소 없이 실행했으면 그 사실)', () => {
    const opMode: OpModeInfo = {
      className: 'a.B',
      path: 'B.java',
      line: 1,
      flavor: 'TeleOp',
      name: 'B',
      group: '',
      preselectTeleOp: ''
    }
    const base = newRun({
      runId: 'r',
      root: '/p',
      opMode,
      robotId: 'Alpha',
      configPath: null,
      speed: 1,
      paused: false
    })
    setStore(usePlayStore, {
      run: {
        ...base,
        phase: 'running',
        elements: {
          kinds: Array(14).fill('pollen'),
          spawns: Array.from({ length: 14 }, (_, k) => ({ ...POLLEN_STATE, out: k >= 12 }))
        }
      }
    })
    expect(html()).toContain(t('field.inspector.elements.running', { count: 12 }))
    setStore(usePlayStore, { run: { ...base, phase: 'running' } })
    expect(html()).toContain(t('field.inspector.elements.runningOff'))
  })

  // 6b(spec-6b §8): FLOWER·CELL 공 수는 시작 HIVE 상태로 생기는 배치(실행이 잠그면 실행의 상태, 아니면 개인 실행 설정).
  // BIOBUZZ 배치 데이터 전이라 시험 판(fieldPartsTestkit)에 빨강이 넘어간 채 시작할 때만 생기는 NECTAR 둘을 더 둔다
  it('FLOWER·CELL 공 수는 보이는 HIVE 시작 상태로 생기는 배치를 센다', () => {
    const base = partsSpec()
    // 시험 판의 빨강 넘어감 배치 하나(BIOBUZZ 배치 데이터가 있어도 하나만)
    const tippedOnly = base
      .elements!.layout.filter(
        (p) => p.group === 'hiveCell' && p.carrier === 'hiveRed' && p.when === 'tipped'
      )
      .slice(-1)
    const spec: FieldSpec = {
      ...base,
      elements: {
        ...base.elements!,
        layout: [...base.elements!.layout, ...tippedOnly, ...tippedOnly]
      }
    }
    const count = (group: 'flower' | 'hiveCell', tipped: readonly [boolean, boolean]): number =>
      spec.elements!.layout.filter((p) => p.group === group && placementActive(p, tipped)).length
    const row = (group: 'flower' | 'hiveCell', value: number): string =>
      `${t(`field.inspector.elements.groups.${group}`)}</span><output class="field-inspector-value">${t('field.inspector.elements.count', { count: value })}`
    const text = (): string => renderToStaticMarkup(<FieldElementsSection spec={spec} />)
    expect(count('flower', [false, false])).toBe(
      resolveSeason('biobuzz').elements!.layout.filter((p) => p.group === 'flower').length + 4
    )
    expect(text()).toContain(row('flower', count('flower', [false, false])))
    expect(text()).toContain(row('hiveCell', count('hiveCell', [false, false])))
    // 빨강 시작·넘어감 배치 수가 같은 짝이라(spec-6b §1.2) 더한 둘만큼 는다
    expect(count('hiveCell', [true, false])).toBe(count('hiveCell', [false, false]) + 2)
    setStore(usePlayStore, {
      settings: { ...DEFAULT_PLAY_SETTINGS, hiveState: { red: 'tipped', blue: 'start' } }
    })
    expect(text()).toContain(row('hiveCell', count('hiveCell', [true, false])))
    expect(text()).toContain(row('flower', count('flower', [true, false])))
    // 잠근 실행은 그 실행의 시작 상태(설정과 다르면 실행의 것)
    const run = {
      ...newRun({
        runId: 'r',
        root: '/p',
        opMode: {
          className: 'a.B',
          path: 'B.java',
          line: 1,
          flavor: 'TeleOp',
          name: 'B',
          group: '',
          preselectTeleOp: ''
        },
        robotId: 'Alpha',
        configPath: null,
        speed: 1,
        paused: false,
        field: { season: 'biobuzz', hiveTipped: [false, false], gameElements: true }
      }),
      phase: 'running' as const
    }
    setStore(usePlayStore, { run })
    expect(text()).toContain(row('hiveCell', count('hiveCell', [false, false])))
  })

  it('Field 인스펙터에 구역이 HIVE 상태 다음에 있다', () => {
    const text = renderToStaticMarkup(<FieldInspector />)
    const hive = text.indexOf(t('field.inspector.hiveState'))
    const section = text.indexOf(t('field.inspector.elements.title'))
    expect(hive).toBeGreaterThan(0)
    expect(section).toBeGreaterThan(hive)
  })
})
