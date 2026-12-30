import type { PlayEvent, PlayHumanPlayerOptions, PlayMatchOptions } from '../../shared/play'
import {
  SIDECAR_PROTOCOL_VERSION,
  type DeviceValues,
  type RunRequest
} from '../../shared/sidecarProtocol'
import { HALF, mecanum, outputs, robotSpec } from '../../shared/sim/driveTestkit'
import { ball, ballWorldSpec } from '../../shared/sim/elements/elementTestkit'
import { loadStates } from '../../shared/sim/elements/hiveTestkit'
import { elementSpawns, restBodyFrames } from '../../shared/sim/elements/spawn'
import type { MatchObserver } from '../../shared/sim/match/matchObserver'
import { resolveSeason } from '../../shared/sim/seasons/seasons'
import { PhysicsWorld, type PhysicsWorldOptions } from '../../shared/sim/world'
import type {
  SimCollider,
  SimElementGroup,
  SimElementState,
  WorldSpec
} from '../../shared/sim/worldSpec'
import type { ValidRequest } from './launch'
import { createSessionHumanPlayer } from './humanPlayer'
import { sourceMapper } from './launch'
import { createSessionMatch } from './match'
import { SidecarSession, type SessionMatch } from './session'
import { FakeClock, FakeProcess } from './testkit'
import type { SimWorld } from './world'

// 6d-1 통합 시험(sessionMatchReal·matchStore.integration·바이트 동일성)이 같이 쓰는 도구(시험 전용, 앱 코드는 쓰지 않는다).
// 가짜 사이드카 프로세스 + 가짜 시계 + 진짜 SidecarSession·PhysicsWorld·MatchObserver(createSessionMatch)로 한 실행을 처음부터
// 끝까지 돌리고, 세션이 낸 PlayEvent 목록(과 낸 때의 world.step 수)을 돌려준다.

const ROOT = '/proj'
export const MS = 1_000_000
export const TICK = 5 * MS
export const RUN_ID = 'run-1'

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

// 렌더러가 보낸 PlayInitRequest를 launch.validateRequest가 확인한 값과 같은 꼴
export function validRequest(
  spec: WorldSpec | null,
  flavor: 'TeleOp' | 'Autonomous',
  match: PlayMatchOptions | undefined,
  humanPlayer?: PlayHumanPlayerOptions
): ValidRequest {
  return {
    runId: RUN_ID,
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
    ...(match === undefined ? {} : { match }),
    ...(humanPlayer === undefined ? {} : { humanPlayer }),
    world: spec
  }
}

export type MatchRunScript = {
  // 세션이 돌리는 세계(PhysicsWorld 또는 EMPTY_WORLD 따위)와 그 세계 설명(요청의 world)
  world: SimWorld
  spec: WorldSpec | null
  flavor?: 'TeleOp' | 'Autonomous'
  // PlayInitRequest.match(없으면 키 없음)
  match?: PlayMatchOptions
  // PlayInitRequest.humanPlayer(6d-2, 없으면 키 없음)
  humanPlayer?: PlayHumanPlayerOptions
  // 관측기를 바꾸는 훅(던지는 관측기 등)
  tamper?: (match: SessionMatch) => SessionMatch
  // START 명령 전에 보내는 init 틱 수(START는 그다음 틱의 답에 실린다)
  preStartTicks?: number
  // START 틱부터 STOP 명령 전까지의 running 틱 수
  runTicks: number
  // STOP 명령 뒤 stopping 틱 수(사이드카가 STOP을 알아채고 끝나기까지)
  stoppingTicks?: number
  // 틱 k(0부터)의 사이드카 출력
  outputs?: (k: number) => Record<string, DeviceValues>
  // STOP 명령을 TeleOp 2:00 자동 정지 같은 세션 스스로의 정지에 맡긴다(true면 STOP 명령을 보내지 않고 runTicks를 모두 돌린다)
  noStopCommand?: boolean
  // finished 메시지를 보내지 않는다(정지 대기가 아닌 다른 끝을 시험하려고)
  skipFinished?: boolean
  // finished 메시지는 보내되 정지 대기의 시계 타이머를 흘려보내지 않는다(묶음마다 양보하는지 보려고)
  pumpRest?: boolean
  // START 명령을 보내지 않는다(INIT에서 STOP)
  noStart?: boolean
  // 세션 안 시계의 한 틱당 진행(ms). 기본 5(= 가상 틱)
  clockStep?: number
}

