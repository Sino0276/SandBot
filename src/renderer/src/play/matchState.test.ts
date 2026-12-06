import { describe, expect, it } from 'vitest'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import {
  AUTO_OPMODE,
  TELEOP_OPMODE,
  clockAt,
  finalEvent,
  foulEvent,
  matchPlayEvent,
  phaseEvent,
  ruleEvent,
  scoreOf,
  tipEvent
} from './matchTestkit'
import {
  EMPTY_MATCH,
  MATCH_EVENT_LIMIT,
  applyMatchEvent,
  initialMatch,
  isMatchClock,
  isMatchScore,
  matchBadgeKey,
  matchEventBody,
  type MatchData,
  type MatchRunInfo
} from './matchState'
import { applyPlayEvent, newRun, usePlayStore, type PlayData } from './playStore'

// 경기 조각(6d-1, spec-6d1 §6): 순수 함수와 playStore의 'match' 이벤트 처리

const RUN: MatchRunInfo = {
  runId: 'r1',
  opMode: { flavor: 'TeleOp' },
  field: { season: 'biobuzz' }
}

const REQUEST = { alliance: 'red', scoring: true, stopTeleopAtEnd: false } as const

function started(patch: Partial<Parameters<typeof initialMatch>[0]> = {}): MatchData {
  return initialMatch({
    runId: 'r1',
    season: 'biobuzz',
    request: REQUEST,
    flavor: 'TeleOp',
    ...patch
  })
}

describe('initialMatch·EMPTY_MATCH', () => {
  it('처음 조각은 비어 있고 얼려 있다(이전 실행의 값이 새지 않는다)', () => {
    expect(Object.isFrozen(EMPTY_MATCH)).toBe(true)
    expect(Object.isFrozen(EMPTY_MATCH.events)).toBe(true)
    expect(EMPTY_MATCH).toMatchObject({
      runId: null,
      request: null,
      clock: null,
      score: null,
      judging: false,
      final: false
    })
    const next = started()
    expect(next).toMatchObject({
      runId: 'r1',
      season: 'biobuzz',
      request: REQUEST,
      flavor: 'TeleOp',
      clock: null,
      score: null,
      events: []
    })
    // 처음 상태 객체를 건드리지 않는다
    expect(EMPTY_MATCH.runId).toBeNull()
  })
})

describe('모양 확인', () => {
  it('경기 시계: 모르는 단계·유한하지 않은 수·빠진 칸은 받지 않는다', () => {
    expect(isMatchClock(clockAt('auto', 3))).toBe(true)
    expect(isMatchClock({ ...clockAt('auto', 3), periodRemaining: null })).toBe(true)
    expect(isMatchClock({ ...clockAt('auto', 3), phase: 'lunch' })).toBe(false)
    expect(isMatchClock({ ...clockAt('auto', 3), seconds: Number.NaN })).toBe(false)
    expect(isMatchClock({ ...clockAt('auto', 3), finalMinute: 'no' })).toBe(false)
    expect(isMatchClock(null)).toBe(false)
    expect(isMatchClock([])).toBe(false)
  })

  it('점수: 두 얼라이언스의 모든 칸이 유한한 수여야 한다', () => {
    expect(isMatchScore(scoreOf())).toBe(true)
    const broken = scoreOf()
    expect(isMatchScore({ red: broken.red })).toBe(false)
    expect(
      isMatchScore({ ...broken, blue: { ...broken.blue, total: Number.POSITIVE_INFINITY } })
    ).toBe(false)
    expect(isMatchScore({ ...broken, red: { ...broken.red, leave: '5' } })).toBe(false)
    const withoutPark: Partial<typeof broken.red> = { ...broken.red }
    delete withoutPark.park
    expect(isMatchScore({ ...broken, red: withoutPark })).toBe(false)
  })
})

