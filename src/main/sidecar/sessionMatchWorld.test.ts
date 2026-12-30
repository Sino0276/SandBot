import { describe, expect, it } from 'vitest'
import type { PlayEvent, PlayMatchOptions } from '../../shared/play'
import { SIDECAR_PROTOCOL_VERSION, type RunRequest } from '../../shared/sidecarProtocol'
import { ballWorldSpec } from '../../shared/sim/elements/elementTestkit'
import { MatchObserver } from '../../shared/sim/match/matchObserver'
import type { FieldScoring, FieldSpec } from '../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../shared/sim/seasons/seasons'
import { PhysicsWorld } from '../../shared/sim/world'
import type { ValidRequest } from './launch'
import { sourceMapper } from './launch'
import { createSessionMatch } from './match'
import { REST_WAIT_NANOS, SidecarSession } from './session'
import { FakeClock, FakeProcess } from './testkit'

// 실제 PhysicsWorld + 실제 MatchObserver를 세션에 물린다(계약의 접근자만 쓴다: matchView·atRest·observe·stop·finish·clock·score·
// drainEvents). 득점표 데이터가 시즌에 없어도(계약 단계) 시험이 같은 득점표를 만들어 넣고, 세계가 matchView를 아직 못 내는
// 계약 단계에서는 경기 이벤트가 없다는 것을, 내는 병합 뒤에는 경기 이벤트의 흐름과 마지막 점수를 확인한다.

const ROOT = '/proj'
const MS = 1_000_000
const TICK = 5 * MS

const SCORING: FieldScoring = {
  periods: { auto: 30, transition: 8, teleop: 120 },
  finalSeconds: 60,
  points: {
    leave: 3,
    parkAuto: 5,
    parkTeleop: 5,
    tipAuto: 20,
    tipTeleop: 20,
    cell: 2,
    flower: 2,
    bottomNectar: 5,
    garden: 1
  },
  fouls: { minor: 5, major: 20 },
  flowerVolume: { zLow: 0.133452, zHigh: 0.514452, radius: 0.0507 },
  cellCavity: {
    xBack: 0.239725,
    xMouth: 0.544982,
    yHalf: 0.256007,
    zFloor: -0.037287,
    zApex: 0.327137,
    roofSlope: 0.6389
  },
  leaveClearance: 0.001
}
const withScoring = (season: FieldSpec['season']): FieldSpec => ({
  ...resolveSeason(season),
  scoring: SCORING
})

