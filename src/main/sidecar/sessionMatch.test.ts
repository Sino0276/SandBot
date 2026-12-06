import { describe, expect, it } from 'vitest'
import type { PlayEvent } from '../../shared/play'
import {
  SIDECAR_PROTOCOL_VERSION,
  type DeviceValues,
  type RunRequest,
  type TickMessage
} from '../../shared/sidecarProtocol'
import type { MatchEvent, MatchPhase, MatchView } from '../../shared/sim/match/types'
import { emptyMatchScore } from '../../shared/sim/match/types'
import { sourceMapper } from './launch'
import {
  REST_WAIT_NANOS,
  SidecarSession,
  type MatchObserverLike,
  type SessionOptions
} from './session'
import { FakeClock, FakeProcess } from './testkit'
import type { SimWorld } from './world'

// 세션의 경기 관측기 연결(6d-1, spec-6d1 §5): 가짜 관측기와 가짜 세계로 호출 순서·match 이벤트·정지 대기·TeleOp 자동 정지를 본다.

const ROOT = '/proj'
const MS = 1_000_000
const TICK_NANOS = 5 * MS

const REQUEST: RunRequest = {
  type: 'run',
  protocol: SIDECAR_PROTOCOL_VERSION,
  clock: 'virtual',
  tickNanos: TICK_NANOS,
  sourceRoots: [`${ROOT}/TeamCode/src/main/java`],
  opModeSource: `${ROOT}/TeamCode/src/main/java/org/firstinspires/ftc/teamcode/Drive.java`,
  opModeClass: 'org.firstinspires.ftc.teamcode.Drive',
  registeredName: null,
  registrars: [],
  firstFolder: '/u/sim-files/abc/FIRST',
  bootClasspath: [],
  compileClasspath: ['/sidecar/sandbot-sdk.jar'],
  libraryClasspath: [],
  configXml: null,
  timing: {},
  jitter: 0,
  seed: 0,
  startEpochMillis: 0,
  stallMillis: 2000,
  teamCalibrations: null
}

const VIEW: MatchView = { pose: null, balls: null, hives: [], robotTouching: 0 }

type Call = {
  fn: 'observe' | 'stop' | 'finish'
  tNanos: number
  startNanos: number | null
  view: MatchView
}

// 시계(phase·seconds)는 START 시각에서 구하고, 점수·사건은 시험이 틱 시각마다 정한다. 호출을 모두 기록한다.
class FakeObserver implements MatchObserverLike {
  readonly calls: Call[] = []
  // 틱 시각(ns) → 그 틱에서 낼 사건과 점수(red 합계)
  readonly script = new Map<number, { events?: MatchEvent[]; total?: number }>()
  throwOn: Call['fn'] | null = null
  total = 0
  private phase: MatchPhase = 'pre'
  private seconds = 0
  private queue: MatchEvent[] = []

  private record(fn: Call['fn'], tNanos: number, startNanos: number | null, view: MatchView): void {
    this.calls.push({ fn, tNanos, startNanos, view })
    if (this.throwOn === fn) throw new Error(`fake ${fn} failure`)
  }

  private setPhase(phase: MatchPhase, tNanos: number): void {
    if (phase === this.phase) return
    this.phase = phase
    this.queue.push({ kind: 'phase', tNanos, phase })
  }

  observe(tNanos: number, startNanos: number | null, view: MatchView): void {
    this.record('observe', tNanos, startNanos, view)
    if (this.phase !== 'ended') {
      this.seconds = startNanos === null ? 0 : (tNanos - startNanos) / 1e9
      this.setPhase(startNanos === null ? 'pre' : 'teleop', tNanos)
    }
    const step = this.script.get(tNanos)
    if (step?.total !== undefined) this.total = step.total
    if (step?.events) this.queue.push(...step.events)
  }

  stop(tNanos: number, startNanos: number | null, view: MatchView): void {
    this.record('stop', tNanos, startNanos, view)
    this.setPhase('ended', tNanos)
  }

  finish(tNanos: number, startNanos: number | null, view: MatchView): void {
    this.record('finish', tNanos, startNanos, view)
    this.queue.push({ kind: 'final', tNanos, seconds: this.seconds, score: this.score() })
  }

  clock(): ReturnType<MatchObserverLike['clock']> {
    return {
      phase: this.phase,
      seconds: this.seconds,
      periodRemaining: null,
      finalMinute: false
    }
  }

  score(): ReturnType<MatchObserverLike['score']> {
    const score = emptyMatchScore()
    score.red.total = this.total
    return score
  }

  drainEvents(): MatchEvent[] {
    const events = this.queue
    this.queue = []
    return events
  }

  get fns(): string[] {
    return this.calls.map((call) => call.fn)
  }
}

type FakeWorld = {
  world: SimWorld
  // 세계를 돌린 시각들
  steps: number[]
  matchViews: () => number
}

// 경기 상태를 내는 세계. restAt(ns)에 이른 틱부터 atRest, 아니면 한 번도 쉬지 않는다(restAt이 없음). failAfter 뒤의 step은 던진다.
function matchWorld(
  options: {
    restAt?: number
    failAfter?: number
    noAtRest?: boolean
    noMatchView?: boolean
    atRestThrows?: boolean
  } = {}
): FakeWorld {
  const steps: number[] = []
  let views = 0
  const world: SimWorld = {
    step: (tNanos) => {
      steps.push(tNanos)
      if (tNanos > (options.failAfter ?? Infinity)) throw new Error(`bad ${tNanos}`)
      return {}
    },
    pose: () => null,
    drainNotices: () => []
  }
  if (!options.noMatchView)
    world.matchView = () => {
      views++
      return VIEW
    }
  if (!options.noAtRest)
    world.atRest = () => {
      if (options.atRestThrows) throw new Error('atRest failure')
      return options.restAt !== undefined && (steps.at(-1) ?? 0) >= options.restAt
    }
  return { world, steps, matchViews: () => views }
}