export type MatchRunResult = {
  events: PlayEvent[]
  // events[i]를 낸 때까지 world.step을 부른 횟수
  stepsAtEmit: number[]
  observer: MatchObserver | null
  sessionMatch: SessionMatch | null
  world: SimWorld
  session: SidecarSession
  clock: FakeClock
  proc: FakeProcess
  // world.step 호출 횟수(지금)
  steps: () => number
  // `finished` 메시지를 보낸 뒤 세션이 끝나기까지 부른 world.step 수와 걸린 시간(ms, 벽시계)
  rest: { steps: number; wallMs: number; timerRounds: number }
  // START가 실린 틱 번호(START 명령이 없으면 −1)와 마지막으로 보낸 틱 번호
  startTick: number
  lastTick: number
  // STOP 명령을 보낸 직전 틱 번호(없으면 −1)
  stopAfterTick: number
}

export function driveMatchRun(script: MatchRunScript): MatchRunResult {
  const flavor = script.flavor ?? 'TeleOp'
  const world = script.world
  let stepped = 0
  const step = world.step.bind(world)
  world.step = (t, outputs) => {
    stepped++
    return step(t, outputs)
  }
  const request = validRequest(script.spec, flavor, script.match, script.humanPlayer)
  let sessionMatch = createSessionMatch(request, world)
  if (sessionMatch && script.tamper) sessionMatch = script.tamper(sessionMatch)
  const humanPlayer = createSessionHumanPlayer(request, world)
  const clock = new FakeClock()
  const proc = new FakeProcess(true)
  const events: PlayEvent[] = []
  const stepsAtEmit: number[] = []
  const session = new SidecarSession(proc, REQUEST, {
    runId: RUN_ID,
    flavor,
    speed: 'max',
    autoStopAutonomous: true,
    preselectTeleOp: '',
    mapSource: sourceMapper(ROOT),
    emit: (event) => {
      events.push(event)
      stepsAtEmit.push(stepped)
    },
    clock,
    world,
    ...(sessionMatch ? { match: sessionMatch } : {}),
    ...(humanPlayer ? { humanPlayer } : {})
  })
  proc.line({ type: 'hello', protocol: SIDECAR_PROTOCOL_VERSION, runtime: 'test', java: '21' })
  proc.line({ type: 'compiled', ok: true, diagnostics: [], millis: 4 })
  proc.line({ type: 'state', tNanos: 0, phase: 'init' })
  const out = script.outputs ?? ((): Record<string, DeviceValues> => ({}))
  const clockStep = script.clockStep ?? 5
  let k = 0
  const tick = (phase: 'init' | 'running' | 'stopping'): void => {
    proc.line({ type: 'tick', tick: k, tNanos: k * TICK, phase, loops: k, outputs: out(k) })
    clock.advance(clockStep)
    k++
  }
  const preStart = script.preStartTicks ?? 2
  for (let i = 0; i < preStart; i++) tick('init')
  const startTick = script.noStart ? -1 : k
  if (!script.noStart) session.command({ type: 'start' })
  // START가 실리는 틱(이 틱의 답에 start가 있다)과 그 뒤의 running 틱
  for (let i = 0; i < script.runTicks; i++) {
    // START가 실린 틱은 아직 사이드카가 init이라고 보낸 틱이다(START는 그 틱의 답에 실린다)
    tick(script.noStart || i === 0 ? 'init' : 'running')
    if (i === 0 && !script.noStart)
      proc.line({ type: 'state', tNanos: (k - 1) * TICK, phase: 'running' })
  }
  let stopAfterTick = -1
  if (!script.noStopCommand) {
    stopAfterTick = k - 1
    session.command({ type: 'stop' })
    tick('running')
    proc.line({ type: 'state', tNanos: (k - 1) * TICK, phase: 'stopping' })
    for (let i = 0; i < (script.stoppingTicks ?? 1); i++) tick('stopping')
  }
  const lastTick = k - 1
  const before = stepped
  const started = performance.now()
  let rounds = 0
  if (!script.skipFinished) {
    proc.line({ type: 'finished', tNanos: lastTick * TICK, reason: 'stopped' })
    // 정지 대기는 묶음마다 시계 타이머로 양보한다: 한 번에 하나씩 흘려 끝낸다
    while (script.pumpRest !== false && !session.finished && rounds < 100_000) {
      if (clock.pendingTimers === 0) break
      clock.advance(0)
      rounds++
    }
  }
  const wallMs = performance.now() - started
  return {
    events,
    stepsAtEmit,
    observer: sessionMatch ? (sessionMatch.observer as MatchObserver) : null,
    sessionMatch,
    world,
    session,
    clock,
    proc,
    steps: () => stepped,
    rest: { steps: stepped - before, wallMs, timerRounds: rounds },
    startTick,
    lastTick,
    stopAfterTick
  }
}

