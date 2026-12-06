import i18n from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { initReactI18next } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  driveMatchRun,
  RUN_ID,
  tipWorld,
  type MatchRunResult
} from '../../../main/sidecar/matchSessionKit'
import type { OpModeInfo, PlayEvent, PlayMatchOptions } from '../../../shared/play'
import type { MatchScore } from '../../../shared/sim/match/types'
import en from '../i18n/locales/en'
import ko from '../i18n/locales/ko'
import { entryHeadline } from './consoleModel'
import { formatMatchTime } from './matchModel'
import { EMPTY_MATCH, initialMatch, matchBadgeKey } from './matchState'
import { DEFAULT_CONSOLE_PREFS, DEFAULT_PLAY_SETTINGS } from './playSettings'
import { applyPlayEvent, EMPTY_OPMODE_LIST, newRun, usePlayStore, type PlayData } from './playStore'
import { runFieldOf } from './worldSpec'
import MatchBadge from './ui/MatchBadge'
import MatchView from './ui/MatchView'

// 6d-1 통합 I3(spec-6d1 §8.7): 진짜 세션이 낸 PlayEvent(I2와 같은 실행, JSON을 한 번 왕복해 IPC를 흉내 냄)를 playStore의
// applyPlayEvent에 차례로 먹이고, 경기 탭·툴바 배지·Console 항목이 화면에 내는 값이 관측기의 점수·시계와 같은지 본다.
// 정지 대기(판정 중)가 final 이벤트나 finished에서 끝나는지, finished 뒤에 오는 이벤트를 설계대로만 받는지도 본다.

const ON: PlayMatchOptions = { alliance: 'red', scoring: true, stopTeleopAtEnd: false }
const TELEOP: OpModeInfo = {
  className: 'org.firstinspires.ftc.teamcode.Drive',
  path: 'src/main/java/org/firstinspires/ftc/teamcode/Drive.java',
  line: 7,
  flavor: 'TeleOp',
  name: 'Drive',
  group: '',
  preselectTeleOp: ''
}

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

// ---- 진짜 실행의 이벤트 ----

// IPC는 JSON이다: 메인이 낸 값을 JSON으로 한 번 왕복한 것이 렌더러가 받는 값이다
const wire = (events: readonly PlayEvent[]): PlayEvent[] =>
  events.map((event) => JSON.parse(JSON.stringify(event)) as PlayEvent)

function realRun(
  runTicks: number,
  tamper?: Parameters<typeof driveMatchRun>[0]['tamper']
): { run: MatchRunResult; events: PlayEvent[] } {
  const { world, spec } = tipWorld()
  const run = driveMatchRun({ world, spec, match: ON, runTicks, ...(tamper ? { tamper } : {}) })
  return { run, events: wire(run.events) }
}

// 처음 상태: INIT이 만든 빈 경기 조각과 그 실행(시즌 BIOBUZZ)
function initial(): PlayData {
  const field = runFieldOf({ season: 'biobuzz' }, { red: 'start', blue: 'start' })
  return {
    opModeList: EMPTY_OPMODE_LIST,
    selectedClass: null,
    run: newRun({
      runId: RUN_ID,
      root: '/proj',
      opMode: TELEOP,
      robotId: null,
      configPath: null,
      speed: 1,
      paused: false,
      field
    }),
    paused: false,
    entries: [],
    selectedEntryId: null,
    consoleQuery: '',
    consolePrefs: DEFAULT_CONSOLE_PREFS,
    settings: DEFAULT_PLAY_SETTINGS,
    gamepads: [null, null],
    dockTab: 'console',
    simPose: null,
    ghostPose: null,
    simGame: null,
    ghostGame: null,
    lastRunElements: null,
    dash: null,
    dashOverlay: null,
    dashConfig: null,
    match: initialMatch({ runId: RUN_ID, season: 'biobuzz', request: ON, flavor: 'TeleOp' })
  }
}

const feed = (state: PlayData, event: PlayEvent): PlayData => ({
  ...state,
  ...applyPlayEvent(state, event)
})
const feedAll = (state: PlayData, events: readonly PlayEvent[]): PlayData =>
  events.reduce(feed, state)

type MatchEventOf = Extract<PlayEvent, { type: 'match' }>
const isMatch = (event: PlayEvent): event is MatchEventOf => event.type === 'match'