describe('matchEventBody', () => {
  const context = { alliance: 'red', season: 'biobuzz' } as const

  it('단계 알림은 Console에 남기지 않는다', () => {
    expect(matchEventBody(phaseEvent('auto'), context)).toBeNull()
  })

  it('tip·foul·rule·final을 번역하지 않은 본문으로 바꾼다', () => {
    expect(matchEventBody(tipEvent({ hive: 'blue', phase: 'auto', points: 10 }), context)).toEqual({
      type: 'matchTip',
      hive: 'blue',
      phase: 'auto',
      points: 10
    })
    expect(matchEventBody(foulEvent(), context)).toEqual({
      type: 'matchFoul',
      rule: 'G410',
      penalty: 'major',
      credit: 'blue',
      points: 20,
      structure: { kind: 'structure', index: 11 },
      nectar: '3',
      season: 'biobuzz'
    })
    expect(matchEventBody(ruleEvent(), context)).toEqual({
      type: 'matchRule',
      rule: 'G407',
      level: 'warning',
      count: '2'
    })
    const score = scoreOf({ total: 7 })
    expect(matchEventBody(finalEvent(score), context)).toEqual({
      type: 'matchFinal',
      score,
      alliance: 'red'
    })
  })

  it('시즌에 없는 구조물 순번·숫자가 아닌 글자는 원래 글자로 둔다(그릴 때 이름을 찾다 멈추지 않게)', () => {
    const count = resolveSeason('biobuzz').structures.length
    const bodyOf = (structure: string | undefined): unknown =>
      (
        matchEventBody(
          foulEvent({ params: structure === undefined ? {} : { structure } }),
          context
        ) as { structure: unknown }
      ).structure
    expect(bodyOf(String(count - 1))).toEqual({ kind: 'structure', index: count - 1 })
    expect(bodyOf(String(count))).toEqual({ kind: 'raw', text: String(count) })
    expect(bodyOf('flower')).toEqual({ kind: 'raw', text: 'flower' })
    expect(bodyOf(undefined)).toEqual({ kind: 'raw', text: '' })
    // 시즌이 없으면('none') 구조물이 없으므로 모두 원래 글자
    expect(
      (
        matchEventBody(foulEvent(), { alliance: null, season: 'none' }) as {
          structure: unknown
        }
      ).structure
    ).toEqual({ kind: 'raw', text: '11' })
  })

  it('빠진 params는 빈 글자이고 로봇의 얼라이언스를 모르면 final도 null을 담는다', () => {
    expect(
      matchEventBody(foulEvent({ params: {} }), { alliance: null, season: 'biobuzz' })
    ).toMatchObject({ nectar: '' })
    expect(matchEventBody(ruleEvent({ params: {} }), context)).toMatchObject({ count: '' })
    expect(matchEventBody(finalEvent(), { alliance: null, season: 'none' })).toMatchObject({
      alliance: null
    })
  })
})

