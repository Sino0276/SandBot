import i18n from 'i18next'
import { renderToStaticMarkup } from 'react-dom/server'
import { initReactI18next } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { OpModeInfo } from '../../../../shared/play'
import en from '../../i18n/locales/en'
import ko from '../../i18n/locales/ko'
import { useProjectStore } from '../../project/projectStore'
import { clockAt, scoreOf } from '../matchTestkit'
import { EMPTY_MATCH, initialMatch, type MatchData } from '../matchState'
import { EMPTY_REGISTERED_LIST, newRun, usePlayStore, type PlayRun } from '../playStore'
import MatchBadge from './MatchBadge'
import PlayControls from './PlayControls'

// 툴바의 경기 단계 배지(6d-1, spec-6d1 §6): 시계 옆에 AUTO·전환·TELEOP·종료·판정 중을 보이고, 기존 시계 글자는 그대로다
// (renderToStaticMarkup, DOM 없음)

// renderToStaticMarkup은 zustand의 서버 스냅숏(처음 상태 객체)을 읽는다. 그 객체에도 같은 값을 넣고 끝나면 되돌린다.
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

const REQUEST = { alliance: 'red', scoring: true, stopTeleopAtEnd: false } as const

function match(patch: Partial<MatchData>): MatchData {
  return {
    ...initialMatch({ runId: 'r', season: 'biobuzz', request: REQUEST, flavor: 'Autonomous' }),
    ...patch
  }
}

const AUTO: OpModeInfo = {
  className: 'org.firstinspires.ftc.teamcode.RedAuto',
  path: 'src/main/java/org/firstinspires/ftc/teamcode/RedAuto.java',
  line: 3,
  flavor: 'Autonomous',
  name: 'Red Auto',
  group: '',
  preselectTeleOp: ''
}

function withRunningAuto(): void {
  setStore(useProjectStore, { root: '/p', busy: false })
  const run: PlayRun = {
    ...newRun({
      runId: 'r',
      root: '/p',
      opMode: AUTO,
      robotId: null,
      configPath: null,
      speed: 1,
      paused: false
    }),
    accepted: true,
    phase: 'running',
    status: { tNanos: 12e9, paused: false, speed: 1, realtime: 0, startedNanos: 2e9 }
  }
  setStore(usePlayStore, {
    opModeList: {
      root: '/p',
      status: 'ready',
      opModes: [AUTO],
      registrars: [],
      registered: EMPTY_REGISTERED_LIST,
      truncated: false,
      hasTeamCode: true,
      detail: ''
    },
    selectedClass: AUTO.className,
    run,
    paused: false
  })
}

const badge = (html: string): string | null =>
  html.match(/<span class="play-match-badge[^"]*"[^>]*>[^<]*<\/span>/)?.[0] ?? null

describe('경기 단계 배지', () => {
  it('경기 데이터가 없으면 아무것도 그리지 않는다', () => {
    setStore(usePlayStore, { match: EMPTY_MATCH })
    expect(renderToStaticMarkup(<MatchBadge />)).toBe('')
  })

  it('START 전(pre)에도 그리지 않는다', () => {
    setStore(usePlayStore, { match: match({ clock: clockAt('pre', 0), score: scoreOf() }) })
    expect(renderToStaticMarkup(<MatchBadge />)).toBe('')
  })

  it('단계마다 글자와 모양 이름을 보인다: AUTO·전환·TELEOP·종료', () => {
    const expected = [
      ['auto', 'AUTO'],
      ['transition', '전환'],
      ['teleop', 'TELEOP'],
      ['ended', '종료']
    ] as const
    for (const [phase, text] of expected) {
      setStore(usePlayStore, { match: match({ clock: clockAt(phase, 5), score: scoreOf() }) })
      const html = renderToStaticMarkup(<MatchBadge />)
      expect(html).toContain(`>${text}</span>`)
      expect(html).toContain(`play-match-badge is-${phase}`)
      expect(html).toContain(`data-match-badge="${phase}"`)
      expect(html).toContain('role="status"')
      expect(html).toContain(`title="${ko.match.badgeTooltip}"`)
    }
  })

  it('STOP 뒤 정지 대기 중에는 "판정 중"이고 설명을 도움말로 단다', () => {
    setStore(usePlayStore, {
      match: match({ clock: clockAt('ended', 125), score: scoreOf(), judging: true })
    })
    const html = renderToStaticMarkup(<MatchBadge />)
    expect(html).toContain('>판정 중</span>')
    expect(html).toContain('play-match-badge is-judging')
    expect(html).toContain(`title="${ko.match.judgingTooltip}"`)
  })

  it('영어로 바꾸면 영어 글자다', async () => {
    await i18n.changeLanguage('en')
    setStore(usePlayStore, { match: match({ clock: clockAt('transition', 31), score: scoreOf() }) })
    expect(renderToStaticMarkup(<MatchBadge />)).toContain(`>${en.match.phase.transition}</span>`)
    setStore(usePlayStore, {
      match: match({ clock: clockAt('ended', 125), score: scoreOf(), judging: true })
    })
    expect(renderToStaticMarkup(<MatchBadge />)).toContain(`>${en.match.judgingBadge}</span>`)
  })
})

describe('툴바(PlayControls)의 시계와 배지', () => {
  const clockText = (html: string): string => {
    const found = html.match(/<span class="play-clock[^"]*"[^>]*>([^<]*)<\/span>/)
    expect(found).not.toBeNull()
    return found![1]
  }
  const clockTag = (html: string): string => html.match(/<span class="play-clock[^>]*>/)![0]

  it('배지는 시계 바로 옆에 붙고 기존 시계의 글자·도움말·속성은 그대로다', () => {
    withRunningAuto()
    const without = renderToStaticMarkup(<PlayControls />)
    expect(badge(without)).toBeNull()
    // Autonomous는 30초에서 거꾸로 센다(기존 시계 글자)
    expect(clockText(without)).toBe('00:28.000')

    setStore(usePlayStore, { match: match({ clock: clockAt('auto', 10), score: scoreOf() }) })
    const withBadge = renderToStaticMarkup(<PlayControls />)
    expect(clockText(withBadge)).toBe(clockText(without))
    expect(clockTag(withBadge)).toBe(clockTag(without))
    expect(badge(withBadge)).toContain('>AUTO</span>')
    // 시계 다음이 배지다
    expect(withBadge.indexOf('play-clock')).toBeLessThan(withBadge.indexOf('play-match-badge'))
    expect(withBadge).toMatch(/<\/span><span class="play-match-badge is-auto"/)
    // 배지를 빼면 나머지 마크업은 바뀌지 않는다
    expect(withBadge.replace(badge(withBadge)!, '')).toBe(without)
  })

  it('경기 데이터가 없는 실행(득점표 없는 시즌)은 툴바가 예전과 같다', () => {
    withRunningAuto()
    setStore(usePlayStore, { match: EMPTY_MATCH })
    expect(badge(renderToStaticMarkup(<PlayControls />))).toBeNull()
  })

  it('판정 중에도 시계 글자는 그대로이고 배지만 "판정 중"으로 바뀐다', () => {
    withRunningAuto()
    const without = renderToStaticMarkup(<PlayControls />)
    setStore(usePlayStore, {
      match: match({ clock: clockAt('ended', 31), score: scoreOf(), judging: true })
    })
    const html = renderToStaticMarkup(<PlayControls />)
    expect(clockText(html)).toBe(clockText(without))
    expect(badge(html)).toContain('>판정 중</span>')
  })
})