// ---- 화면 ----

function show(state: PlayData): void {
  setStore(usePlayStore, { match: state.match, run: state.run, settings: state.settings })
}
const view = (state: PlayData): string => {
  show(state)
  return renderToStaticMarkup(createElement(MatchView))
}
const badge = (state: PlayData): string => {
  show(state)
  return renderToStaticMarkup(createElement(MatchBadge))
}

// 점수 표 한 칸 `row.alliance`의 점수와 개수(없으면 null)
function cell(html: string, key: string): { points: number; count: number | null } {
  const found = html.match(new RegExp(`data-match-cell="${key}"[^>]*>(.*?)</td>`))
  if (!found) throw new Error(`cell ${key} not found`)
  const points = found[1].match(/<span class="match-points">(-?\d+)<\/span>/)
  const count = found[1].match(/<span class="match-count">[^<]*?(\d+)[^<]*<\/span>/)
  if (!points) throw new Error(`points ${key}: ${found[1]}`)
  return { points: Number(points[1]), count: count ? Number(count[1]) : null }
}

// 표의 모든 칸이 관측기의 점수 항목과 같다
function expectTableEquals(html: string, score: MatchScore): void {
  for (const alliance of ['red', 'blue'] as const) {
    const own = score[alliance]
    expect(cell(html, `leave.${alliance}`).points, `leave.${alliance}`).toBe(own.leave)
    expect(cell(html, `park.${alliance}`).points, `park.${alliance}`).toBe(own.park)
    expect(cell(html, `tip.${alliance}`), `tip.${alliance}`).toEqual({
      points: own.tipPoints,
      count: own.tipsAuto + own.tipsTeleop
    })
    expect(cell(html, `cell.${alliance}`), `cell.${alliance}`).toEqual({
      points: own.cellPoints,
      count: own.cellCount
    })
    expect(cell(html, `flower.${alliance}`).points, `flower.${alliance}`).toBe(own.flowerPoints)
    expect(cell(html, `bottomNectar.${alliance}`), `bottomNectar.${alliance}`).toEqual({
      points: own.bottomNectarPoints,
      count: own.bottomNectar
    })
    expect(cell(html, `garden.${alliance}`), `garden.${alliance}`).toEqual({
      points: own.gardenPoints,
      count: own.gardenCount
    })
    expect(cell(html, `foul.${alliance}`).points, `foul.${alliance}`).toBe(own.foulPoints)
    expect(cell(html, `total.${alliance}`).points, `total.${alliance}`).toBe(own.total)
  }
}

