import i18n from 'i18next'
import { renderToStaticMarkup } from 'react-dom/server'
import { initReactI18next } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OpModeInfo } from '../../../../shared/play'
import en from '../../i18n/locales/en'
import ko from '../../i18n/locales/ko'
import { seasonHasScoring } from '../../play/matchOptions'
import { initialMatch } from '../../play/matchState'
import { DEFAULT_PLAY_SETTINGS } from '../../play/playSettings'
import { newRun, usePlayStore, type PlayRun, type PlayRunField } from '../../play/playStore'
import type { SceneObjects } from '../../scene/model'
import { useSceneStore } from '../../scene/sceneStore'
import { useEditorStore } from '../editorStore'
import InspectorPanel from '../panels/InspectorPanel'
import { setAlliance } from './fieldDisplay'
import FieldMatchSection from './FieldMatchSection'

// Field 인스펙터 '경기' 구역(6d-1, spec-6d1 §6): 로봇의 얼라이언스 선택칸(개인 실행 설정). 득점표가 있는 시즌에만 보인다.
// 득점표 시즌 데이터는 공유 sim이 정하므로 "시즌에 득점표가 있는가"는 시험이 바꾼다.

vi.hoisted(() => {
  const storage = { getItem: () => null, setItem: () => {} }
  Object.assign(globalThis, { localStorage: storage })
})

vi.mock('../../play/matchOptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../play/matchOptions')>()
  return { ...actual, seasonHasScoring: vi.fn(() => true) }
})

// renderToStaticMarkup은 zustand의 서버 스냅숏(처음 상태 객체)을 읽는다
type TestStore<T> = { getInitialState: () => T; setState: (patch: Partial<T>) => void }
const restores: (() => void)[] = []
function setStore<T extends object>(store: TestStore<T>, patch: Partial<T>): void {
  const initial = store.getInitialState()
  const saved = { ...initial }
  restores.push(() => Object.assign(initial, saved))
  Object.assign(initial, patch)
  store.setState(patch)
}

afterEach(async () => {
  while (restores.length > 0) restores.pop()!()
  vi.mocked(seasonHasScoring).mockReset()
  vi.mocked(seasonHasScoring).mockReturnValue(true)
  await i18n.changeLanguage('ko')
})

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    resources: { ko: { translation: ko }, en: { translation: en } },
    lng: 'ko',
    initAsync: false,
    interpolation: { escapeValue: false }
  })
})

const OP_MODE: OpModeInfo = {
  className: 'org.firstinspires.ftc.teamcode.Drive',
  path: 'src/main/java/org/firstinspires/ftc/teamcode/Drive.java',
  line: 1,
  flavor: 'TeleOp',
  name: 'Drive',
  group: '',
  preselectTeleOp: ''
}

const SCENE: SceneObjects = {
  bot: {
    id: 'bot',
    name: 'bot',
    kind: 'robot',
    parentId: null,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0] }
  }
}

function run(field: PlayRunField, patch: Partial<PlayRun> = {}): PlayRun {
  return {
    ...newRun({
      runId: 'r',
      root: '/p',
      opMode: OP_MODE,
      robotId: 'bot',
      configPath: null,
      speed: 1,
      paused: false,
      field
    }),
    phase: 'running',
    ...patch
  }
}

beforeEach(() => {
  setStore(usePlayStore, { run: null, settings: DEFAULT_PLAY_SETTINGS })
})

const section = (): string => renderToStaticMarkup(<FieldMatchSection season="biobuzz" />)