function setup(options: Partial<SessionOptions> = {}): {
  clock: FakeClock
  proc: FakeProcess
  events: PlayEvent[]
  // events와 같은 순서로 그 이벤트를 내보낸 (가짜) 실제 시각
  stamps: number[]
  session: SidecarSession
  of: <T extends PlayEvent['type']>(type: T) => Extract<PlayEvent, { type: T }>[]
} {
  const clock = new FakeClock()
  const proc = new FakeProcess(true)
  const events: PlayEvent[] = []
  const stamps: number[] = []
  const session = new SidecarSession(proc, REQUEST, {
    runId: 'run-1',
    flavor: 'TeleOp',
    speed: 'max',
    autoStopAutonomous: true,
    preselectTeleOp: '',
    mapSource: sourceMapper(ROOT),
    emit: (event) => {
      events.push(event)
      stamps.push(clock.time)
    },
    clock,
    ...options
  })
  const of = <T extends PlayEvent['type']>(type: T): Extract<PlayEvent, { type: T }>[] =>
    events.filter((event): event is Extract<PlayEvent, { type: T }> => event.type === type)
  return { clock, proc, events, stamps, session, of }
}

function boot(proc: FakeProcess): void {
  proc.line({ type: 'hello', protocol: SIDECAR_PROTOCOL_VERSION, runtime: 'test', java: '21' })
  proc.line({ type: 'compiled', ok: true, diagnostics: [], millis: 4 })
  proc.line({ type: 'state', tNanos: 0, phase: 'init' })
}

function tick(k: number, options: Partial<TickMessage> = {}): TickMessage {
  return {
    type: 'tick',
    tick: k,
    tNanos: k * TICK_NANOS,
    phase: 'init',
    loops: k,
    outputs: {},
    ...options
  }
}

const MATCH = { stopTeleopAtEnd: false, teleopSeconds: 120 }

// START(틱 1에서 적용, 5 ms)까지 간 세션. 틱 k의 시각은 k × 5 ms
function started(
  observer: FakeObserver,
  world: FakeWorld,
  options: Partial<SessionOptions> = {}
): ReturnType<typeof setup> {
  const context = setup({
    world: world.world,
    match: { observer, ...MATCH },
    ...options
  })
  boot(context.proc)
  context.proc.line(tick(0))
  context.session.command({ type: 'start' })
  context.proc.line(tick(1))
  context.proc.line({ type: 'state', tNanos: 1 * TICK_NANOS, phase: 'running' })
  return context
}

// 렌더러의 STOP → 그 다음 틱에 적용 → 사이드카가 stopping을 거쳐 finished. 마지막 틱은 k, 끝 시각은 그 틱
function stopAndFinish(context: ReturnType<typeof setup>, k: number): void {
  const { session, proc } = context
  session.command({ type: 'stop' })
  proc.line(tick(k, { phase: 'running' }))
  proc.line({ type: 'state', tNanos: k * TICK_NANOS, phase: 'stopping' })
  proc.line(tick(k + 1, { phase: 'stopping' }))
  proc.line({ type: 'finished', tNanos: (k + 1) * TICK_NANOS, reason: 'stopped' })
}

describe('SidecarSession 경기 관측기: 호출', () => {
  it('틱마다 observe(START 전 null, 뒤로 START 틱 시각), START 틱은 START 시각을 알고 한 번 더', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc } = started(observer, world)
    proc.line(tick(2, { phase: 'running' }))
    proc.line(tick(3, { phase: 'running' }))
    expect(observer.fns).toEqual(['observe', 'observe', 'observe', 'observe', 'observe'])
    expect(
      observer.calls.map((c) => [c.tNanos / MS, c.startNanos === null ? null : c.startNanos / MS])
    ).toEqual([
      [0, null],
      [5, null],
      // START가 적용된 틱(5 ms)을 START 시각을 알고 한 번 더(세계는 그 틱에 이미 돌렸다)
      [5, 5],
      [10, 5],
      [15, 5]
    ])
    // 세계가 내준 상태 그대로(세션은 쥐지 않고 건네기만 한다)
    expect(observer.calls.every((c) => c.view === VIEW)).toBe(true)
    expect(world.steps.map((t) => t / MS)).toEqual([0, 5, 10, 15])
  })

  it('stop은 STOP이 적용된 틱에 한 번, finish는 정지 대기 뒤에 한 번(observe는 그 사이에도 이어진다)', () => {
    const observer = new FakeObserver()
    const world = matchWorld({ restAt: 5 * TICK_NANOS * 3 })
    const context = started(observer, world)
    const { proc, of } = context
    proc.line(tick(2, { phase: 'running' }))
    context.session.command({ type: 'stop' })
    // STOP이 적용되는 틱(3): observe(틱이 도착할 때) → stop(답에 STOP을 실을 때)
    proc.line(tick(3, { phase: 'running' }))
    expect(proc.replies().at(-1)?.events).toEqual(['stop'])
    expect(observer.calls.slice(-2).map((c) => [c.fn, c.tNanos / MS, c.startNanos! / MS])).toEqual([
      ['observe', 15, 5],
      ['stop', 15, 5]
    ])
    proc.line({ type: 'state', tNanos: 15 * MS, phase: 'stopping' })
    proc.line(tick(4, { phase: 'stopping' }))
    proc.line({ type: 'finished', tNanos: 20 * MS, reason: 'stopped' })
    expect(observer.fns.filter((fn) => fn === 'stop')).toHaveLength(1)
    expect(observer.fns.filter((fn) => fn === 'finish')).toHaveLength(1)
    expect(observer.fns.at(-1)).toBe('finish')
    // stop 뒤 finish 전의 호출은 모두 observe다
    const stopAt = observer.fns.indexOf('stop')
    expect(observer.fns.slice(stopAt + 1, -1).every((fn) => fn === 'observe')).toBe(true)
    // 정지 대기는 마지막 출력으로 세계를 15틱(75 ms)까지 돌렸다(settle 25 ms에서 쉼이 아님 → 75 ms에서 쉼)
    expect(world.steps.at(-1)).toBe(75 * MS)
    expect(of('finished')).toHaveLength(1)
  })

  it('STOP이 적용되지 않고 끝나면(OpMode가 스스로 끝남) 끝낼 때 마지막 틱 시각으로 stop을 먼저 부른다', () => {
    const observer = new FakeObserver()
    const world = matchWorld({ restAt: 0 })
    const { proc, of } = started(observer, world)
    proc.line(tick(2, { phase: 'running' }))
    proc.line({ type: 'finished', tNanos: 10 * MS, reason: 'returned' })
    expect(observer.fns.filter((fn) => fn === 'stop')).toHaveLength(1)
    const stop = observer.calls.find((c) => c.fn === 'stop')!
    expect(stop.tNanos).toBe(10 * MS)
    expect(stop.startNanos).toBe(5 * MS)
    // stop → settle 틱 observe → finish
    expect(observer.fns.slice(-3)).toEqual(['stop', 'observe', 'finish'])
    expect(of('finished').map((e) => e.reason)).toEqual(['returned'])
    const match = of('match')
    expect(match.at(-1)).toMatchObject({ final: true })
  })

  it('관측기가 던지면 worldError를 한 번 알리고 그 뒤로 경기 이벤트를 보내지 않는다(실행은 계속된다)', () => {
    const observer = new FakeObserver()
    observer.throwOn = 'observe'
    const world = matchWorld({ restAt: 0 })
    const { proc, of } = setup({ world: world.world, match: { observer, ...MATCH } })
    boot(proc)
    proc.line(tick(0))
    proc.line(tick(1))
    proc.line(tick(2))
    expect(of('simNotice')).toHaveLength(1)
    expect(of('simNotice')[0]).toMatchObject({
      code: 'worldError',
      params: { detail: 'match observe: Error: fake observe failure' }
    })
    expect(proc.replies().map((reply) => reply.tick)).toEqual([0, 1, 2])
    proc.line({ type: 'finished', tNanos: 10 * MS, reason: 'stopped' })
    expect(of('match')).toEqual([])
    expect(of('finished')).toHaveLength(1)
  })
})

