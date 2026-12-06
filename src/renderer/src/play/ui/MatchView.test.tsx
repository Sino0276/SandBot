import i18n from 'i18next'
import { renderToStaticMarkup } from 'react-dom/server'
import { initReactI18next } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { OpModeFlavor, PlayMatchOptions } from '../../../../shared/play'
import en from '../../i18n/locales/en'
import ko from '../../i18n/locales/ko'
import {
  clockAt,
  finalEvent,
  foulEvent,
  phaseEvent,
  ruleEvent,
  scoreOf,
  tipEvent
} from '../matchTestkit'
import { EMPTY_MATCH, initialMatch, type MatchData } from '../matchState'
import { DEFAULT_PLAY_SETTINGS } from '../playSettings'
import { usePlayStore } from '../playStore'
import MatchView from './MatchView'

// 경기 탭(6d-1, spec-6d1 §6): 단계·시계 줄, 예상 점수 표, 상대에게 준 점수, Autonomous 안내, 사건 목록, 빈 상태
// (renderToStaticMarkup, DOM 없음)

// renderToStaticMarkup은 zustand의 서버 스냅숏(처음 상태 객체)을 읽는다. 그 객체에도 같은 값을 넣고 끝나면 되돌린다.
const initial = usePlayStore.getInitialState()
const saved = { ...initial }