describe('Field 인스펙터의 경기 구역', () => {
  it('득점표가 없는 시즌이면 아무것도 그리지 않는다', () => {
    vi.mocked(seasonHasScoring).mockReturnValue(false)
    expect(renderToStaticMarkup(<FieldMatchSection season="none" />)).toBe('')
    expect(vi.mocked(seasonHasScoring)).toHaveBeenCalledWith('none')
  })

  it('얼라이언스 선택칸(기본 빨강)과 도움말을 보인다', () => {
    const html = section()
    expect(html).toContain(`aria-label="${ko.field.inspector.match.title}"`)
    expect(html).toContain(ko.field.inspector.match.alliance)
    expect(html).toContain('data-field-match="alliance"')
    expect(html).toContain('<option value="red" selected="">빨강</option>')
    expect(html).toContain('<option value="blue">파랑</option>')
    expect(html).not.toContain('disabled=""')
    expect(html).toContain('다음 INIT부터 적용됩니다')
  })

  it('개인 설정이 파랑이면 파랑이 골라져 있다', () => {
    setStore(usePlayStore, { settings: { ...DEFAULT_PLAY_SETTINGS, alliance: 'blue' } })
    expect(section()).toContain('<option value="blue" selected="">파랑</option>')
  })

  it('실행이 필드를 잠그면 비활성이고 그 실행이 INIT 때 정한 얼라이언스를 보인다', () => {
    setStore(usePlayStore, {
      run: run({ season: 'biobuzz', hiveTipped: [false, false] }),
      // 실행 뒤 개인 설정을 파랑으로 바꿔도 실행 중 값은 그대로다
      settings: { ...DEFAULT_PLAY_SETTINGS, alliance: 'blue' },
      match: initialMatch({
        runId: 'r',
        season: 'biobuzz',
        request: { alliance: 'red', scoring: true, stopTeleopAtEnd: false },
        flavor: 'TeleOp'
      })
    })
    const html = section()
    expect(html).toMatch(/<select[^>]*data-field-match="alliance"[^>]*disabled=""/)
    expect(html).toContain('<option value="red" selected="">빨강</option>')
    expect(html).not.toContain('<option value="blue" selected="">')
  })

  it('실행이 요청을 보내지 않았으면(실행의 값이 없으면) 지금 개인 설정을 보인다', () => {
    setStore(usePlayStore, {
      run: run({ season: 'biobuzz', hiveTipped: [false, false] }),
      settings: { ...DEFAULT_PLAY_SETTINGS, alliance: 'blue' }
    })
    expect(section()).toContain('<option value="blue" selected="">파랑</option>')
  })

  it('떼어 놓은 실행은 잠그지 않는다', () => {
    setStore(usePlayStore, {
      run: run({ season: 'biobuzz', hiveTipped: [false, false] }, { detached: true })
    })
    expect(section()).not.toContain('disabled=""')
  })

  it('영어 글자', async () => {
    await i18n.changeLanguage('en')
    const html = section()
    expect(html).toContain(en.field.inspector.match.alliance)
    expect(html).toContain('<option value="red" selected="">Red</option>')
    expect(html).toContain('<option value="blue">Blue</option>')
  })
})

describe('얼라이언스 고르기(setAlliance)', () => {
  it('개인 실행 설정만 바꾼다(씬 문서·프로젝트와 무관, 같은 값을 한 번 더 넣어도 그대로)', () => {
    setStore(useSceneStore, { objects: SCENE, field: { season: 'biobuzz' } })
    const before = useSceneStore.getState().objects
    setAlliance('blue')
    expect(usePlayStore.getState().settings.alliance).toBe('blue')
    expect(useSceneStore.getState().objects).toBe(before)
    setAlliance('red')
    expect(usePlayStore.getState().settings.alliance).toBe('red')
    // 기본값 객체는 그대로
    expect(DEFAULT_PLAY_SETTINGS.alliance).toBe('red')
  })

  it('환경 설정 › 시뮬레이션의 같은 칸과 같은 값이다(둘 다 settings.alliance)', () => {
    setAlliance('blue')
    // 정적 마크업은 처음 상태 객체를 읽으므로 방금 바뀐 설정을 거기에도 옮긴다
    setStore(usePlayStore, { settings: usePlayStore.getState().settings })
    expect(usePlayStore.getState().settings.alliance).toBe('blue')
    expect(section()).toContain('<option value="blue" selected="">파랑</option>')
  })
})

describe('Field 인스펙터에 끼워 넣기', () => {
  const inspector = (): string => {
    setStore(useSceneStore, { objects: SCENE, field: { season: 'biobuzz' } })
    setStore(useEditorStore, {
      selectedId: null,
      selectedIds: [],
      rangeAnchorId: null,
      renamingId: null,
      fieldSelected: true
    })
    return renderToStaticMarkup(<InspectorPanel />)
  }

  it('득점표가 있는 시즌의 Field 인스펙터에 경기 구역이 한 번 있다', () => {
    const html = inspector()
    expect(html.split('data-field-match="alliance"')).toHaveLength(2)
    expect(html).toContain(ko.field.inspector.match.title)
  })

  it('득점표가 없는 시즌이면 Field 인스펙터에 경기 구역이 없다', () => {
    vi.mocked(seasonHasScoring).mockReturnValue(false)
    expect(inspector()).not.toContain('data-field-match')
  })
})