describe('SidecarSession 경기 관측기: match 이벤트', () => {
  it('관측기가 없으면 match 이벤트도 정지 대기도 없다(세계의 matchView·atRest를 부르지 않는다)', () => {
    const world = matchWorld({ restAt: 0 })
    let atRestCalls = 0
    const spy = world.world.atRest!
    world.world.atRest = () => {
      atRestCalls++
      return spy()
    }
    const { proc, of, events } = setup({ world: world.world })
    boot(proc)
    proc.line(tick(0))
    proc.line(tick(1, { phase: 'running' }))
    proc.line({ type: 'finished', tNanos: 5 * MS, reason: 'stopped' })
    expect(of('match')).toEqual([])
    expect(world.matchViews()).toBe(0)
    expect(atRestCalls).toBe(0)
    // 한 틱 더(settleWorld)뿐
    expect(world.steps.map((t) => t / MS)).toEqual([0, 5, 10])
    expect(events.some((event) => 'judging' in event)).toBe(false)
  })

  it('관측기가 있어도 세계가 matchView를 모르면 관측하지 않고 경기 이벤트가 없다', () => {
    const observer = new FakeObserver()
    const world = matchWorld({ noMatchView: true })
    const { proc, of } = started(observer, world)
    proc.line({ type: 'finished', tNanos: 5 * MS, reason: 'stopped' })
    expect(observer.calls).toEqual([])
    expect(of('match')).toEqual([])
    expect(of('finished')).toHaveLength(1)
  })

  it('틱을 받지 못한 실행(컴파일 실패)에는 경기 이벤트가 없다', () => {
    const observer = new FakeObserver()
    const { proc, of } = setup({ match: { observer, ...MATCH }, world: matchWorld().world })
    proc.line({ type: 'hello', protocol: SIDECAR_PROTOCOL_VERSION, runtime: 'test', java: '21' })
    proc.line({ type: 'finished', tNanos: 0, reason: 'compileFailed' })
    expect(observer.calls).toEqual([])
    expect(of('match')).toEqual([])
  })

  it('첫 틱에 pre 상태를 보내고, 바뀐 것이 없으면(단계·초·점수 같음) 더 보내지 않는다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc, of, clock } = setup({ world: world.world, match: { observer, ...MATCH } })
    boot(proc)
    proc.line(tick(0))
    expect(of('match')).toHaveLength(1)
    expect(of('match')[0]).toMatchObject({
      type: 'match',
      runId: 'run-1',
      tNanos: 0,
      clock: { phase: 'pre', seconds: 0 },
      events: []
    })
    for (let k = 1; k < 50; k++) {
      proc.line(tick(k))
      clock.advance(5)
    }
    expect(of('match')).toHaveLength(1)
  })

  it('START: 단계가 pre → teleop로 바뀌는 순간 phase 사건을 실어 바로 보낸다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { of } = started(observer, world)
    const match = of('match')
    expect(match.map((event) => event.clock.phase)).toEqual(['pre', 'teleop'])
    expect(match[1].events).toEqual([{ kind: 'phase', tNanos: 5 * MS, phase: 'teleop' }])
    expect(match[1].tNanos).toBe(5 * MS)
  })

  it('점수가 틱마다 바뀌어도 100 ms(실제 시간)보다 자주 보내지 않고, 마지막 값은 간격 뒤에 보낸다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc, clock, of, stamps, events } = started(observer, world)
    const base = of('match').length
    // 1초(실제) 동안 5 ms마다 틱, 틱마다 점수가 바뀐다
    for (let k = 2; k < 202; k++) {
      observer.script.set(k * TICK_NANOS, { total: k })
      proc.line(tick(k, { phase: 'running' }))
      clock.advance(5)
    }
    clock.advance(100)
    const sent = of('match').slice(base)
    expect(sent.length).toBeGreaterThanOrEqual(8)
    expect(sent.length).toBeLessThanOrEqual(12)
    // 사건 없는 평시 전송 사이의 실제 간격 ≥ 100 ms
    const times = events
      .map((event, i) => [event, stamps[i]] as const)
      .filter(([event]) => event.type === 'match')
      .slice(base)
      .map(([, at]) => at)
    for (let i = 1; i < times.length; i++)
      expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(100)
    // 마지막 틱의 점수까지 나갔다(간격 뒤 타이머가 최신 값을 보낸다)
    expect(sent.at(-1)?.score.red.total).toBe(201)
  })

  it('경기 시계의 초가 바뀌면(점수가 같아도) 간격을 두고 보내고, 바뀐 것이 없으면 보내지 않는다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc, clock, of } = started(observer, world)
    const base = of('match').length
    // 같은 초 안(START 5 ms 뒤 0.8 s까지): 초가 같다
    for (let k = 2; k < 12; k++) {
      proc.line(tick(k, { phase: 'running' }))
      clock.advance(150)
    }
    expect(of('match').length).toBe(base)
    // 1초 뒤 첫 틱: 초가 바뀌었다
    proc.line(tick(201, { phase: 'running' }))
    expect(of('match').length).toBe(base + 1)
    expect(Math.floor(of('match').at(-1)!.clock.seconds)).toBe(1)
  })

  it('사건은 쌓여 있다가 빠짐없이 순서대로 나가고(간격과 관계없이 바로), 모두 한 번씩만 나간다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc, of } = started(observer, world)
    const tip = (t: number): MatchEvent => ({
      kind: 'tip',
      tNanos: t,
      seconds: 1,
      hive: 'red',
      phase: 'teleop',
      points: 20
    })
    // 실제 시각이 전혀 흐르지 않아도(같은 ms) 사건이 있는 틱은 바로 나간다
    observer.script.set(2 * TICK_NANOS, { events: [tip(2 * TICK_NANOS)] })
    observer.script.set(3 * TICK_NANOS, { events: [tip(3 * TICK_NANOS), tip(3 * TICK_NANOS + 1)] })
    observer.script.set(4 * TICK_NANOS, { total: 40 })
    for (let k = 2; k < 6; k++) proc.line(tick(k, { phase: 'running' }))
    const events = of('match').flatMap((event) => event.events)
    expect(events.filter((e) => e.kind === 'tip').map((e) => e.tNanos)).toEqual([
      2 * TICK_NANOS,
      3 * TICK_NANOS,
      3 * TICK_NANOS + 1
    ])
  })

  it('일시 정지하면 간격을 기다리던 최신 상태를 바로 보낸다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc, clock, of, session, events, stamps } = started(observer, world)
    clock.advance(200)
    // 틱 2는 간격이 지난 뒤라 바로 나가고, 5 ms 뒤 틱 3은 간격 안이라 타이머로 기다린다
    observer.script.set(2 * TICK_NANOS, { total: 7 })
    observer.script.set(3 * TICK_NANOS, { total: 9 })
    proc.line(tick(2, { phase: 'running' }))
    expect(of('match').at(-1)?.score.red.total).toBe(7)
    clock.advance(5)
    proc.line(tick(3, { phase: 'running' }))
    expect(of('match').at(-1)?.score.red.total).toBe(7)
    clock.advance(10)
    const before = of('match').length
    session.command({ type: 'pause', paused: true })
    // 기다리던 9가 일시 정지 때(실제 시각 215 ms)에 나갔다. 간격을 다 기다리지 않는다
    expect(of('match').length).toBe(before + 1)
    expect(of('match').at(-1)?.score.red.total).toBe(9)
    const last = events.findLastIndex((event) => event.type === 'match')
    expect(stamps[last]).toBe(215)
    // 타이머는 남지 않아 더 나가지 않는다
    clock.advance(500)
    expect(of('match').length).toBe(before + 1)
  })

  it('Step이 멈출 때도 기다리던 최신 상태를 바로 보낸다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc, clock, of, session } = started(observer, world)
    clock.advance(200)
    session.command({ type: 'pause', paused: true })
    // 일시 정지 중 도착한 틱 3은 답하지 않고 둔다. 틱 3·4에서 점수가 바뀐다
    observer.script.set(3 * TICK_NANOS, { total: 9 })
    observer.script.set(4 * TICK_NANOS, { total: 11 })
    proc.line(tick(3, { phase: 'running', loops: 3 }))
    clock.advance(5)
    const sentAt3 = of('match').at(-1)!.score.red.total
    // Step: 둔 틱에 답하고, 루프 수가 늘어난 틱(4)에서 멈춘다 → 그 틱의 점수가 간격을 기다리지 않고 나간다
    session.command({ type: 'step' })
    proc.line(tick(4, { phase: 'running', loops: 4 }))
    expect(of('match').at(-1)?.score.red.total).toBe(11)
    expect(sentAt3).toBeLessThanOrEqual(11)
    clock.advance(500)
    expect(of('match').at(-1)?.score.red.total).toBe(11)
  })
})

