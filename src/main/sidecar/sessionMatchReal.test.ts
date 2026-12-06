import { describe, expect, it } from 'vitest'
import type { PlayEvent, PlayMatchOptions } from '../../shared/play'
import { ballWorldSpec } from '../../shared/sim/elements/elementTestkit'
import { MatchObserver } from '../../shared/sim/match/matchObserver'
import type { MatchEvent, MatchScore } from '../../shared/sim/match/types'
import { resolveSeason } from '../../shared/sim/seasons/seasons'
import { PhysicsWorld } from '../../shared/sim/world'
import { REST_WAIT_NANOS } from './session'
import { EMPTY_WORLD } from './world'
import {
  churnScene,
  driveMatchRun,
  spinOutputs,
  TICK,
  tipWorld,
  type MatchRunResult
} from './matchSessionKit'

// 6d-1 통합 I2(spec-6d1 §8.7): 진짜 SidecarSession(가짜 사이드카 프로세스·가짜 시계) + 진짜 PhysicsWorld + createSessionMatch가 만든
// 진짜 MatchObserver를 처음(INIT)부터 끝(finished)까지 돌리고, 세션이 낸 PlayEvent의 `match` 흐름을 본다: 순서(단계·TIP·반칙·
// 판정 중·final), final 점수 = 관측기의 마지막 점수, 같은 틱을 손으로 관측기에 먹인 것과 사건이 바이트까지 같음, 관측기가 없는
// 실행에는 match 이벤트가 하나도 없음, 정지 대기가 유한한 벽시계 시간 안에 끝남.

type MatchEventOf = Extract<PlayEvent, { type: 'match' }>
const matchesOf = (events: readonly PlayEvent[]): MatchEventOf[] =>
  events.filter((event): event is MatchEventOf => event.type === 'match')
const innerEvents = (events: readonly PlayEvent[]): MatchEvent[] =>
  matchesOf(events).flatMap((event) => event.events)

const ON: PlayMatchOptions = { alliance: 'red', scoring: true, stopTeleopAtEnd: false }
const BIOBUZZ = resolveSeason('biobuzz')

// 이 장면은 HIVE가 약 2.6 s에 넘어가고 NECTAR는 0.17 s에 FLOWER 9에 들어온다(A의 열두째 기준 해시 첫 장면)
const AFTER_TIP_TICKS = 800 // START 틱부터 STOP 명령 전까지 4.0 s: 넘어간 뒤에 멈춘다
const BEFORE_TIP_TICKS = 300 // 1.5 s: 넘어가기 전에 멈춘다(TIP은 정지 대기 중에 센다)

// ---- 한 실행을 손으로 같은 순서로 관측기에 먹인 값(세션의 호출 순서와 같다) ----

// 세션은 틱마다 world.step 뒤 observe(그 틱 시각, START 전이면 null)를 부르고, START가 실린 틱은 START 시각을 알고 한 번 더
// 부르고, STOP이 실린 틱에 stop을 한 번 부른다. 끝나면 settle 틱 하나와 atRest까지(최대 10 s)의 틱을 더 돌려 관측하고 마지막에
// finish를 부른다(마지막 관측 시각으로).
function handDriven(
  run: MatchRunResult,
  options: { singleStart?: boolean } = {}
): { events: MatchEvent[]; score: MatchScore } {
  const { world, spec } = tipWorld()
  const observer = new MatchObserver(BIOBUZZ, spec, {
    alliance: 'red',
    flavor: 'teleop',
    stopAtEnd: false
  })
  const start = run.startTick * TICK
  const stopTick = run.stopAfterTick + 1
  const collected: MatchEvent[] = []
  let at = 0
  const observe = (k: number, withStart: boolean): void => {
    at = k * TICK
    observer.observe(at, withStart ? start : null, world.matchView())
  }
  for (let k = 0; k <= run.lastTick; k++) {
    world.step(k * TICK, {})
    // START가 실린 틱: 세션은 START 시각을 모르는 채 한 번, START 시각을 알고 같은 시각으로 한 번 더 관측한다
    if (k === run.startTick && options.singleStart) observe(k, true)
    else observe(k, k > run.startTick)
    if (k === run.startTick && !options.singleStart) observe(k, true)
    if (k === stopTick) observer.stop(k * TICK, start, world.matchView())
    collected.push(...observer.drainEvents())
  }
  // settle 틱 + 정지 대기
  let t = (run.lastTick + 1) * TICK
  world.step(t, {})
  observe(run.lastTick + 1, true)
  const endT = t + REST_WAIT_NANOS
  for (;;) {
    if (world.atRest() || t >= endT) break
    t += TICK
    world.step(t, {})
    observe(t / TICK, true)
  }
  observer.finish(at, start, world.matchView())
  collected.push(...observer.drainEvents())
  return { events: collected, score: observer.score() }
}