// ---- 장면 ----

const FLOWER_9_AXIS = { x: -1.728254, y: -0.59418 }

// A의 열두째 기준 해시 첫 장면과 같은 짐(공 장면만, 로봇은 움직이지 않는다): GARDEN·FLOWER·HIVE CELL 시작 배치, 빨강 HIVE의 위로
// 향한 CELL에 3N+3P(셋째 POLLEN을 던져 한 번 넘어간다, TIP), FLOWER 9 위 0.7 m에서 NECTAR 하나를 떨어뜨림(G410, 소유·Bottom NECTAR)
export function tipScene(groups: SimElementGroup[] = ['garden', 'flower', 'hiveCell']): {
  spec: WorldSpec
  options: PhysicsWorldOptions
} {
  const spec = ballWorldSpec({
    elements: { groups, preloads: [] }
  })
  const field = resolveSeason('biobuzz')
  const spawns = elementSpawns(field, spec.elements, spec.robot.start, restBodyFrames([]), [
    false,
    false
  ])
  const initial = [
    ...spawns,
    ...loadStates(field, { nectar: 3, pollen: 3 }, { toss: true }).slice(3),
    ball('nectarRed', { ...FLOWER_9_AXIS, z: 0.7 })
  ]
  return { spec, options: { elements: { initial } } }
}

export function tipWorld(groups?: SimElementGroup[]): { world: PhysicsWorld; spec: WorldSpec } {
  const { spec, options } = tipScene(groups)
  return { world: new PhysicsWorld(spec, options), spec }
}

// 18 in 상자 섀시 충돌체(공이 로봇에 닿으려면 충돌체가 있어야 한다)
const chassisBox: SimCollider = {
  kind: 'box',
  center: { x: 0, y: 0, z: 0.1 },
  rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  half: { x: HALF, y: HALF, z: 0.1 },
  friction: 0.4
}

// 필드 한가운데의 바퀴 로봇 둘레에 공 N개를 안쪽으로 던져 놓는다(공이 로봇·벽·서로에 부딪히며 오래 움직인다). 고정 어림 배치라 결정적이다.
export function churnScene(count: number): { spec: WorldSpec; initial: SimElementState[] } {
  const base = robotSpec(
    { start: { x: 0, y: 0, yaw: 0 } },
    { field: { season: 'biobuzz', hiveTipped: [false, false] } }
  )
  const spec: WorldSpec = {
    ...base,
    robot: { ...base.robot, start: { x: 0, y: 0, yaw: 0 }, colliders: [chassisBox] },
    elements: { groups: [], preloads: [] }
  }
  const initial: SimElementState[] = []
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count + 0.3 * Math.sin(i * 7.1)
    const radius = 0.45 + 0.4 * ((i * 0.618) % 1)
    const speed = 1.5 + 1.5 * ((i * 0.381) % 1)
    initial.push(
      ball(
        i % 3 === 0 ? (i % 2 === 0 ? 'nectarRed' : 'nectarBlue') : 'pollen',
        {
          x: radius * Math.cos(angle),
          y: radius * Math.sin(angle),
          z: 0.04 + 0.46 * ((i * 0.27) % 1)
        },
        { velocity: { x: -speed * Math.cos(angle), y: -speed * Math.sin(angle), z: 0 } }
      )
    )
  }
  return { spec, initial }
}

// 끝까지 쉬지 않는 최악: 출력이 로봇을 제자리에서 돌린다(정지 대기는 마지막 출력으로 돈다)
export const spinOutputs = (): Record<string, DeviceValues> => outputs(mecanum(0, 0, 0.7))