describe('SidecarSession 경기 관측기: 판정 중과 final', () => {
  it('STOP이 적용된 틱부터 마지막 이벤트 전까지 judging, 마지막 하나만 final(judging 없음)이고 finished 전에 나간다', () => {
    const observer = new FakeObserver()
    const world = matchWorld({ restAt: 8 * TICK_NANOS })
    const context = started(observer, world)
    const { proc, of, events } = context
    proc.line(tick(2, { phase: 'running' }))
    const before = of('match').length
    stopAndFinish(context, 3)
    const after = of('match').slice(before)
    // STOP 전에는 judging이 없다
    expect(
      of('match')
        .slice(0, before)
        .some((e) => e.judging)
    ).toBe(false)
    // STOP이 적용된 틱의 이벤트: judging + ended phase 사건
    expect(after[0]).toMatchObject({ judging: true, clock: { phase: 'ended' } })
    expect(after[0].events).toEqual([{ kind: 'phase', tNanos: 3 * TICK_NANOS, phase: 'ended' }])
    // 마지막 하나만 final
    expect(after.filter((e) => e.final === true)).toHaveLength(1)
    const last = after.at(-1)!
    expect(last.final).toBe(true)
    expect(last.judging).toBeUndefined()
    expect(last.events.map((e) => e.kind)).toEqual(['final'])
    expect(after.slice(0, -1).every((e) => e.judging === true && e.final === undefined)).toBe(true)
    // 순서: 마지막 match가 phase finished·finished 앞에 있다
    const index = (type: PlayEvent['type'], from = 0): number =>
      events.findIndex((event, i) => i >= from && event.type === type)
    const matchFinal = events.lastIndexOf(last)
    expect(matchFinal).toBeGreaterThan(-1)
    expect(index('finished')).toBeGreaterThan(matchFinal)
    expect(
      events.findIndex((e, i) => i > matchFinal && e.type === 'phase' && e.phase === 'finished')
    ).toBeGreaterThan(matchFinal)
    // finished.tNanos는 STOP 때의 시각 그대로(정지 대기가 시계를 늘리지 않는다)
    expect(of('finished')[0].tNanos).toBe(4 * TICK_NANOS)
  })

  it('final 이벤트의 시계·점수는 관측기의 마지막 값이다(final 사건의 점수와 같다)', () => {
    const observer = new FakeObserver()
    const world = matchWorld({ restAt: 0 })
    const context = started(observer, world)
    observer.script.set(3 * TICK_NANOS, { total: 42 })
    context.proc.line(tick(2, { phase: 'running' }))
    context.proc.line(tick(3, { phase: 'running' }))
    context.proc.line({ type: 'finished', tNanos: 15 * MS, reason: 'returned' })
    const last = context.of('match').at(-1)!
    expect(last.final).toBe(true)
    expect(last.score).toEqual(observer.score())
    expect(last.score.red.total).toBe(42)
    expect(last.events.find((e) => e.kind === 'final')).toMatchObject({ score: last.score })
  })
})