const REQUEST: RunRequest = {
  type: 'run',
  protocol: SIDECAR_PROTOCOL_VERSION,
  clock: 'virtual',
  tickNanos: TICK,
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

function run(
  match: PlayMatchOptions,
  flavor: 'TeleOp' | 'Autonomous' = 'TeleOp'
): {
  events: PlayEvent[]
  observer: MatchObserver | null
  world: PhysicsWorld
  session: SidecarSession
  steps: () => number
  clock: FakeClock
} {
  // 로봇 없는 구석의 로봇 + GARDEN 공(관측기가 읽을 상태). 틱마다 세계를 돌린다
  const spec = ballWorldSpec({ elements: { groups: ['garden'], preloads: [] } })
  const world = new PhysicsWorld(spec)
  let stepped = 0
  const step = world.step.bind(world)
  world.step = (t, outputs) => {
    stepped++
    return step(t, outputs)
  }
  const request: ValidRequest = {
    runId: 'run-1',
    root: ROOT,
    opMode: {
      className: 'org.firstinspires.ftc.teamcode.Drive',
      path: 'src/main/java/org/firstinspires/ftc/teamcode/Drive.java',
      flavor,
      registeredName: null
    },
    configPath: null,
    configHash: null,
    settings: { speed: 'max', jitter: 0, seed: 0, autoStopAutonomous: true, batteryVoltage: 12.5 },
    match,
    world: spec
  }
  const sessionMatch = createSessionMatch(request, world, withScoring)
  const clock = new FakeClock()
  const proc = new FakeProcess(true)
  const events: PlayEvent[] = []
  const session = new SidecarSession(proc, REQUEST, {
    runId: 'run-1',
    flavor,
    speed: 'max',
    autoStopAutonomous: true,
    preselectTeleOp: '',
    mapSource: sourceMapper(ROOT),
    emit: (event) => events.push(event),
    clock,
    world,
    ...(sessionMatch ? { match: sessionMatch } : {})
  })
  proc.line({ type: 'hello', protocol: SIDECAR_PROTOCOL_VERSION, runtime: 'test', java: '21' })
  proc.line({ type: 'compiled', ok: true, diagnostics: [], millis: 4 })
  proc.line({ type: 'state', tNanos: 0, phase: 'init' })
  const tick = (k: number, phase: 'init' | 'running' | 'stopping'): void =>
    proc.line({
      type: 'tick',
      tick: k,
      tNanos: k * TICK,
      phase,
      loops: k,
      outputs: {}
    })
  tick(0, 'init')
  session.command({ type: 'start' })
  tick(1, 'init')
  proc.line({ type: 'state', tNanos: TICK, phase: 'running' })
  for (let k = 2; k <= 200; k++) {
    tick(k, 'running')
    clock.advance(5)
  }
  session.command({ type: 'stop' })
  tick(201, 'running')
  proc.line({ type: 'state', tNanos: 201 * TICK, phase: 'stopping' })
  tick(202, 'stopping')
  proc.line({ type: 'finished', tNanos: 202 * TICK, reason: 'stopped' })
  // 정지 대기가 길면 묶음마다 양보한다
  clock.advance(0)
  return {
    events,
    observer: sessionMatch ? (sessionMatch.observer as MatchObserver) : null,
    world,
    session,
    steps: () => stepped,
    clock
  }
}

describe('SidecarSession + 실제 PhysicsWorld + MatchObserver', () => {
  const ON: PlayMatchOptions = { alliance: 'red', scoring: true, stopTeleopAtEnd: false }
  const matches = (events: PlayEvent[]): Extract<PlayEvent, { type: 'match' }>[] =>
    events.filter((event): event is Extract<PlayEvent, { type: 'match' }> => event.type === 'match')

  it('세션이 끝나고(finished 한 번) 점수를 켜지 않으면 match 이벤트가 없다', () => {
    const { events, observer, session } = run({ ...ON, scoring: false })
    expect(observer).toBeNull()
    expect(matches(events)).toEqual([])
    expect(events.filter((event) => event.type === 'finished')).toHaveLength(1)
    expect(session.finished).toBe(true)
  })

  it('경기 이벤트의 흐름: 단계 사건 → STOP부터 judging → final 하나, final의 점수는 관측기의 마지막 점수', () => {
    const probe = new PhysicsWorld(
      ballWorldSpec({ elements: { groups: ['garden'], preloads: [] } })
    )
    const fed = probe.matchView() !== null
    const { events, observer, session, steps, world } = run(ON)
    expect(observer).toBeInstanceOf(MatchObserver)
    expect(session.finished).toBe(true)
    const list = matches(events)
    const finished = events.filter((event) => event.type === 'finished')
    expect(finished).toHaveLength(1)
    // 끝 시각은 STOP 때(사이드카가 알린 시각) 그대로
    expect(finished[0]).toMatchObject({ tNanos: 202 * TICK, reason: 'stopped' })
    if (!fed) {
      // 계약 단계: 세계가 경기 상태를 내지 않아 관측하지 않는다
      expect(list).toEqual([])
      return
    }
    expect(list.length).toBeGreaterThan(1)
    // 마지막 하나만 final, 그 앞의 judging은 STOP 틱부터
    const last = list.at(-1)!
    expect(last.final).toBe(true)
    expect(list.filter((event) => event.final)).toHaveLength(1)
    expect(last.score).toEqual(observer!.score())
    expect(last.clock).toEqual(observer!.clock())
    const judgingFrom = list.findIndex((event) => event.judging)
    expect(judgingFrom).toBeGreaterThan(0)
    expect(list.slice(judgingFrom, -1).every((event) => event.judging === true)).toBe(true)
    expect(list.slice(0, judgingFrom).every((event) => event.judging === undefined)).toBe(true)
    // final 사건이 마지막 이벤트에 하나 실려 있다
    expect(last.events.filter((event) => event.kind === 'final')).toHaveLength(1)
    // 단계 사건: START(pre → teleop)와 STOP(ended)
    const phases = list.flatMap((event) =>
      event.events.flatMap((e) => (e.kind === 'phase' ? [e.phase] : []))
    )
    expect(phases[0]).toBe('teleop')
    expect(phases).toContain('ended')
    // 모든 이벤트가 phase finished·finished 앞이다
    const lastMatch = events.lastIndexOf(last)
    expect(events.findIndex((event) => event.type === 'finished')).toBeGreaterThan(lastMatch)
    // 세계는 정지 대기로 최소 settle 한 틱을 더 돌렸다(상한 안)
    expect(steps()).toBeGreaterThan(203)
    expect(steps()).toBeLessThanOrEqual(203 + 1 + REST_WAIT_NANOS / TICK)
    expect(world.matchView()).not.toBeNull()
  })

  it('같은 입력으로 두 번 돌리면 경기 이벤트 흐름이 같다(결정적)', () => {
    const stable = (events: PlayEvent[]): unknown =>
      matches(events).map(({ tNanos, clock, score, events: list, judging, final }) => ({
        tNanos,
        clock,
        score,
        list,
        judging,
        final
      }))
    expect(stable(run(ON).events)).toEqual(stable(run(ON).events))
  })
})