describe('I3: 진짜 세션의 match 이벤트 → playStore → 화면', () => {
  it('끝난 실행: 경기 탭의 모든 숫자가 관측기의 마지막 점수·시계와 같다', () => {
    const { run, events } = realRun(800)
    const state = feedAll(initial(), events)
    const observer = run.observer!
    expect(state.match.final).toBe(true)
    expect(state.match.judging).toBe(false)
    expect(state.run!.phase).toBe('finished')
    // 스토어가 받은 점수·시계는 관측기의 것(JSON 왕복 뒤에도)
    expect(state.match.score).toEqual(JSON.parse(JSON.stringify(observer.score())))
    expect(state.match.clock).toEqual(JSON.parse(JSON.stringify(observer.clock())))
    const html = view(state)
    expect(html).toContain('data-match-view="data"')
    expectTableEquals(html, observer.score())
    expect(html).toContain(`data-match-phase="ended"`)
    expect(html).toContain(formatMatchTime(observer.clock().seconds))
    expect(html).not.toContain('match-judging')
    expect(html).toContain('match-final-tag')
    // 상대에게 준 점수: 빨강 로봇의 반칙 20점을 파랑이 받았다
    expect(html).toMatch(/data-match="given"[^>]*>[^<]*20/)
    // 사건 목록: TIP·G410 반칙·최종이 시간 순서로(단계 알림은 뺀다)
    const items = [...html.matchAll(/<li class="match-event is-(\w+) is-(\w+)">/g)].map((m) => m[1])
    expect(items).toEqual(['foul', 'tip', 'final'])
  }, 60_000)

  it('시계 글자는 마지막 이벤트의 시계다(정지 대기가 STOP 시각 뒤로 흘러도 시계는 STOP 틱에서 멈춘 값이다)', () => {
    const { run, events } = realRun(300)
    const state = feedAll(initial(), events)
    const matches = events.filter(isMatch)
    const last = matches.at(-1)!
    expect(last.final).toBe(true)
    expect(state.match.clock).toEqual(last.clock)
    // 6d-1 리뷰 수정(공유): 관측기 clock()은 STOP 틱에서 멈춘다. 정지 대기 중(judging)과 final의 시계가 같다
    const firstJudging = matches.find((e) => e.judging === true)!
    expect(last.clock.seconds).toBeGreaterThan(1)
    expect(last.clock.seconds).toBe(firstJudging.clock.seconds)
    expect(view(state)).toContain(formatMatchTime(run.observer!.clock().seconds))
  }, 60_000)

  it('툴바 배지: 빈 값 → TELEOP → 판정 중 → 종료, 단계가 바뀔 때만 키가 바뀐다', () => {
    const { events } = realRun(300)
    let state = initial()
    const keys: string[] = []
    let rendered = ''
    for (const event of events) {
      state = feed(state, event)
      const key = matchBadgeKey(state.match)
      if (key !== keys[keys.length - 1]) {
        keys.push(key)
        // 평평한 선택자가 낸 키와 화면에 그려진 배지가 같다
        rendered = badge(state)
        if (key === '') expect(rendered).toBe('')
        else expect(rendered).toContain(`data-match-badge="${key}"`)
      }
    }
    expect(keys).toEqual(['', 'teleop', 'judging', 'ended'])
    expect(badge(state)).toContain('>종료</span>')
    expect(badge(state)).not.toContain('판정 중')
  }, 60_000)

  it('판정 중: STOP 이후 final 전까지 judging이고 final에서 끝난다(탭의 판정 중 표시도 같다)', () => {
    const { events } = realRun(300)
    let state = initial()
    const judging: boolean[] = []
    for (const event of events) {
      state = feed(state, event)
      if (isMatch(event)) {
        judging.push(state.match.judging)
        // 이벤트가 알린 judging과 스토어가 같다(final이면 false)
        expect(state.match.judging).toBe(event.judging === true && event.final !== true)
        if (state.match.judging) expect(view(state)).toContain('match-judging')
      }
    }
    expect(judging).toContain(true)
    expect(judging[judging.length - 1]).toBe(false)
    // judging은 한 번 켜지면 final까지 이어서 켜져 있다(중간에 꺼졌다 켜지지 않는다)
    const firstOn = judging.indexOf(true)
    expect(judging.slice(firstOn, -1).every(Boolean)).toBe(true)
  }, 60_000)

  it('Console: 반칙 → TIP → 최종이 한 번씩, 이 순서로 쌓이고 글자가 점수와 같다', () => {
    const { run, events } = realRun(800)
    const state = feedAll(initial(), events)
    const matchBodies = state.entries.filter(
      (body) => body.type === 'matchFoul' || body.type === 'matchTip' || body.type === 'matchFinal'
    )
    expect(matchBodies.map((body) => body.type)).toEqual(['matchFoul', 'matchTip', 'matchFinal'])
    const t = i18n.t.bind(i18n)
    const final = matchBodies[2]
    expect(final.type === 'matchFinal' && final.score).toEqual(
      JSON.parse(JSON.stringify(run.observer!.score()))
    )
    const finalText = entryHeadline(final, t as never)
    const score = run.observer!.score()
    expect(finalText).toContain(String(score.red.total))
    expect(finalText).toContain(String(score.blue.total))
    // 반칙·TIP 글자는 FLOWER 이름·HIVE 이름·점수를 담는다
    const foulText = entryHeadline(matchBodies[0], t as never)
    expect(foulText).toContain('G410')
    expect(foulText).toContain('20')
    // 진짜 관측기의 사건 params.color가 "빨강/파랑 NECTAR"로 번역된다(공 번호는 쓰지 않는다)
    const foulEvent = events
      .filter(isMatch)
      .flatMap((e) => e.events)
      .find((e) => e.kind === 'foul')!
    const color = (foulEvent as { params: Record<string, string> }).params.color
    expect(['red', 'blue']).toContain(color)
    expect(foulText).toContain(color === 'red' ? '빨강 NECTAR' : '파랑 NECTAR')
    const tipText = entryHeadline(matchBodies[1], t as never)
    expect(tipText).toContain('20')
  }, 60_000)

  it('실행이 같은 이벤트를 한 번씩만 받았다: 세션의 사건이 스토어 목록에 중복 없이 들어간다', () => {
    const { events } = realRun(800)
    const state = feedAll(initial(), events)
    const sent = events.filter(isMatch).flatMap((event) => event.events)
    expect(state.match.events).toHaveLength(sent.length)
    expect(state.match.events).toEqual(sent)
    const tips = state.match.events.filter((e) => e.kind === 'tip')
    expect(tips).toHaveLength(1)
  }, 60_000)
})