describe('SidecarSession 정지 대기(atRest)', () => {
  const finishWith = (
    worldOptions: Parameters<typeof matchWorld>[0],
    sessionOptions: Partial<SessionOptions> = {}
  ): {
    observer: FakeObserver
    world: FakeWorld
    context: ReturnType<typeof setup>
  } => {
    const observer = new FakeObserver()
    const world = matchWorld(worldOptions)
    const context = started(observer, world, sessionOptions)
    context.proc.line(tick(2, { phase: 'running' }))
    context.proc.line({ type: 'finished', tNanos: 10 * MS, reason: 'stopped' })
    return { observer, world, context }
  }

  it('settle 틱에서 이미 멈춰 있으면 더 돌리지 않고 같은 호출 안에서 끝난다(관측기 없는 실행처럼)', () => {
    const { world, context } = finishWith({ restAt: 0 })
    expect(world.steps.map((t) => t / MS)).toEqual([0, 5, 10, 15])
    expect(context.of('finished')).toHaveLength(1)
    // 정지 대기 타이머가 남지 않는다
    context.clock.advance(5000)
    expect(world.steps).toHaveLength(4)
  })

  it('atRest가 될 때까지 마지막 출력으로 같은 틱 간격으로 돌린다(그 틱까지만, 끝 시각은 그대로)', () => {
    const outputs: Record<string, DeviceValues> = { m: { power: 0, enabled: false } }
    const observer = new FakeObserver()
    const seen: Record<string, DeviceValues>[] = []
    const world = matchWorld({ restAt: 40 * MS })
    const step = world.world.step
    world.world.step = (t, o) => {
      seen.push(o)
      return step(t, o)
    }
    const context = started(observer, world)
    context.proc.line(tick(2, { phase: 'running', outputs }))
    context.proc.line({ type: 'finished', tNanos: 10 * MS, reason: 'stopped' })
    // settle(15 ms) 뒤로 20·25·…·40 ms까지(40 ms 틱에서 쉼)
    expect(world.steps.map((t) => t / MS)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40])
    // 모두 마지막 틱의 출력으로
    expect(seen.slice(3).every((o) => JSON.stringify(o) === JSON.stringify(outputs))).toBe(true)
    expect(seen).toHaveLength(9)
    expect(context.of('finished')[0].tNanos).toBe(10 * MS)
    // 관측기는 그 틱마다 관측했고, 마지막이 finish다
    expect(observer.calls.filter((c) => c.fn === 'observe').at(-1)?.tNanos).toBe(40 * MS)
    expect(observer.fns.at(-1)).toBe('finish')
    expect(observer.calls.at(-1)?.tNanos).toBe(40 * MS)
  })

  it('쉬지 않으면 가상 10초에서 멈춘다(2000틱), 묶음마다 이벤트 루프에 양보한다', () => {
    let yields = 0
    const observer = new FakeObserver()
    const world = matchWorld()
    const context = started(observer, world)
    const clock = context.clock
    const original = clock.setTimeout
    clock.setTimeout = (fn, ms) => {
      if (ms === 0) yields++
      return original(fn, ms)
    }
    context.proc.line(tick(2, { phase: 'running' }))
    context.proc.line({ type: 'finished', tNanos: 10 * MS, reason: 'stopped' })
    // 첫 묶음(100틱)까지만 돌렸고 finished는 아직이다
    expect(world.steps).toHaveLength(3 + 1 + 100)
    expect(context.of('finished')).toEqual([])
    expect(context.of('match').at(-1)).toMatchObject({ judging: true })
    expect(context.session.finished).toBe(false)
    clock.advance(0)
    // settle(15 ms) + 2000틱 = 10 015 ms
    expect(world.steps.at(-1)).toBe(15 * MS + REST_WAIT_NANOS)
    expect(world.steps).toHaveLength(3 + 1 + 2000)
    expect(yields).toBeGreaterThanOrEqual(19)
    expect(context.of('finished')).toHaveLength(1)
    expect(context.session.finished).toBe(true)
    expect(observer.fns.at(-1)).toBe('finish')
  })

  it('정지 대기 동안 명령·사이드카 줄·kill 시간 초과는 받지 않고, 프로세스가 끝나도 대기는 이어진다', async () => {
    const { world, context, observer } = finishWith({})
    const { session, proc, of } = context
    expect(session.finished).toBe(false)
    const steps = world.steps.length
    session.command({ type: 'stop' })
    session.command({ type: 'start' })
    session.command({ type: 'pause', paused: true })
    proc.line(tick(9, { phase: 'stopping' }))
    proc.line({
      type: 'telemetry',
      tNanos: 50 * MS,
      frame: { lines: ['x'], log: [], format: 'classic' }
    })
    expect(world.steps).toHaveLength(steps)
    expect(of('telemetry')).toEqual([])
    // 사이드카가 끝나도(Runtime.halt) 대기는 계속되고 done은 대기가 끝난 뒤에 풀린다
    let done = false
    void session.done.then(() => (done = true))
    proc.exit(0)
    await Promise.resolve()
    expect(done).toBe(false)
    expect(of('finished')).toEqual([])
    context.clock.advance(0)
    await Promise.resolve()
    expect(of('finished').map((e) => e.reason)).toEqual(['stopped'])
    expect(done).toBe(true)
    expect(observer.fns.at(-1)).toBe('finish')
  })

  it('정지 대기 중 정리(dispose)는 기다리지 않고 지금 상태로 끝낸다(finish·final·finished, 더 돌리지 않음)', async () => {
    const { world, context, observer } = finishWith({})
    const { session, of, proc } = context
    const steps = world.steps.length
    expect(of('finished')).toEqual([])
    const done = session.dispose()
    expect(of('finished').map((e) => e.reason)).toEqual(['stopped'])
    expect(of('match').at(-1)).toMatchObject({ final: true })
    expect(observer.fns.filter((fn) => fn === 'finish')).toHaveLength(1)
    expect(world.steps).toHaveLength(steps)
    // 대기 타이머는 남지 않는다
    context.clock.advance(5000)
    expect(world.steps).toHaveLength(steps)
    proc.exit(0)
    await done
  })

  it('정리가 먼저 와 있으면(dispose 뒤 끝남) 정지 대기 없이 끝난다', () => {
    const observer = new FakeObserver()
    const world = matchWorld()
    const { proc, session, of } = started(observer, world)
    proc.line(tick(2, { phase: 'running' }))
    void session.dispose()
    proc.line({ type: 'finished', tNanos: 10 * MS, reason: 'terminated' })
    expect(world.steps.map((t) => t / MS)).toEqual([0, 5, 10, 15])
    expect(of('finished')).toHaveLength(1)
    expect(of('match').at(-1)).toMatchObject({ final: true })
  })

  it('정지 대기 중 세계가 던지면 worldError를 한 번 알리고 있는 것으로 끝낸다', () => {
    const observer = new FakeObserver()
    const world = matchWorld({ failAfter: 25 * MS })
    const context = started(observer, world)
    context.proc.line(tick(2, { phase: 'running' }))
    context.proc.line({ type: 'finished', tNanos: 10 * MS, reason: 'stopped' })
    const notices = context.of('simNotice')
    expect(notices).toHaveLength(1)
    expect(notices[0]).toMatchObject({
      code: 'worldError',
      params: { detail: 'Error: bad 30000000' }
    })
    expect(context.of('finished')).toHaveLength(1)
    expect(observer.fns.at(-1)).toBe('finish')
    expect(context.of('match').at(-1)).toMatchObject({ final: true })
    // 던진 틱 뒤로는 돌리지 않는다
    expect(world.steps.at(-1)).toBe(30 * MS)
  })

  it('atRest가 던지면 worldError를 한 번 알리고 멈춘 것으로 본다', () => {
    const { context, observer } = finishWith({ atRestThrows: true })
    expect(context.of('simNotice').map((e) => e.params.detail)).toEqual(['Error: atRest failure'])
    expect(context.of('finished')).toHaveLength(1)
    expect(observer.fns.at(-1)).toBe('finish')
  })

  it('세계가 atRest를 모르면(관측기는 있음) 정지 대기 없이 settle 한 틱뒤 끝난다', () => {
    const { world, context, observer } = finishWith({ noAtRest: true })
    expect(world.steps.map((t) => t / MS)).toEqual([0, 5, 10, 15])
    expect(context.of('finished')).toHaveLength(1)
    expect(observer.fns.at(-1)).toBe('finish')
    expect(context.of('match').at(-1)).toMatchObject({ final: true })
  })

  it('끝에서 settle 틱을 세계가 던지면 정지 대기 없이 끝난다', () => {
    const { world, context } = finishWith({ failAfter: 10 * MS })
    expect(world.steps.map((t) => t / MS)).toEqual([0, 5, 10, 15])
    expect(context.of('finished')).toHaveLength(1)
  })

  it('정지 대기 동안 입력·자세는 마지막 틱의 것이 아니라 대기 뒤 상태로 devices·pose가 한 번 더 나간다', () => {
    const observer = new FakeObserver()
    let t = 0
    const world: SimWorld = {
      step: (tNanos) => {
        t = tNanos
        return { m: { position: Math.round(tNanos / MS) } }
      },
      pose: () => ({ x: t / 1e9, y: 0, yaw: 0, blocked: false }),
      drainNotices: () => [],
      matchView: () => VIEW,
      atRest: () => t >= 60 * MS
    }
    const context = setup({ world, match: { observer, ...MATCH } })
    boot(context.proc)
    context.proc.line(tick(0))
    context.session.command({ type: 'start' })
    context.proc.line(tick(1, { phase: 'running' }))
    context.proc.line({ type: 'finished', tNanos: 5 * MS, reason: 'stopped' })
    expect(context.of('pose').at(-1)?.tNanos).toBe(60 * MS)
    expect(context.of('devices').at(-1)?.inputs).toEqual({ m: { position: 60 } })
    expect(context.of('finished')[0].tNanos).toBe(5 * MS)
  })
})