describe('applyMatchEvent', () => {
  it('시계·점수를 바꾸고 사건을 순서대로 덧붙이며 Console 줄은 단계 알림을 뺀다', () => {
    const first = applyMatchEvent(
      started(),
      RUN,
      matchPlayEvent('r1', {
        clock: clockAt('teleop', 61),
        score: scoreOf({ total: 15 }),
        events: [phaseEvent('teleop', 1), tipEvent()]
      })
    )
    expect(first).not.toBeNull()
    expect(first!.match.clock).toEqual(clockAt('teleop', 61))
    expect(first!.match.score!.red.total).toBe(15)
    expect(first!.match.events.map((event) => event.kind)).toEqual(['phase', 'tip'])
    expect(first!.console).toEqual([
      {
        body: matchEventBody(tipEvent(), { alliance: 'red', season: 'biobuzz' }),
        tNanos: 61_000_000_000
      }
    ])
    const second = applyMatchEvent(
      first!.match,
      RUN,
      matchPlayEvent('r1', { events: [foulEvent(), ruleEvent()] })
    )
    expect(second!.match.events.map((event) => event.kind)).toEqual([
      'phase',
      'tip',
      'foul',
      'rule'
    ])
    expect(second!.console.map((line) => line.body.type)).toEqual(['matchFoul', 'matchRule'])
    // 앞 조각은 바뀌지 않는다(불변)
    expect(first!.match.events).toHaveLength(2)
  })

  it('사건이 없으면 사건 배열을 그대로 두고(같은 참조) 시계·점수만 바꾼다', () => {
    const base = started()
    const applied = applyMatchEvent(base, RUN, matchPlayEvent('r1'))
    expect(applied!.match.events).toBe(base.events)
    expect(applied!.console).toEqual([])
  })

  it(`사건은 ${MATCH_EVENT_LIMIT}개까지 보관하고 오래된 것부터 버린다`, () => {
    const many = Array.from({ length: MATCH_EVENT_LIMIT + 30 }, (_, index) =>
      ruleEvent({ tNanos: index, seconds: index, params: { count: String(index) } })
    )
    const applied = applyMatchEvent(started(), RUN, matchPlayEvent('r1', { events: many }))!
    expect(applied.match.events).toHaveLength(MATCH_EVENT_LIMIT)
    expect((applied.match.events[0] as { tNanos: number }).tNanos).toBe(30)
    expect((applied.match.events[MATCH_EVENT_LIMIT - 1] as { tNanos: number }).tNanos).toBe(
      MATCH_EVENT_LIMIT + 29
    )
    // Console에는 보관 한도와 관계없이 이번 사건 모두가 간다
    expect(applied.console).toHaveLength(MATCH_EVENT_LIMIT + 30)
    // 한도 위에서 이어 덧붙여도 마지막 200개
    const more = applyMatchEvent(
      applied.match,
      RUN,
      matchPlayEvent('r1', { events: [ruleEvent({ tNanos: 9999, seconds: 9999 })] })
    )!
    expect(more.match.events).toHaveLength(MATCH_EVENT_LIMIT)
    expect((more.match.events[MATCH_EVENT_LIMIT - 1] as { tNanos: number }).tNanos).toBe(9999)
    expect((more.match.events[0] as { tNanos: number }).tNanos).toBe(31)
  })

  it('judging은 정지 대기 중일 때만 켜지고 final이 오면 꺼진다', () => {
    const waiting = applyMatchEvent(
      started(),
      RUN,
      matchPlayEvent('r1', { clock: clockAt('ended', 120), judging: true })
    )!
    expect(waiting.match.judging).toBe(true)
    expect(waiting.match.final).toBe(false)
    const done = applyMatchEvent(
      waiting.match,
      RUN,
      matchPlayEvent('r1', {
        clock: clockAt('ended', 123),
        judging: true,
        final: true,
        events: [finalEvent()]
      })
    )!
    expect(done.match.judging).toBe(false)
    expect(done.match.final).toBe(true)
    expect(done.console.map((line) => line.body.type)).toEqual(['matchFinal'])
    // judging 키가 없으면(예전 이벤트·STOP 전) 꺼진다
    expect(
      applyMatchEvent(waiting.match, RUN, matchPlayEvent('r1', { clock: clockAt('ended', 121) }))!
        .match.judging
    ).toBe(false)
  })

  it('final 뒤의 이벤트는 받지 않는다(null)', () => {
    const done = applyMatchEvent(
      started(),
      RUN,
      matchPlayEvent('r1', { final: true, events: [finalEvent()] })
    )!.match
    expect(applyMatchEvent(done, RUN, matchPlayEvent('r1', { events: [tipEvent()] }))).toBeNull()
  })

  it('모양이 틀린 시계·점수·사건 배열은 받지 않고, 틀린 사건 하나는 그 사건만 거른다', () => {
    const base = started()
    const bad = (patch: object): unknown =>
      applyMatchEvent(base, RUN, { ...matchPlayEvent('r1'), ...patch } as never)
    expect(bad({ clock: { phase: 'x' } })).toBeNull()
    expect(bad({ score: { red: {}, blue: {} } })).toBeNull()
    expect(bad({ events: 'none' })).toBeNull()
    const mixed = applyMatchEvent(
      base,
      RUN,
      matchPlayEvent('r1', {
        events: [{ kind: 'tip', tNanos: 1 } as never, tipEvent(), null as never]
      })
    )!
    expect(mixed.match.events).toHaveLength(1)
    expect(mixed.console).toHaveLength(1)
  })

  it('조각이 이 실행의 것이 아니면 실행의 값으로 새로 만든다(INIT 때 만든 조각이 없는 경우)', () => {
    const stale = started({ runId: 'old' })
    const applied = applyMatchEvent(
      { ...stale, events: [tipEvent()], clock: clockAt('teleop', 99) },
      { ...RUN, opMode: { flavor: 'Autonomous' }, field: { season: 'none' } },
      matchPlayEvent('r1', { events: [ruleEvent()] })
    )!
    expect(applied.match).toMatchObject({
      runId: 'r1',
      season: 'none',
      request: null,
      flavor: 'Autonomous'
    })
    // 이전 실행의 사건은 이어지지 않는다
    expect(applied.match.events).toHaveLength(1)
  })
})