describe('I3: finished 뒤의 이벤트는 설계대로만 받는다', () => {
  it('finished가 final보다 먼저 와도(순서가 바뀌어도) 늦은 final을 받아 최종이 된다', () => {
    const { events } = realRun(300)
    const finishedIndex = events.findIndex((e) => e.type === 'finished')
    const lastMatchIndex = events.length - 1 - [...events].reverse().findIndex(isMatch)
    expect(finishedIndex).toBeGreaterThan(lastMatchIndex)
    // final(마지막 match)을 finished 뒤로 옮긴다
    const reordered = [...events]
    const [final] = reordered.splice(lastMatchIndex, 1)
    reordered.splice(reordered.findIndex((e) => e.type === 'finished') + 1, 0, final)
    let state = feedAll(initial(), reordered.slice(0, reordered.indexOf(final)))
    expect(state.run!.phase).toBe('finished')
    expect(state.match.final).toBe(false)
    // 실행이 끝났으므로 마지막 이벤트가 늦어도 "판정 중"은 이미 끝났다(final이 영영 오지 않아도 고착하지 않는다)
    expect(state.match.judging).toBe(false)
    state = feed(state, final)
    expect(state.match.final).toBe(true)
    expect(state.match.judging).toBe(false)
    expect(state.match.score).toEqual((final as MatchEventOf).score)
  }, 60_000)

  it('final 뒤의 match 이벤트는(finished 전이든 뒤든) 받지 않는다: 점수·사건·Console이 그대로다', () => {
    const { events } = realRun(300)
    const state = feedAll(initial(), events)
    const last = events.filter(isMatch).at(-1)!
    const late: PlayEvent = {
      ...last,
      final: undefined,
      judging: undefined,
      tNanos: last.tNanos + 1_000_000,
      score: { ...last.score, red: { ...last.score.red, total: last.score.red.total + 99 } },
      events: [{ kind: 'phase', tNanos: last.tNanos + 1_000_000, phase: 'ended' }]
    }
    expect(applyPlayEvent(state, late)).toEqual({})
    const again = feed(state, late)
    expect(again.match).toBe(state.match)
    expect(again.entries).toBe(state.entries)
    // 같은 final을 한 번 더 받아도 그렇다(두 번 세지 않는다)
    expect(applyPlayEvent(state, last)).toEqual({})
  }, 60_000)

  it('떼어 놓은 실행(detached)과 다른 실행(runId)의 match 이벤트는 받지 않는다', () => {
    const { events } = realRun(300)
    const first = events.filter(isMatch)[0]
    const base = initial()
    expect(applyPlayEvent({ ...base, run: { ...base.run!, detached: true } }, first)).toEqual({})
    expect(applyPlayEvent(base, { ...first, runId: 'old' })).toEqual({})
    expect(applyPlayEvent({ ...base, run: null }, first)).toEqual({})
  }, 60_000)

  it('JSON이 NaN·Infinity를 null로 바꾼 이벤트는 받지 않는다(화면이 깨진 값으로 그리지 않는다)', () => {
    const { events } = realRun(300)
    const base = feedAll(initial(), events.slice(0, events.findIndex(isMatch) + 1))
    const next = events.filter(isMatch)[1]
    const broken = JSON.parse(
      JSON.stringify({ ...next, score: { ...next.score, red: { ...next.score.red, total: NaN } } })
    ) as PlayEvent
    expect((broken as MatchEventOf).score.red.total).toBeNull()
    expect(applyPlayEvent(base, broken)).toEqual({})
    const brokenClock = JSON.parse(
      JSON.stringify({ ...next, clock: { ...next.clock, seconds: Infinity } })
    ) as PlayEvent
    expect(applyPlayEvent(base, brokenClock)).toEqual({})
  }, 60_000)
})