describe('SidecarSession TeleOp 2:00 자동 정지', () => {
  // START 틱(0.1 s) 뒤 지정한 시각(ms)의 틱들을 차례로 보내고 답의 events와 관측기를 돌려준다
  function drive(
    session: Partial<SessionOptions>,
    match: { stopTeleopAtEnd: boolean; teleopSeconds: number },
    times: number[]
  ): { replies: string[][]; observer: FakeObserver } {
    const observer = new FakeObserver()
    const context = setup({
      world: matchWorld({ restAt: 0 }).world,
      match: { observer, ...match },
      ...session
    })
    boot(context.proc)
    context.proc.line(tick(0))
    context.session.command({ type: 'start' })
    context.proc.line(tick(1, { tNanos: 100 * MS }))
    context.proc.line({ type: 'state', tNanos: 100 * MS, phase: 'running' })
    times.forEach((ms, i) => context.proc.line(tick(2 + i, { tNanos: ms * MS, phase: 'running' })))
    return { replies: context.proc.replies().map((reply) => reply.events), observer }
  }

  // START 틱 100 ms 뒤 120초가 되는 틱은 120 100 ms
  const TELEOP_TIMES = [60_000, 120_099, 120_100, 120_105]

  it('설정을 켜면 START 뒤 가상 120초가 된 틱의 답에 STOP을 싣고 그 틱에 stop을 한 번 부른다', () => {
    const { replies, observer } = drive(
      {},
      { stopTeleopAtEnd: true, teleopSeconds: 120 },
      TELEOP_TIMES
    )
    expect(replies).toEqual([[], ['start'], [], [], ['stop'], []])
    const stops = observer.calls.filter((c) => c.fn === 'stop')
    expect(stops).toHaveLength(1)
    expect(stops[0].tNanos).toBe(120_100 * MS)
    expect(stops[0].startNanos).toBe(100 * MS)
  })

  it('설정이 꺼져 있으면 멈추지 않는다', () => {
    const { replies, observer } = drive(
      {},
      { stopTeleopAtEnd: false, teleopSeconds: 120 },
      TELEOP_TIMES
    )
    expect(replies.flat()).toEqual(['start'])
    expect(observer.fns).not.toContain('stop')
  })

  it('시즌의 TELEOP 길이(teleopSeconds)를 따른다', () => {
    const { replies } = drive(
      {},
      { stopTeleopAtEnd: true, teleopSeconds: 10 },
      [10_099, 10_100, 10_105]
    )
    expect(replies).toEqual([[], ['start'], [], ['stop'], []])
  })

  it('Autonomous OpMode는 TeleOp 규칙으로 멈추지 않는다(세션 옵션이 켜져 있어도)', () => {
    const { replies } = drive(
      { flavor: 'Autonomous', autoStopAutonomous: false },
      { stopTeleopAtEnd: true, teleopSeconds: 120 },
      TELEOP_TIMES
    )
    expect(replies.flat()).toEqual(['start'])
  })

  it('Autonomous 30초 자동 정지는 그대로이고 그 틱에 stop을 부른다', () => {
    const { replies, observer } = drive(
      { flavor: 'Autonomous' },
      { stopTeleopAtEnd: false, teleopSeconds: 120 },
      [20_000, 30_099, 30_100, 30_105]
    )
    expect(replies).toEqual([[], ['start'], [], [], ['stop'], []])
    expect(observer.calls.filter((c) => c.fn === 'stop').map((c) => c.tNanos)).toEqual([
      30_100 * MS
    ])
  })

  it('관측기가 없는 TeleOp는 멈추지 않는다', () => {
    const { proc, session } = setup({ world: matchWorld({ restAt: 0 }).world })
    boot(proc)
    proc.line(tick(0))
    session.command({ type: 'start' })
    proc.line(tick(1, { tNanos: 100 * MS }))
    proc.line(tick(2, { tNanos: 120_100 * MS, phase: 'running' }))
    expect(proc.replies().flatMap((reply) => reply.events)).toEqual(['start'])
  })
})

