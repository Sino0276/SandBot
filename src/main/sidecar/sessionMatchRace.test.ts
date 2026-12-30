import { describe, expect, it } from 'vitest'
import type { PlayEvent, PlayMatchOptions } from '../../shared/play'
import { driveMatchRun, TICK, tipWorld, churnScene, spinOutputs } from './matchSessionKit'
import { REST_WAIT_NANOS } from './session'
import { PhysicsWorld } from '../../shared/sim/world'

// 6d-1 통합 I2(경주·정리): 정지 대기(finishing) 중에 오는 것들 — 명령, 사이드카 출력, 프로세스 끝, dispose — 과 STOP 없이 끝나는
// 실행이 진짜 세션·세계·관측기에서 설계대로 끝나는지 본다. 모든 경우 finished가 정확히 한 번이고 마지막 이벤트이며, final이
// 그 앞에 하나 있고, 정지 대기를 마친 뒤에는 세계를 더 돌리지 않는다.

type MatchEventOf = Extract<PlayEvent, { type: 'match' }>
const matchesOf = (events: readonly PlayEvent[]): MatchEventOf[] =>
  events.filter((event): event is MatchEventOf => event.type === 'match')

const ON: PlayMatchOptions = { alliance: 'red', scoring: true, stopTeleopAtEnd: false }

// 쉬지 않는 장면(정지 대기가 여러 묶음을 돈다): 제자리 회전 + 공 30개
function restless(): ReturnType<typeof driveMatchRun> {
  const { spec, initial } = churnScene(30)
  return driveMatchRun({
    world: new PhysicsWorld(spec, { elements: { initial } }),
    spec,
    match: ON,
    runTicks: 100,
    outputs: () => spinOutputs(),
    pumpRest: false
  })
}

function expectCleanEnd(events: readonly PlayEvent[]): void {
  expect(events.filter((e) => e.type === 'finished')).toHaveLength(1)
  expect(events[events.length - 1].type).toBe('finished')
  const matches = matchesOf(events)
  expect(matches.filter((m) => m.final === true)).toHaveLength(1)
  expect(matches[matches.length - 1].final).toBe(true)
}

describe('I2 경주: 정지 대기 중에 오는 것', () => {
  it('정상 끝: finished가 마지막 이벤트이고 final이 하나다(공 장면·쉬지 않는 장면·관측기 없는 장면)', () => {
    const scene = tipWorld()
    expectCleanEnd(
      driveMatchRun({ world: scene.world, spec: scene.spec, match: ON, runTicks: 300 }).events
    )
    const churn = churnScene(30)
    const run = driveMatchRun({
      world: new PhysicsWorld(churn.spec, { elements: { initial: churn.initial } }),
      spec: churn.spec,
      match: ON,
      runTicks: 100,
      outputs: () => spinOutputs()
    })
    expectCleanEnd(run.events)
    const plain = tipWorld()
    const events = driveMatchRun({ world: plain.world, spec: plain.spec, runTicks: 100 }).events
    expect(events[events.length - 1].type).toBe('finished')
    expect(events.filter((e) => e.type === 'match')).toEqual([])
  }, 120_000)

  it('사이드카가 정지 대기 중에 보내는 줄(tick·finished)은 무시한다: 세계를 더 돌리지 않고 finished도 한 번이다', () => {
    const run = restless()
    expect(run.session.finished).toBe(false)
    const stepsBefore = run.steps()
    run.proc.line({
      type: 'tick',
      tick: 999,
      tNanos: 999 * TICK,
      phase: 'stopping',
      loops: 1,
      outputs: {}
    })
    run.proc.line({ type: 'finished', tNanos: 5, reason: 'returned' })
    expect(run.steps()).toBe(stepsBefore)
    while (!run.session.finished && run.clock.pendingTimers > 0) run.clock.advance(0)
    expect(run.session.finished).toBe(true)
    expectCleanEnd(run.events)
    const finished = run.events.find((e) => e.type === 'finished')!
    expect(finished).toMatchObject({ reason: 'stopped' })
    // 정지 대기가 돌린 틱 수: 10 s 한도(settle 한 틱 + 한도)
    // (finished 줄을 받은 때 돌린 첫 묶음 run.rest.steps + 나머지 묶음)
    expect(run.rest.steps + (run.steps() - stepsBefore)).toBeLessThanOrEqual(
      REST_WAIT_NANOS / TICK + 2
    )
  }, 120_000)

  it('정지 대기 중의 명령(stop·start·pause·step·speed)은 아무 이벤트도 더하지 않는다', () => {
    const run = restless()
    const before = run.events.length
    run.session.command({ type: 'stop' })
    run.session.command({ type: 'start' })
    run.session.command({ type: 'pause', paused: true })
    run.session.command({ type: 'step' })
    run.session.command({ type: 'speed', speed: 2 })
    const added = run.events.slice(before)
    // 명령이 낸 것은 상태 안내(status)뿐이거나 없다: match·finished·phase·pose는 없다
    expect(added.filter((e) => ['match', 'finished', 'phase'].includes(e.type))).toEqual([])
    while (!run.session.finished && run.clock.pendingTimers > 0) run.clock.advance(0)
    expect(run.session.finished).toBe(true)
    expectCleanEnd(run.events)
  }, 120_000)

  it('정지 대기 중에 프로세스가 끝나도(exit) 대기를 마친 뒤 final과 finished(stopped)를 보내고 done이 풀린다', async () => {
    const run = restless()
    expect(run.session.finished).toBe(false)
    run.proc.exit(0)
    expect(run.session.exited).toBe(true)
    expect(run.session.finished).toBe(false)
    let settled = false
    void run.session.done.then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled).toBe(false)
    while (!run.session.finished && run.clock.pendingTimers > 0) run.clock.advance(0)
    await run.session.done
    expect(run.session.finished).toBe(true)
    expectCleanEnd(run.events)
    expect(run.events.find((e) => e.type === 'finished')).toMatchObject({ reason: 'stopped' })
  }, 120_000)

  it('정지 대기 중 dispose: 기다리지 않고 지금 상태로 final·finished를 보내고 세계를 더 돌리지 않는다', async () => {
    const run = restless()
    expect(run.session.finished).toBe(false)
    const restSteps = run.steps()
    const pending = run.session.dispose()
    expect(run.session.finished).toBe(true)
    expectCleanEnd(run.events)
    const matches = matchesOf(run.events)
    // 정지 대기를 다 돌리지 못했으므로 마지막 평가는 아직 움직이는 상태에서 나간다
    expect(matches[matches.length - 1].tNanos).toBeLessThan(
      (run.lastTick + 1) * TICK + REST_WAIT_NANOS
    )
    // dispose가 시계 타이머를 지웠다: 더 흘려도 세계가 돌지 않는다
    const stepsAfter = run.steps()
    expect(stepsAfter).toBe(restSteps)
    run.clock.advance(60_000)
    expect(run.steps()).toBe(stepsAfter)
    run.proc.exit(0)
    await pending
    expect(run.events.filter((e) => e.type === 'finished')).toHaveLength(1)
  }, 120_000)
})