describe('matchBadgeKey', () => {
  it('경기 데이터가 없거나 START 전이면 빈 글자', () => {
    expect(matchBadgeKey(EMPTY_MATCH)).toBe('')
    expect(matchBadgeKey({ clock: clockAt('pre', 0), judging: false })).toBe('')
    expect(matchBadgeKey({ clock: clockAt('pre', 0), judging: true })).toBe('')
  })

  it('단계 이름이고, 정지 대기 중이면 judging이다', () => {
    for (const phase of ['auto', 'transition', 'teleop', 'ended'] as const)
      expect(matchBadgeKey({ clock: clockAt(phase, 5), judging: false })).toBe(phase)
    expect(matchBadgeKey({ clock: clockAt('ended', 130), judging: true })).toBe('judging')
  })

  it('같은 단계에서 시간·점수만 바뀌면 같은 글자다(툴바 배지가 10 Hz로 다시 그리지 않는다)', () => {
    const keys = new Set(
      [10.1, 10.2, 10.3, 55].map((seconds) =>
        matchBadgeKey({ clock: clockAt('teleop', seconds), judging: false })
      )
    )
    expect([...keys]).toEqual(['teleop'])
  })
})

// ---- playStore의 'match' 이벤트 ----

function playData(patch: Partial<PlayData> = {}): PlayData {
  return {
    ...usePlayStore.getInitialState(),
    run: newRun({
      runId: 'r1',
      root: '/p',
      opMode: TELEOP_OPMODE,
      robotId: null,
      configPath: null,
      speed: 1,
      paused: false,
      field: { season: 'biobuzz', hiveTipped: [false, false] }
    }),
    entries: [],
    match: started(),
    ...patch
  }
}

function applyAll(state: PlayData, ...events: Parameters<typeof applyPlayEvent>[1][]): PlayData {
  return events.reduce(
    (current, event) => ({ ...current, ...applyPlayEvent(current, event) }),
    state
  )
}