// ---- 6d-1 리뷰 수정: 정지 대기의 실제 시간 묶음·START 전 끝·fail safe 출력·마무리 예외 ----

describe('SidecarSession 정지 대기: 리뷰 수정', () => {
  // 세계 틱 하나가 실제 시간으로 ms만큼 걸리는 것처럼 가짜 시계의 now()만 민다(타이머 시각 time은 그대로라 advance가 되돌지 않는다)
  class CostClock extends FakeClock {
    cost = 0
    override now = (): number => this.time + this.cost
  }
  function slowWorld(clock: CostClock, costMs: number): FakeWorld {
    const fake = matchWorld({ restAt: Infinity })
    const step = fake.world.step
    fake.world.step = (tNanos, outputs) => {
      clock.cost += costMs
      return step(tNanos, outputs)
    }
    return fake
  }

  it('한 묶음은 실제 시간 한도를 넘으면 끊고 양보한다(틱이 비쌀수록 묶음이 짧다)', () => {
    const observer = new FakeObserver()
    const clock = new CostClock()
    const fake = slowWorld(clock, 4)
    const context = setup({ clock, world: fake.world, match: { observer, ...MATCH } })
    boot(context.proc)
    context.proc.line(tick(0))
    context.session.command({ type: 'start' })
    context.proc.line(tick(1))
    context.proc.line({ type: 'state', tNanos: 1 * TICK_NANOS, phase: 'running' })
    stopAndFinish(context, 2)
    // 첫 묶음(finished 줄 안)은 한도(10 ms)를 넘은 3틱(각 4 ms)에서 끊긴다: settle 한 틱 + 3틱(앞의 틱 넷은 사이드카 틱)
    expect(fake.steps.length - 4).toBe(1 + 3)
    expect(context.session.finished).toBe(false)
    expect(clock.pendingTimers).toBeGreaterThan(0)
    // 나머지 묶음도 모두 짧고(양보 타이머가 틱 3개마다 걸린다), 결국 10 s 한도에서 끝난다
    let yields = 0
    const schedule = clock.setTimeout
    clock.setTimeout = (fn, ms) => {
      yields++
      return schedule(fn, ms)
    }
    let rounds = 0
    while (!context.session.finished && clock.pendingTimers > 0 && rounds < 10) {
      clock.advance(0)
      rounds++
    }
    expect(context.session.finished).toBe(true)
    // 100틱 묶음이면 약 20번인 양보가 3틱 묶음이라 600번 넘는다
    expect(yields).toBeGreaterThan(600)
    expect(fake.steps.at(-1)).toBeLessThanOrEqual(4 * TICK_NANOS + REST_WAIT_NANOS)
  })

  it('가짜 시계처럼 시간이 멈춰 있으면 틱 수 한도(100틱)만 적용된다', () => {
    const observer = new FakeObserver()
    const fake = matchWorld({ restAt: Infinity })
    const context = setup({ world: fake.world, match: { observer, ...MATCH } })
    boot(context.proc)
    context.proc.line(tick(0))
    context.session.command({ type: 'start' })
    context.proc.line(tick(1))
    context.proc.line({ type: 'state', tNanos: 1 * TICK_NANOS, phase: 'running' })
    stopAndFinish(context, 2)
    // 사이드카 틱 넷 + settle 한 틱 + 한 묶음 100틱
    expect(fake.steps.length).toBe(4 + 1 + 100)
  })

  it('START 전에 STOP·끝남: 경기가 아니라서 stop·finish·정지 대기·final이 없다', () => {
    const observer = new FakeObserver()
    const fake = matchWorld({ restAt: Infinity })
    const context = setup({ world: fake.world, match: { observer, ...MATCH } })
    boot(context.proc)
    context.proc.line(tick(0))
    context.proc.line(tick(1))
    context.session.command({ type: 'stop' })
    context.proc.line(tick(2))
    context.proc.line({ type: 'state', tNanos: 2 * TICK_NANOS, phase: 'stopping' })
    context.proc.line(tick(3, { phase: 'stopping' }))
    const stepsBefore = fake.steps.length
    context.proc.line({ type: 'finished', tNanos: 3 * TICK_NANOS, reason: 'stopped' })
    expect(context.session.finished).toBe(true)
    // settle 한 틱만(정지 대기 없음)
    expect(fake.steps.length - stepsBefore).toBe(1)
    expect(observer.fns).not.toContain('stop')
    expect(observer.fns).not.toContain('finish')
    const matches = context.of('match')
    expect(matches.some((m) => m.final === true || m.judging === true)).toBe(false)
    expect(matches.every((m) => m.clock.phase === 'pre')).toBe(true)
    expect(context.events.at(-1)?.type).toBe('finished')
  })

  it('프로세스 충돌·stall 종료(사이드카 fail safe 없음)에서는 정지 대기가 fail safe 출력으로 돈다', () => {
    const driving = {
      motor: { enabled: true, power: 0.5, velocity: 120, mode: 'RUN_USING_ENCODER' }
    }
    const servo = { arm: { pwm: true, pulseUs: 1500 } }
    const seen: Record<string, DeviceValues>[] = []
    const observer = new FakeObserver()
    const fake = matchWorld({ restAt: 60 * TICK_NANOS })
    const step = fake.world.step
    fake.world.step = (tNanos, outputs) => {
      seen.push(outputs)
      return step(tNanos, outputs)
    }
    const context = setup({ world: fake.world, match: { observer, ...MATCH } })
    boot(context.proc)
    context.proc.line(tick(0, { outputs: { ...driving, ...servo } }))
    context.session.command({ type: 'start' })
    context.proc.line(tick(1, { phase: 'running', outputs: { ...driving, ...servo } }))
    context.proc.line({ type: 'state', tNanos: 1 * TICK_NANOS, phase: 'running' })
    context.proc.line(tick(2, { phase: 'running', outputs: { ...driving, ...servo } }))
    context.proc.exit(1)
    while (!context.session.finished && context.clock.pendingTimers > 0) context.clock.advance(0)
    expect(context.session.finished).toBe(true)
    expect(context.of('finished')[0].reason).toBe('crashed')
    // 틱마다 세계에 준 출력(앞 셋)은 사이드카의 것이고, settle 틱부터는 fail safe다: 모터 꺼짐·power 0, 서보 PWM 끔
    const settle = seen[3]
    expect(settle).toEqual(seen[2])
    const rest = seen[4]
    expect(rest.motor).toEqual({
      enabled: false,
      power: 0,
      velocity: null,
      mode: 'RUN_USING_ENCODER'
    })
    expect(rest.arm).toEqual({ pwm: false, pulseUs: 1500 })
    // 정상 STOP(stopping 틱)은 사이드카가 이미 꺼 둔 출력 그대로다
    const normalObserver = new FakeObserver()
    const normalSeen: Record<string, DeviceValues>[] = []
    const normalWorld = matchWorld({ restAt: 60 * TICK_NANOS })
    const normalStep = normalWorld.world.step
    normalWorld.world.step = (tNanos, outputs) => {
      normalSeen.push(outputs)
      return normalStep(tNanos, outputs)
    }
    const normal = setup({
      world: normalWorld.world,
      match: { observer: normalObserver, ...MATCH }
    })
    boot(normal.proc)
    normal.proc.line(tick(0))
    normal.session.command({ type: 'start' })
    normal.proc.line(tick(1, { phase: 'running' }))
    normal.proc.line({ type: 'state', tNanos: 1 * TICK_NANOS, phase: 'running' })
    normal.session.command({ type: 'stop' })
    normal.proc.line(tick(2, { phase: 'running', outputs: driving }))
    normal.proc.line({ type: 'state', tNanos: 2 * TICK_NANOS, phase: 'stopping' })
    const stopping = {
      motor: { enabled: false, power: 0, velocity: null, mode: 'RUN_USING_ENCODER' }
    }
    normal.proc.line(tick(3, { phase: 'stopping', outputs: stopping }))
    normal.proc.line({ type: 'finished', tNanos: 3 * TICK_NANOS, reason: 'stopped' })
    while (!normal.session.finished && normal.clock.pendingTimers > 0) normal.clock.advance(0)
    expect(normalSeen.at(-1)).toEqual(stopping)
  })

  it('마무리(final 전송)가 던져도 finished를 한 번 보내고 done이 풀린다(컨트롤러가 갇히지 않는다)', async () => {
    const observer = new FakeObserver()
    const fake = matchWorld({ restAt: 0 })
    let armed = true
    const base: PlayEvent[] = []
    const context = setup({
      world: fake.world,
      match: { observer, ...MATCH },
      emit: (event) => {
        if (armed && event.type === 'match' && event.final === true) {
          armed = false
          throw new Error('emit failure')
        }
        base.push(event)
      }
    })
    boot(context.proc)
    context.proc.line(tick(0))
    context.session.command({ type: 'start' })
    context.proc.line(tick(1))
    context.proc.line({ type: 'state', tNanos: 1 * TICK_NANOS, phase: 'running' })
    stopAndFinish(context, 2)
    while (!context.session.finished && context.clock.pendingTimers > 0) context.clock.advance(0)
    expect(context.session.finished).toBe(true)
    expect(base.filter((e) => e.type === 'finished')).toHaveLength(1)
    expect(base.at(-1)?.type).toBe('finished')
    context.proc.exit(0)
    await context.session.done
  })
})