describe('I2: 진짜 세션 + PhysicsWorld + MatchObserver, TeleOp', () => {
  it('match 이벤트의 순서: pre → teleop(START) → 반칙 → TIP → ended(STOP, 판정 중) → final 하나, 그 뒤에는 finished뿐', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, match: ON, runTicks: AFTER_TIP_TICKS })
    const { events } = run
    const matches = matchesOf(events)
    expect(run.session.finished).toBe(true)
    expect(run.observer).toBeInstanceOf(MatchObserver)

    // 첫 match 이벤트는 첫 틱을 돌린 뒤에 나가고(world.step이 한 번은 불린 뒤), START 전의 pre다
    expect(run.stepsAtEmit[events.indexOf(matches[0])]).toBeGreaterThanOrEqual(1)
    expect(matches[0].clock).toMatchObject({ phase: 'pre', seconds: 0, periodRemaining: null })
    expect(matches[0].score.red.total + matches[0].score.blue.total).toBe(0)
    expect(matches[0].events).toEqual([])
    // 어떤 match 이벤트도 세계를 돌리기 전에는 나가지 않는다
    matches.forEach((event) => {
      expect(run.stepsAtEmit[events.indexOf(event)]).toBeGreaterThanOrEqual(1)
    })

    // 단계 사건: START(pre → teleop)와 STOP(ended)이 이 순서로 하나씩
    const phases = innerEvents(events).flatMap((e) => (e.kind === 'phase' ? [e.phase] : []))
    expect(phases).toEqual(['teleop', 'ended'])
    // START 틱의 시각(START 틱 = preStartTicks)
    const startPhase = innerEvents(events).find((e) => e.kind === 'phase')!
    expect(startPhase.tNanos).toBe(run.startTick * TICK)

    // TIP: 빨강 HIVE 한 번, TELEOP 구간, 20점. NECTAR가 FLOWER 9에 들어와 G410 하나(상대에게 20점)
    const tips = innerEvents(events).filter((e) => e.kind === 'tip')
    expect(tips).toHaveLength(1)
    expect(tips[0]).toMatchObject({ hive: 'red', phase: 'teleop', points: 20 })
    expect(tips[0].tNanos).toBeGreaterThan(2_000_000_000)
    expect(tips[0].tNanos).toBeLessThan(3_500_000_000)
    const fouls = innerEvents(events).filter((e) => e.kind === 'foul')
    expect(fouls).toHaveLength(1)
    expect(fouls[0]).toMatchObject({
      rule: 'G410',
      penalty: 'major',
      offender: 'red',
      credit: 'blue',
      points: 20,
      params: { structure: '9' }
    })
    // 반칙(0.17 s)은 TIP(2.6 s)보다 먼저다
    const order = innerEvents(events).map((e) => e.kind)
    expect(order.indexOf('foul')).toBeLessThan(order.indexOf('tip'))

    // 판정 중: STOP이 적용된 틱의 이벤트(phase ended를 싣는 것)부터 마지막 전까지 모두 judging, 마지막 하나만 final
    const last = matches[matches.length - 1]
    expect(matches.filter((event) => event.final === true)).toHaveLength(1)
    expect(last.final).toBe(true)
    expect(last.judging).toBeUndefined()
    const stopIndex = matches.findIndex((event) =>
      event.events.some((e) => e.kind === 'phase' && e.phase === 'ended')
    )
    expect(stopIndex).toBeGreaterThan(0)
    expect(matches[stopIndex].judging).toBe(true)
    expect(matches.slice(0, stopIndex).every((event) => event.judging === undefined)).toBe(true)
    expect(matches.slice(stopIndex, -1).every((event) => event.judging === true)).toBe(true)
    // STOP 시각: ended 사건은 STOP이 실린 틱(마지막 running 틱 + 1)의 시각
    const stopPhase = innerEvents(events).find((e) => e.kind === 'phase' && e.phase === 'ended')!
    expect(stopPhase.tNanos).toBe((run.stopAfterTick + 1) * TICK)

    // 시각은 줄어들지 않고, 사건의 시각도 그렇다
    for (let i = 1; i < matches.length; i++)
      expect(matches[i].tNanos).toBeGreaterThanOrEqual(matches[i - 1].tNanos)
    const times = innerEvents(events).map((e) => e.tNanos)
    expect(times).toEqual([...times].sort((a, b) => a - b))

    // final: 마지막 이벤트가 낸 점수·시계 = 관측기의 마지막 점수·시계, final 사건의 점수도 같다. 그 뒤로 match 이벤트는 없다
    const finalEvent = last.events.find((e) => e.kind === 'final')
    expect(finalEvent).toBeDefined()
    expect(last.events.filter((e) => e.kind === 'final')).toHaveLength(1)
    expect(last.score).toEqual(run.observer!.score())
    expect(last.clock).toEqual(run.observer!.clock())
    expect(finalEvent && 'score' in finalEvent ? finalEvent.score : null).toEqual(
      run.observer!.score()
    )
    const lastMatchIndex = events.lastIndexOf(last)
    expect(events.slice(lastMatchIndex + 1).some((e) => e.type === 'match')).toBe(false)
    const finishedIndex = events.findIndex((e) => e.type === 'finished')
    expect(finishedIndex).toBeGreaterThan(lastMatchIndex)
    expect(events.filter((e) => e.type === 'finished')).toHaveLength(1)
    // finished의 시각은 STOP 때 그대로(정지 대기가 늘리지 않는다), 정지 대기를 마치고 phase finished가 finished보다 먼저
    expect(events[finishedIndex]).toMatchObject({ reason: 'stopped', tNanos: run.lastTick * TICK })
    // 점수: 빨강은 TIP 20 + FLOWER 소유·Bottom NECTAR, 파랑은 G410 20점을 받았다(로봇은 빨강)
    expect(last.score.red).toMatchObject({
      tipsTeleop: 1,
      tipPoints: 20,
      flowersOwned: 1,
      bottomNectar: 1,
      foulPoints: 0
    })
    expect(last.score.blue.foulPoints).toBe(20)
    // 합계 = 항목의 합(TIP 20 + FLOWER 8 + Bottom NECTAR 5 + GARDEN 4), 파랑은 CELL 6 + GARDEN 4 + 상대 반칙 20
    expect(last.score.red.total).toBe(20 + 8 + 5 + 4)
    expect(last.score.blue.total).toBe(6 + 4 + 20)
  }, 60_000)

  it('STOP 때 넘어가지 않았어도 정지 대기가 TIP을 센다: ended 단계의 tip 사건, 그 이벤트도 판정 중', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, match: ON, runTicks: BEFORE_TIP_TICKS })
    const matches = matchesOf(run.events)
    const withTip = matches.filter((event) => event.events.some((e) => e.kind === 'tip'))
    expect(withTip).toHaveLength(1)
    expect(withTip[0].judging).toBe(true)
    const tip = withTip[0].events.find((e) => e.kind === 'tip')!
    expect(tip).toMatchObject({ hive: 'red', phase: 'ended', points: 20 })
    // STOP 시각 1.51 s 뒤에 센 것이다
    expect(tip.tNanos).toBeGreaterThan((run.stopAfterTick + 1) * TICK)
    const last = matches[matches.length - 1]
    expect(last.score.red).toMatchObject({ tipsTeleop: 1, tipPoints: 20 })
    expect(last.final).toBe(true)
  }, 60_000)

  it('세션이 관측기에 먹인 사건·점수가 같은 틱을 손으로 먹인 것과 바이트까지 같다(빠뜨린 틱·두 번 센 사건 없음)', () => {
    for (const ticks of [AFTER_TIP_TICKS, BEFORE_TIP_TICKS]) {
      const { world, spec } = tipWorld()
      const run = driveMatchRun({ world, spec, match: ON, runTicks: ticks })
      const hand = handDriven(run)
      expect(JSON.stringify(innerEvents(run.events))).toBe(JSON.stringify(hand.events))
      expect(JSON.stringify(run.observer!.score())).toBe(JSON.stringify(hand.score))
      expect(JSON.stringify(matchesOf(run.events).at(-1)!.score)).toBe(JSON.stringify(hand.score))
    }
  }, 120_000)

  it('START 틱의 이중 관측(START 시각을 모르는 채 한 번, 알고 한 번)은 한 번만 관측한 것과 이벤트·점수가 같다(같은 tNanos의 반복이 사건을 두 번 만들지 않는다)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, match: ON, runTicks: AFTER_TIP_TICKS })
    const double = handDriven(run)
    const single = handDriven(run, { singleStart: true })
    expect(JSON.stringify(single.events)).toBe(JSON.stringify(double.events))
    expect(JSON.stringify(single.score)).toBe(JSON.stringify(double.score))
    // START 때 사건이 겹치지 않는다: teleop 단계 사건은 정확히 하나
    expect(double.events.filter((e) => e.kind === 'phase' && e.phase === 'teleop')).toHaveLength(1)
  }, 120_000)

  it('같은 입력으로 두 번 돌리면 match 이벤트 흐름이 바이트까지 같다(결정성)', () => {
    const stable = (events: readonly PlayEvent[]): string =>
      JSON.stringify(
        matchesOf(events).map(({ tNanos, clock, score, events: list, judging, final }) => [
          tNanos,
          clock,
          score,
          list,
          judging,
          final
        ])
      )
    const first = tipWorld()
    const second = tipWorld()
    const a = driveMatchRun({ world: first.world, spec: first.spec, match: ON, runTicks: 400 })
    const b = driveMatchRun({ world: second.world, spec: second.spec, match: ON, runTicks: 400 })
    expect(stable(a.events)).toBe(stable(b.events))
  }, 60_000)

  it('이벤트는 JSON을 한 번 왕복해도 같다(IPC 값: 유한한 수만, −0·NaN·Infinity 없음)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, match: ON, runTicks: AFTER_TIP_TICKS })
    const matches = matchesOf(run.events)
    // JSON이 −0을 0으로, NaN·Infinity를 null로 쓰므로 왕복 비교가 못 보는 값은 원래 객체를 훑어서 본다
    const bad: string[] = []
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) bad.push(`${path}=${value}`)
        else if (Object.is(value, -0)) bad.push(`${path}=-0`)
      } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`))
      else if (value && typeof value === 'object')
        for (const [key, v] of Object.entries(value)) walk(v, `${path}.${key}`)
    }
    for (const event of matches) {
      const wire = JSON.parse(JSON.stringify(event)) as MatchEventOf
      expect(wire).toEqual(event)
      walk(event, 'match')
    }
    expect(bad).toEqual([])
    expect(matches.length).toBeGreaterThanOrEqual(5)
  }, 60_000)
})

describe('I2: 관측기가 없는 실행에는 match 이벤트도 정지 대기도 없다', () => {
  const cases: [string, () => Parameters<typeof driveMatchRun>[0]][] = [
    [
      'match 옵션 없음',
      () => {
        const { world, spec } = tipWorld()
        return { world, spec, runTicks: 120 }
      }
    ],
    [
      'match.scoring false',
      () => {
        const { world, spec } = tipWorld()
        return { world, spec, match: { ...ON, scoring: false }, runTicks: 120 }
      }
    ],
    [
      "시즌 'none'(득점표 없음)",
      () => {
        const spec = ballWorldSpec({
          field: { season: 'none', hiveTipped: [false, false] }
        })
        return { world: new PhysicsWorld(spec), spec, match: ON, runTicks: 120 }
      }
    ],
    [
      '세계 설명 없음(EMPTY_WORLD)',
      () => ({ world: EMPTY_WORLD, spec: null, match: ON, runTicks: 120 })
    ]
  ]
  for (const [name, make] of cases) {
    it(`${name}: match 이벤트 0개, 관측기 없음, settle 한 틱만 더 돌리고 끝난다`, () => {
      const run = driveMatchRun(make())
      expect(run.observer).toBeNull()
      expect(run.sessionMatch).toBeNull()
      expect(matchesOf(run.events)).toEqual([])
      expect(run.session.finished).toBe(true)
      expect(run.events.filter((e) => e.type === 'finished')).toHaveLength(1)
      // 정지 대기가 없다: finished 뒤 세계는 settle 한 틱만 더 돌았다
      expect(run.rest.steps).toBe(1)
    })
  }
})

// ---- 정지 대기가 유한하다 ----

const SPIN = spinOutputs

describe('I2: 정지 대기는 유한한 시간에 끝난다', () => {
  it('쉬지 않는 로봇(제자리 회전)과 움직이는 공 54개: 가상 10 s(2000틱)에서 끊고 final을 보낸다. 벽시계 시간을 기록한다', () => {
    const { spec, initial } = churnScene(54)
    const world = new PhysicsWorld(spec, { elements: { initial } })
    const run = driveMatchRun({
      world,
      spec,
      match: ON,
      runTicks: 200,
      outputs: () => SPIN()
    })
    expect(run.session.finished).toBe(true)
    // settle 한 틱 + 가상 10 s(2000틱). 한 틱 넘게 더 돌지 않는다
    const limit = REST_WAIT_NANOS / TICK
    expect(run.rest.steps).toBeGreaterThanOrEqual(limit)
    expect(run.rest.steps).toBeLessThanOrEqual(limit + 2)
    // 제자리 회전이라 한도에서 끊겼다(그때도 쉬지 않는다)
    expect(world.atRest()).toBe(false)
    const matches = matchesOf(run.events)
    expect(matches.at(-1)!.final).toBe(true)
    expect(matches.at(-1)!.score).toEqual(run.observer!.score())
    // final 시각은 STOP 시각보다 약 10 s 뒤의 세계 시각이고 finished의 시각은 STOP 때 그대로다
    const finished = run.events.find((e) => e.type === 'finished')!
    expect(finished).toMatchObject({ tNanos: run.lastTick * TICK })
    expect(matches.at(-1)!.tNanos).toBeGreaterThanOrEqual(run.lastTick * TICK + REST_WAIT_NANOS)
    // 벽시계: 시험이 기록한다(보고용). 공이 54개 움직여도 2000틱이 몇 초 안에 끝나야 한다
    process.stdout.write(
      `[I2 rest-wait] ${run.rest.steps} world steps, ${run.rest.wallMs.toFixed(0)} ms wall, ` +
        `${(run.rest.wallMs / run.rest.steps).toFixed(3)} ms/step, balls=${initial.length}\n`
    )
    expect(run.rest.wallMs).toBeLessThan(60_000)
  }, 120_000)

  it('쉬는 장면은 2000틱을 채우지 않고 atRest에서 끝난다(HIVE가 넘어가 잠든 뒤)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, match: ON, runTicks: AFTER_TIP_TICKS })
    expect(run.rest.steps).toBeLessThan(REST_WAIT_NANOS / TICK)
    expect((world as PhysicsWorld).atRest()).toBe(true)
  }, 60_000)

  it('이미 쉬는 장면(잠든 GARDEN 공뿐)은 정지 대기가 settle 한 틱뿐이다', () => {
    const spec = ballWorldSpec({ elements: { groups: ['garden'], preloads: [] } })
    const run = driveMatchRun({ world: new PhysicsWorld(spec), spec, match: ON, runTicks: 100 })
    expect(run.rest.steps).toBe(1)
    const matches = matchesOf(run.events)
    expect(matches.at(-1)!.final).toBe(true)
    // 시작 배치 GARDEN 공 4개씩이 점수다
    expect(matches.at(-1)!.score.red).toMatchObject({ gardenCount: 4, gardenPoints: 4 })
  }, 60_000)

  it('쉬지 않는 장면은 첫 묶음(settle 1 + 100틱)에서 이벤트 루프에 양보하고, 시계 타이머를 돌려야 이어서 끝난다', () => {
    const { spec, initial } = churnScene(30)
    const world = new PhysicsWorld(spec, { elements: { initial } })
    const run = driveMatchRun({
      world,
      spec,
      match: ON,
      runTicks: 100,
      outputs: () => SPIN(),
      pumpRest: false
    })
    // finished 줄 한 번에 settle 틱 + 한 묶음(100틱)만 돌렸고, 아직 끝나지 않았다
    expect(run.rest.steps).toBe(1 + 100)
    expect(run.session.finished).toBe(false)
    expect(run.events.some((e) => e.type === 'finished')).toBe(false)
    expect(matchesOf(run.events).some((e) => e.final === true)).toBe(false)
    expect(run.clock.pendingTimers).toBeGreaterThan(0)
    // 판정 중 이벤트는 이미 나갔다
    expect(matchesOf(run.events).at(-1)!.judging).toBe(true)
    // 타이머를 흘리면 나머지 묶음을 돌려 끝난다
    const before = run.steps()
    run.clock.advance(0)
    expect(run.session.finished).toBe(true)
    expect(run.steps() - before).toBe(REST_WAIT_NANOS / TICK - 100)
    expect(matchesOf(run.events).at(-1)!.final).toBe(true)
  }, 120_000)

  it('끝난 뒤 시계에 남는 타이머는 관측기가 없는 같은 실행과 같다(타이머·리스너가 새지 않는다)', () => {
    const withObserver = tipWorld()
    const a = driveMatchRun({
      world: withObserver.world,
      spec: withObserver.spec,
      match: ON,
      runTicks: 300
    })
    const without = tipWorld()
    const b = driveMatchRun({ world: without.world, spec: without.spec, runTicks: 300 })
    expect(a.session.finished).toBe(true)
    expect(b.session.finished).toBe(true)
    expect(a.clock.pendingTimers).toBe(b.clock.pendingTimers)
  }, 60_000)
})

// ---- 자동 정지 ----

describe('I2: 자동 정지(진짜 세션 + 진짜 관측기)', () => {
  it('TeleOp 2:00 자동 정지를 켜면 START 뒤 가상 120 s인 틱에 STOP이 적용된다(ended, 한 번)', () => {
    const spec = ballWorldSpec({ elements: { groups: ['garden'], preloads: [] } })
    const run = driveMatchRun({
      world: new PhysicsWorld(spec),
      spec,
      match: { ...ON, stopTeleopAtEnd: true },
      runTicks: 24_000 + 4,
      noStopCommand: true
    })
    const matches = matchesOf(run.events)
    const phases = innerEvents(run.events).flatMap((e) => (e.kind === 'phase' ? [e] : []))
    expect(phases.map((e) => e.phase)).toEqual(['teleop', 'ended'])
    // START 틱 + 120 s에서 끝난다(그 틱의 시계가 120.000 s)
    expect(phases[1].tNanos - phases[0].tNanos).toBe(120_000_000_000)
    const judging = matches.filter((event) => event.judging === true)
    expect(judging.length).toBeGreaterThan(0)
    expect(matches.at(-1)!.final).toBe(true)
    // 시계: ended에서는 남은 시간 null, 마지막 1분 표식은 TeleOp에서 켜져 있다
    expect(matches.at(-1)!.clock).toMatchObject({ phase: 'ended', periodRemaining: null })
    expect(matches.at(-1)!.clock.finalMinute).toBe(true)
    // GARDEN 공 넷씩은 TeleOp 열에서 4점
    expect(matches.at(-1)!.score.red.gardenPoints).toBe(4)
    // 끝(finished)도 정상이다
    expect(run.events.filter((e) => e.type === 'finished')).toHaveLength(1)
  }, 120_000)

  it('설정을 끄면 120 s가 지나도 STOP이 오지 않고 단계만 ended가 된다(경기는 끝났어도 OpMode는 계속)', () => {
    const spec = ballWorldSpec({ elements: { groups: ['garden'], preloads: [] } })
    const run = driveMatchRun({
      world: new PhysicsWorld(spec),
      spec,
      match: ON,
      runTicks: 24_000 + 4,
      noStopCommand: true,
      skipFinished: true
    })
    const matches = matchesOf(run.events)
    expect(matches.at(-1)!.clock).toMatchObject({ phase: 'ended' })
    // judging은 STOP(사용자·자동)이 적용되어야 켜진다: 여기서는 켜지지 않았다
    expect(matches.some((event) => event.judging === true)).toBe(false)
    expect(matches.some((event) => event.final === true)).toBe(false)
  }, 120_000)

  it('Autonomous: 자동 30 s 정지에서 auto → transition → ended가 같은 틱에 이어지고 final을 보낸다', () => {
    const spec = ballWorldSpec({ elements: { groups: ['garden'], preloads: [] } })
    const run = driveMatchRun({
      world: new PhysicsWorld(spec),
      spec,
      flavor: 'Autonomous',
      match: ON,
      runTicks: 6000 + 4,
      noStopCommand: true
    })
    const phases = innerEvents(run.events).flatMap((e) => (e.kind === 'phase' ? [e] : []))
    expect(phases.map((e) => e.phase)).toEqual(['auto', 'transition', 'ended'])
    // transition과 ended는 30.000 s 틱에서 함께 온다(STOP이 구간 끝과 같은 틱에 적용된다)
    expect(phases[1].tNanos).toBe(phases[2].tNanos)
    expect(phases[1].tNanos - phases[0].tNanos).toBe(30_000_000_000)
    const last = matchesOf(run.events).at(-1)!
    expect(last.final).toBe(true)
    // Autonomous 열: GARDEN 개수는 보이고 점수는 0
    expect(last.score.red).toMatchObject({ gardenCount: 4, gardenPoints: 0, total: 0 })
    expect(last.clock.finalMinute).toBe(false)
  }, 120_000)
})

// ---- 이상한 경우: 특성 기록 ----

describe('I2: 경계 사례(현재 동작을 기록한다)', () => {
  it('START 전에 STOP: 경기가 아니다 — ended·judging·final이 없고 정지 대기도 없다(시계는 pre에 머문다)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, match: ON, runTicks: 4, noStart: true })
    const matches = matchesOf(run.events)
    expect(innerEvents(run.events).flatMap((e) => (e.kind === 'phase' ? [e.phase] : []))).toEqual(
      []
    )
    expect(matches.some((m) => m.final === true || m.judging === true)).toBe(false)
    expect(matches.every((m) => m.clock.phase === 'pre' && m.clock.seconds === 0)).toBe(true)
    expect(matches.every((m) => m.score.red.total + m.score.blue.total === 0)).toBe(true)
    // settle 한 틱만 더 돌았다(정지 대기 없음)
    expect(run.rest.steps).toBe(1)
    expect(run.events.at(-1)?.type).toBe('finished')
  }, 60_000)

  it('관측기가 finish에서 던지면 worldError를 한 번 알리고 final 없이 finished로 끝난다(판정 중 이벤트가 마지막이다)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({
      world,
      spec,
      match: ON,
      runTicks: BEFORE_TIP_TICKS,
      tamper: (m) => ({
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
    })
    expect(run.session.finished).toBe(true)
    const matches = matchesOf(run.events)
    expect(matches.some((event) => event.final === true)).toBe(false)
    expect(matches.at(-1)!.judging).toBe(true)
    const notices = run.events.filter(
      (e) => e.type === 'simNotice' && e.code === 'worldError'
    ) as Extract<PlayEvent, { type: 'simNotice' }>[]
    expect(notices).toHaveLength(1)
    expect(notices[0].params.detail).toContain('match finish')
    expect(run.events.filter((e) => e.type === 'finished')).toHaveLength(1)
  }, 60_000)

  it('관측기가 observe에서 던지면 그 뒤로 match 이벤트가 끊기고 실행은 정상으로 끝난다', () => {
    const { world, spec } = tipWorld()
    let calls = 0
    const run = driveMatchRun({
      world,
      spec,
      match: ON,
      runTicks: 200,
      tamper: (m) => ({
        ...m,
        observer: {
          observe: (...args) => {
            if (++calls === 50) throw new Error('boom')
            m.observer.observe(...args)
          },
          stop: m.observer.stop.bind(m.observer),
          finish: m.observer.finish.bind(m.observer),
          clock: m.observer.clock.bind(m.observer),
          score: m.observer.score.bind(m.observer),
          drainEvents: m.observer.drainEvents.bind(m.observer)
        }
      })
    })
    expect(run.session.finished).toBe(true)
    const matches = matchesOf(run.events)
    // 던진 틱 뒤로 이벤트가 없다: 마지막 이벤트 시각이 50번째 관측(START가 두 번 관측되므로 틱 48) 시각보다 늦지 않다
    expect(matches.at(-1)!.tNanos).toBeLessThanOrEqual(50 * TICK)
    expect(matches.some((event) => event.final === true)).toBe(false)
    const errors = run.events.filter((e) => e.type === 'simNotice' && e.code === 'worldError')
    expect(errors).toHaveLength(1)
    expect(run.events.filter((e) => e.type === 'finished')).toHaveLength(1)
  }, 60_000)

  it('STOP 뒤 정지 대기 동안 시계 표시는 STOP 시각에 멈추고, 마지막 평가 사건(final)의 seconds만 실제 시각을 가리킨다', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world, spec, match: ON, runTicks: BEFORE_TIP_TICKS })
    const matches = matchesOf(run.events)
    const stop = matches.find((event) => event.clock.phase === 'ended')!
    const last = matches.at(-1)!
    // STOP은 1.5 s에 적용됐다: 정지 대기가 끝나도(약 5.5 s) 시계 표시는 그대로다
    expect(stop.clock.seconds).toBeCloseTo(1.5, 6)
    expect(last.clock.seconds).toBe(stop.clock.seconds)
    expect(last.clock.phase).toBe('ended')
    expect(last.clock.finalMinute).toBe(false)
    const finalEvent = last.events.find((e) => e.kind === 'final')!
    expect('seconds' in finalEvent ? finalEvent.seconds : 0).toBeGreaterThan(stop.clock.seconds + 3)
  }, 60_000)
})