describe('I2 경주: STOP 없이 끝나는 실행', () => {
  it('OpMode가 스스로 끝남(finished returned, STOP 없음): 지금 경기가 끝난 것으로 판정한다(ended → 판정 중 → final)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({
      world,
      spec,
      match: ON,
      runTicks: 200,
      noStopCommand: true,
      skipFinished: true
    })
    run.proc.line({ type: 'finished', tNanos: run.lastTick * TICK, reason: 'returned' })
    while (!run.session.finished && run.clock.pendingTimers > 0) run.clock.advance(0)
    expect(run.session.finished).toBe(true)
    expectCleanEnd(run.events)
    const matches = matchesOf(run.events)
    const phases = matches
      .flatMap((m) => m.events)
      .flatMap((e) => (e.kind === 'phase' ? [e.phase] : []))
    expect(phases).toEqual(['teleop', 'ended'])
    expect(matches.some((m) => m.judging === true)).toBe(true)
    expect(run.events.find((e) => e.type === 'finished')).toMatchObject({ reason: 'returned' })
  }, 60_000)

  it('프로세스 충돌(STOP·finished 없이 exit): finished crashed 앞에 ended와 final이 온다', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({
      world,
      spec,
      match: ON,
      runTicks: 200,
      noStopCommand: true,
      skipFinished: true
    })
    run.proc.exit(1)
    while (!run.session.finished && run.clock.pendingTimers > 0) run.clock.advance(0)
    expect(run.session.finished).toBe(true)
    expectCleanEnd(run.events)
    const finished = run.events.find((e) => e.type === 'finished')!
    expect(finished).toMatchObject({ reason: 'crashed' })
    const phases = matchesOf(run.events)
      .flatMap((m) => m.events)
      .flatMap((e) => (e.kind === 'phase' ? [e.phase] : []))
    expect(phases).toEqual(['teleop', 'ended'])
  }, 60_000)

  it('START 전에 끝남(INIT에서 충돌): 경기가 아니라서 final·판정 중이 없고 세션은 정상으로 끝난다(finished가 마지막)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({
      world,
      spec,
      match: ON,
      runTicks: 3,
      noStart: true,
      noStopCommand: true,
      skipFinished: true
    })
    run.proc.exit(1)
    while (!run.session.finished && run.clock.pendingTimers > 0) run.clock.advance(0)
    expect(run.session.finished).toBe(true)
    expect(run.events.filter((e) => e.type === 'finished')).toHaveLength(1)
    expect(run.events.at(-1)?.type).toBe('finished')
    const matches = matchesOf(run.events)
    expect(matches.some((m) => m.final === true || m.judging === true)).toBe(false)
    expect(matches.every((m) => m.clock.phase === 'pre')).toBe(true)
  }, 60_000)
})