describe('playStore match 이벤트', () => {
  it('다른 실행(runId)·실행이 없을 때의 이벤트는 버린다', () => {
    const state = playData()
    expect(applyPlayEvent(state, matchPlayEvent('old'))).toEqual({})
    expect(applyPlayEvent(playData({ run: null }), matchPlayEvent('r1'))).toEqual({})
  })

  it('시계·점수를 받고 사건을 Console 항목(번역하지 않은 본문)으로 남긴다', () => {
    const state = applyAll(
      playData(),
      matchPlayEvent('r1', {
        clock: clockAt('teleop', 61),
        score: scoreOf({ total: 15 }),
        events: [phaseEvent('teleop'), tipEvent(), foulEvent(), ruleEvent({ level: 'info' })]
      })
    )
    expect(state.match.clock!.seconds).toBe(61)
    expect(state.match.events).toHaveLength(4)
    expect(state.entries.map((entry) => [entry.type, entry.level, entry.tNanos])).toEqual([
      ['matchTip', 'info', 61_000_000_000],
      ['matchFoul', 'warning', 75_000_000_000],
      ['matchRule', 'info', 80_000_000_000]
    ])
    // 글자는 번역하지 않은 값이다(언어를 바꾸면 다시 번역)
    expect(JSON.stringify(state.entries)).not.toContain('넘어감')
  })

  it('규칙 알림의 수준을 그대로 따르고 final은 info 요약이다', () => {
    const state = applyAll(
      playData(),
      matchPlayEvent('r1', { events: [ruleEvent({ level: 'warning' })] }),
      matchPlayEvent('r1', { final: true, events: [finalEvent()] })
    )
    expect(state.entries.map((entry) => [entry.type, entry.level])).toEqual([
      ['matchRule', 'warning'],
      ['matchFinal', 'info']
    ])
    expect(state.match.final).toBe(true)
  })

  it('끝난(finished) 실행의 마지막 평가도 받는다(finished 뒤에 올 수 있다)', () => {
    const base = playData()
    const finished = {
      ...base,
      run: { ...base.run!, phase: 'finished' as const }
    }
    const state = applyAll(
      finished,
      matchPlayEvent('r1', { clock: clockAt('ended', 150), final: true, events: [finalEvent()] })
    )
    expect(state.match.final).toBe(true)
    expect(state.match.clock!.phase).toBe('ended')
    // 실행이 끝난 뒤에도 남는다: 같은 실행의 다른 이벤트는 조각을 지우지 않는다
    const after = applyAll(state, { type: 'phase', runId: 'r1', phase: 'finished' })
    expect(after.match).toBe(state.match)
  })

  it('프로젝트 열기로 떼어 놓은 실행(detached)의 이벤트는 받지 않는다', () => {
    const base = playData()
    const detached = { ...base, run: { ...base.run!, detached: true } }
    expect(applyPlayEvent(detached, matchPlayEvent('r1', { events: [tipEvent()] }))).toEqual({})
  })

  it('final 뒤의 이벤트와 모양이 틀린 이벤트는 받지 않는다', () => {
    const state = applyAll(
      playData(),
      matchPlayEvent('r1', { final: true, events: [finalEvent()] })
    )
    expect(applyPlayEvent(state, matchPlayEvent('r1', { events: [tipEvent()] }))).toEqual({})
    expect(
      applyPlayEvent(playData(), { ...matchPlayEvent('r1'), clock: { phase: 'lunch' } } as never)
    ).toEqual({})
  })

  it('INIT 때 만든 조각이 없으면(runId 다름) 이 실행의 값으로 새로 시작한다', () => {
    const state = applyAll(
      playData({ match: EMPTY_MATCH }),
      matchPlayEvent('r1', { events: [tipEvent()] })
    )
    expect(state.match).toMatchObject({ runId: 'r1', season: 'biobuzz', flavor: 'TeleOp' })
  })

  it('Autonomous 실행이면 조각이 flavor를 기억한다(경기 탭의 안내용)', () => {
    const run = newRun({
      runId: 'r2',
      root: '/p',
      opMode: AUTO_OPMODE,
      robotId: null,
      configPath: null,
      speed: 1,
      paused: false
    })
    const state = applyAll(
      playData({ run, match: EMPTY_MATCH }),
      matchPlayEvent('r2', { clock: clockAt('auto', 2) })
    )
    expect(state.match.flavor).toBe('Autonomous')
  })
})