describe('I3: 관측기가 없는 실행', () => {
  it('match 이벤트가 하나도 없으면 경기 탭은 빈 상태이고 배지도 없다(예전 화면과 같다)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, runTicks: 100 })
    const state = feedAll(
      {
        ...initial(),
        match: initialMatch({ runId: RUN_ID, season: 'biobuzz', request: null, flavor: 'TeleOp' })
      },
      wire(run.events)
    )
    expect(state.match.clock).toBeNull()
    expect(state.match.score).toBeNull()
    expect(state.match.final).toBe(false)
    expect(view(state)).toContain('data-match-view="empty"')
    expect(badge(state)).toBe('')
    expect(state.entries.some((e) => e.type.startsWith('match'))).toBe(false)
  }, 60_000)

  it('EMPTY_MATCH로 시작한 스토어에 첫 match 이벤트가 오면 그 실행의 조각을 새로 만든다', () => {
    const { events } = realRun(300)
    const state = feedAll({ ...initial(), match: EMPTY_MATCH }, events)
    expect(state.match.runId).toBe(RUN_ID)
    expect(state.match.final).toBe(true)
  }, 60_000)
})

describe('I3: 관측기가 final 없이 끝나는 경로', () => {
  const throwingFinish: NonNullable<Parameters<typeof driveMatchRun>[0]['tamper']> = (m) => ({
    ...m,
    observer: {
      observe: m.observer.observe.bind(m.observer),
      stop: m.observer.stop.bind(m.observer),
      clock: m.observer.clock.bind(m.observer),
      score: m.observer.score.bind(m.observer),
      drainEvents: m.observer.drainEvents.bind(m.observer),
      finish: () => {
        throw new Error('boom')
      }
    }
  })

  it('finish가 던지면 final이 오지 않고 worldError 안내와 finished로 끝난다(이벤트 모양)', () => {
    const { events } = realRun(300, throwingFinish)
    expect(events.filter(isMatch).some((e) => e.final === true)).toBe(false)
    expect(events.filter(isMatch).at(-1)!.judging).toBe(true)
    expect(events.at(-1)!.type).toBe('finished')
    const state = feedAll(initial(), events)
    expect(state.run!.phase).toBe('finished')
    expect(state.match.final).toBe(false)
  }, 60_000)

  // 관측기가 finish에서 던지면(메인 session.matchGuard가 broken으로 표시하고 final을 보내지 않음) 또는 final 없이 세션이 끝나면
  // finished(와 그 앞의 phase finished)가 "판정 중"을 끝낸다(playStore.endMatch). final·점수·사건은 그대로다
  it('final 없이 finished가 오면 judging이 꺼진다(final 표시는 없다)', () => {
    const { events } = realRun(300, throwingFinish)
    const state = feedAll(initial(), events)
    expect(state.run!.phase).toBe('finished')
    expect(state.match.judging).toBe(false)
    expect(state.match.final).toBe(false)
    // 점수·시계·사건은 마지막으로 받은 값 그대로다
    const last = events.filter(isMatch).at(-1)!
    expect(state.match.score).toEqual(last.score)
    expect(state.match.clock).toEqual(last.clock)
  }, 60_000)

  it('같은 경로에서 툴바 배지는 끝난 실행에 "판정 중"을 보이지 않고 경기 탭에도 판정 중 표시가 없다', () => {
    const { events } = realRun(300, throwingFinish)
    const state = feedAll(initial(), events)
    expect(badge(state)).not.toContain(ko.match.judgingBadge)
    expect(view(state)).not.toContain('match-judging')
    // 최종 표시도 없다(final이 오지 않았다)
    expect(view(state)).not.toContain('match-final-tag')
  }, 60_000)

  it('phase finished만으로도(finished 이벤트 전에) 판정 중이 끝난다', () => {
    const { events } = realRun(300, throwingFinish)
    const phaseIndex = events.findIndex((e) => e.type === 'phase' && e.phase === 'finished')
    expect(phaseIndex).toBeGreaterThan(0)
    const before = feedAll(initial(), events.slice(0, phaseIndex))
    expect(before.match.judging).toBe(true)
    const after = feed(before, events[phaseIndex])
    expect(after.run!.phase).toBe('finished')
    expect(after.match.judging).toBe(false)
  }, 60_000)
})