afterEach(async () => {
  Object.assign(initial, saved)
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

const request = (patch: Partial<PlayMatchOptions> = {}): PlayMatchOptions => ({
  alliance: 'red',
  scoring: true,
  stopTeleopAtEnd: false,
  ...patch
})

function show(
  patch: Partial<MatchData> = {},
  options: { flavor?: OpModeFlavor; request?: PlayMatchOptions | null } = {}
): string {
  const base = initialMatch({
    runId: 'r1',
    season: 'biobuzz',
    request: options.request === undefined ? request() : options.request,
    flavor: options.flavor ?? 'TeleOp'
  })
  Object.assign(initial, {
    match: { ...base, ...patch },
    settings: DEFAULT_PLAY_SETTINGS
  })
  return renderToStaticMarkup(<MatchView />)
}

const SCORE = scoreOf(
  {
    leave: 3,
    park: 5,
    tipsAuto: 0,
    tipsTeleop: 2,
    tipPoints: 30,
    cellCount: 2,
    cellPoints: 6,
    flowersOwned: 1,
    flowerCount: 4,
    flowerPoints: 8,
    bottomNectar: 1,
    bottomNectarPoints: 4,
    gardenCount: 3,
    gardenPoints: 3,
    foulPoints: 5,
    total: 64
  },
  { foulPoints: 40, total: 51 }
)

// 정적 마크업은 글자의 &·<·>·"·'를 바꿔 쓴다(React가 하는 것과 같게)
const esc = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')

const cell = (html: string, key: string): string => {
  const match = html.match(new RegExp(`<td[^>]*data-match-cell="${key}"[^>]*>(.*?)</td>`))
  expect(match, key).not.toBeNull()
  return match![1]
}

describe('경기 탭 빈 상태', () => {
  it('아직 실행하지 않았으면 안내와 도움말만 보인다', () => {
    Object.assign(initial, { match: EMPTY_MATCH })
    const html = renderToStaticMarkup(<MatchView />)
    expect(html).toContain('data-match-view="empty"')
    expect(html).toContain(ko.match.empty.noRun)
    expect(html).toContain(esc(ko.match.help))
    expect(html).not.toContain('<table')
  })

  it('이유마다 다른 글자: 점수를 세지 않은 실행·꺼 둔 실행·첫 값을 기다리는 중', () => {
    expect(show({}, { request: null })).toContain(ko.match.empty.unavailable)
    expect(show({}, { request: request({ scoring: false }) })).toContain(ko.match.empty.off)
    const waiting = show()
    expect(waiting).toContain(ko.match.empty.waiting)
    expect(waiting).toContain('data-match-view="empty"')
  })

  it('시계만 있고 점수가 없으면(받다 만 상태) 데이터 표를 그리지 않는다', () => {
    expect(show({ clock: clockAt('teleop', 3), score: null })).toContain('data-match-view="empty"')
  })
})

describe('경기 탭 데이터', () => {
  // i18n이 준비된 뒤에 그린다(위 beforeAll이 먼저 돈다)
  let html = ''
  beforeAll(() => {
    html = show({
      clock: clockAt('teleop', 61.4, { periodRemaining: 58.6, finalMinute: true }),
      score: SCORE,
      events: [
        phaseEvent('teleop', 0),
        tipEvent({ seconds: 61.9, hive: 'red', points: 15 }),
        foulEvent({ seconds: 75.25 }),
        ruleEvent({ seconds: 80 })
      ]
    })
  })

  it('경기 단계, START 뒤 시간(m:ss.s), 구간 남은 시간, 마지막 1분을 보인다', () => {
    expect(html).toContain('data-match-view="data"')
    expect(html).toContain('data-match-phase="teleop"')
    expect(html).toContain('>TELEOP<')
    expect(html).toMatch(/role="timer"[^>]*>1:01\.4</)
    expect(html).toContain('이 구간 남은 시간 0:58.6')
    expect(html).toContain(ko.match.finalMinute)
    expect(html).not.toContain('class="match-final-tag"')
    expect(html).not.toContain(ko.match.judgingBadge)
  })

  it('점수 표는 아홉 행(LEAVE·PARK·HIVE TIP·CELL·FLOWER·Bottom NECTAR·GARDEN·받은 페널티·합계)이고 빨강·파랑 칸이 있다', () => {
    const rows = [...html.matchAll(/data-match-row="(\w+)"/g)].map((m) => m[1])
    expect(rows).toEqual([
      'leave',
      'park',
      'tip',
      'cell',
      'flower',
      'bottomNectar',
      'garden',
      'foul',
      'total'
    ])
    for (const label of ['LEAVE', 'PARK', 'HIVE TIP', 'CELL', 'FLOWER', 'Bottom NECTAR', 'GARDEN'])
      expect(html).toContain(`>${label}<`)
    expect(html).toContain(`>${ko.match.rows.foul}<`)
    expect(html).toContain(`>${ko.match.rows.total}<`)
    expect(html).toContain('aria-label="예상 점수"')
  })

  it('칸마다 점수와 개수를 보인다(TIP은 AUTO+TELEOP 횟수, FLOWER는 소유·공 수)', () => {
    expect(cell(html, 'leave.red')).toBe('<span class="match-points">3</span>')
    expect(cell(html, 'tip.red')).toContain('×2')
    expect(cell(html, 'tip.red')).toContain('>30<')
    expect(cell(html, 'cell.red')).toContain('×2')
    expect(cell(html, 'flower.red')).toContain('소유 1 · 공 4')
    expect(cell(html, 'flower.red')).toContain('>8<')
    expect(cell(html, 'bottomNectar.red')).toContain('×1')
    expect(cell(html, 'garden.red')).toContain('×3')
    expect(cell(html, 'total.red')).toBe('<span class="match-points">64</span>')
    expect(cell(html, 'total.blue')).toBe('<span class="match-points">51</span>')
    expect(cell(html, 'foul.blue')).toBe('<span class="match-points">40</span>')
  })

  it('로봇의 얼라이언스(빨강) 열을 강조하고 머리글에 aria-current와 "내 로봇"을 둔다', () => {
    expect(cell(html, 'total.red')).toBeDefined()
    expect(html).toMatch(/<td class="match-cell is-mine" data-match-cell="total\.red"/)
    expect(html).toMatch(/<td class="match-cell" data-match-cell="total\.blue"/)
    expect(html).toMatch(/aria-current="true"[^>]*>빨강<span class="match-mine">내 로봇<\/span>/)
    expect(html.match(/aria-current/g)).toHaveLength(1)
  })

  it('파랑 로봇이면 파랑 열을 강조한다', () => {
    const blue = show(
      { clock: clockAt('teleop', 5), score: SCORE },
      { request: request({ alliance: 'blue' }) }
    )
    expect(blue).toMatch(/<td class="match-cell is-mine" data-match-cell="total\.blue"/)
    expect(blue).toMatch(/<td class="match-cell" data-match-cell="total\.red"/)
  })

  it('요청을 보내지 않은 실행의 값이 없으면 지금 설정의 얼라이언스를 강조한다', () => {
    Object.assign(initial, {
      match: {
        ...initialMatch({ runId: 'r1', season: 'biobuzz', request: null, flavor: 'TeleOp' }),
        clock: clockAt('teleop', 1),
        score: SCORE
      },
      settings: { ...DEFAULT_PLAY_SETTINGS, alliance: 'blue' }
    })
    expect(renderToStaticMarkup(<MatchView />)).toMatch(
      /<td class="match-cell is-mine" data-match-cell="total\.blue"/
    )
  })

  it('"상대에게 준 점수"는 상대 얼라이언스의 받은 페널티를 따로 보인다(내 합계와 섞지 않는다)', () => {
    expect(html).toContain('data-match="given"')
    expect(html).toContain('이 로봇이 낸 위반으로 파랑 얼라이언스가 받은 점수: 40점')
    expect(html).toContain(esc(ko.match.givenHint))
  })

  it('사건 목록은 START 뒤 시간과 글자를 순서대로 보이고 단계 알림은 뺀다', () => {
    const times = [...html.matchAll(/class="match-event-time">([^<]*)</g)].map((m) => m[1])
    expect(times).toEqual(['1:01.9', '1:15.2', '1:20.0'])
    expect(html).toContain('match-event is-tip is-info')
    expect(html).toContain('match-event is-foul is-warning')
    expect(html).toContain('match-event is-rule is-warning')
    expect(html).toContain('G410 (예상)')
    // G410의 FLOWER 이름(구조물 11)이 번역된다
    expect(html).toContain('FLOWER의 득점 부피')
    expect(html).not.toContain('data-match="noEvents"')
  })

  it('사건이 없으면 안내 한 줄이고, 도움말은 늘 보인다', () => {
    const none = show({ clock: clockAt('teleop', 2), score: scoreOf() })
    expect(none).toContain('data-match="noEvents"')
    expect(none).toContain(esc(ko.match.noEvents))
    expect(none).toContain(esc(ko.match.help))
  })

  it('TeleOp 실행에는 Autonomous 안내와 흐린 행이 없다', () => {
    expect(html).not.toContain('data-match="autonomousNote"')
    expect(html).not.toContain('is-teleop-only')
  })
})

describe('Autonomous 실행', () => {
  let html = ''
  beforeAll(() => {
    html = show(
      { clock: clockAt('auto', 12), score: scoreOf({ leave: 3, total: 3 }) },
      { flavor: 'Autonomous' }
    )
  })

  it('CELL·FLOWER·Bottom NECTAR·GARDEN은 TELEOP 열에만 점수가 있다는 안내와 흐린 행', () => {
    expect(html).toContain('data-match="autonomousNote"')
    expect(html).toContain(esc(ko.match.autonomousNote))
    const dim = [...html.matchAll(/<tr class="is-teleop-only" data-match-row="(\w+)"/g)].map(
      (m) => m[1]
    )
    expect(dim).toEqual(['cell', 'flower', 'bottomNectar', 'garden'])
    expect(html).toContain('data-match-phase="auto"')
    expect(html).toContain('>AUTO<')
  })

  it('LEAVE·PARK·HIVE TIP 행은 흐리지 않는다', () => {
    expect(html).not.toMatch(/is-teleop-only"[^>]*data-match-row="(leave|park|tip|foul|total)"/)
  })
})

describe('판정 중과 최종', () => {
  it('STOP 뒤 정지 대기 중에는 판정 중 표시와 설명을 보인다', () => {
    const html = show({ clock: clockAt('ended', 125), score: SCORE, judging: true })
    expect(html).toContain('class="match-judging"')
    expect(html).toContain(esc(ko.match.judgingHint))
    expect(html).not.toContain('class="match-final-tag"')
  })

  it('마지막 평가를 받으면 "최종" 표시이고 판정 중은 사라진다', () => {
    const html = show({
      clock: clockAt('ended', 128),
      score: SCORE,
      final: true,
      events: [finalEvent(SCORE)]
    })
    expect(html).toContain('class="match-final-tag"')
    expect(html).not.toContain('class="match-judging"')
    expect(html).toContain('경기 끝 — 예상 점수: 빨강 64 · 파랑 51')
  })
})

describe('영어와 긴 글자', () => {
  it('영어로 바꾸면 같은 구조에 영어 글자가 들어간다', async () => {
    await i18n.changeLanguage('en')
    const html = show(
      {
        clock: clockAt('teleop', 61.4, { periodRemaining: 58.6, finalMinute: true }),
        score: SCORE,
        events: [tipEvent(), foulEvent(), finalEvent(SCORE)]
      },
      { flavor: 'Autonomous' }
    )
    expect(html).toContain(en.match.estimated)
    expect(html).toContain(esc(en.match.autonomousNote))
    expect(html).toContain(esc(en.match.givenHint))
    expect(html).toContain(esc(en.match.help))
    expect(html).toContain(`>${en.match.rows.total}<`)
    expect(html).toContain('Match over')
    expect(html).not.toContain('예상 점수')
    // 영어도 같은 행·칸 구조
    expect([...html.matchAll(/data-match-row="(\w+)"/g)]).toHaveLength(9)
  })

  it('아주 긴 사건 글자도 목록 줄 하나에 그대로 담긴다(줄바꿈은 스타일이 한다)', () => {
    const html = show({
      clock: clockAt('teleop', 70),
      score: SCORE,
      events: [foulEvent({ params: { structure: '11', nectar: 'N'.repeat(300) } })]
    })
    expect(html).toContain('N'.repeat(300))
    expect(html.match(/<li /g)).toHaveLength(1)
  })
})
