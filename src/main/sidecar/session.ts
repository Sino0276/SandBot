import path from 'path'
import { MAX_DASH_DATA, type DashConfigSet, type DashOp } from '../../shared/dashboard'
import {
  AUTONOMOUS_SECONDS,
  type DiagnosticHint,
  type GamepadState,
  type OpModeFlavor,
  type PlayCommand,
  type PlayDiagnostic,
  type PlayEvent,
  type PlayPhase,
  type PlaySpeed,
  type PlayStackFrame,
  type SimNoticeCode
} from '../../shared/play'
import {
  isTagsInput,
  SIDECAR_PROTOCOL_VERSION,
  type CompileDiagnostic,
  type DashConfigMessage,
  type DashMessage,
  type DeviceValues,
  type DsEvent,
  type FinishReason,
  type LogMessage,
  type NoticeMessage,
  type RunRequest,
  type SidecarMessage,
  type TelemetryMessage,
  type TickMessage
} from '../../shared/sidecarProtocol'
import {
  GAME_POSE_STRIDE,
  isValidGameState,
  validHiveStates,
  type GameState
} from '../../shared/sim/elements/gameState'
import type { MatchObserver } from '../../shared/sim/match/matchObserver'
import type { MatchEvent, MatchView } from '../../shared/sim/match/types'
import {
  ELEMENT_KINDS,
  MAX_WORLD_JOINTS,
  type SimElementState,
  type SimHiveState,
  type SimPose,
  type Vec3
} from '../../shared/sim/worldSpec'
import type { ProcessExit, SidecarProcess } from './process'
import { LineSplitter, parseSidecarLine, ProtocolError } from './protocol'
import { simFilePath } from './simFiles'
import { failSafeOutputs } from './failSafe'
import type { SessionHumanPlayer } from './humanPlayer'
import { EMPTY_WORLD, type SimWorld } from './world'

// 사이드카 실행 하나(호스트 쪽). 사이드카는 가상 시계로 돌고, 가상 시간이 틱 경계를 넘을 때마다 tick을 보내고
// tickReply를 받을 때까지 멈춘다. 호스트는 답하는 때로 실행 속도·일시 정지·한 단계(Step)를 정한다(Unity의 Time.timeScale·
// Pause·Step). 사이드카는 벽시계를 모른다.
//
// 상태:
//   preparing ─hello─▶ compiling ─state init─▶ init ─state running─▶ running ─state stopping─▶ stopping ─finished─▶ finished
//   (사이드카가 보내는 state가 단계를 정한다. 어느 단계에서든 finished·프로세스 종료로 finished가 된다.)
// 페이스: 틱 k(가상 tNanos)는 벽시계로 wallAnchor + (tNanos − virtualAnchor)/speed 에 답한다(늦었으면 바로).
//   기준점은 첫 틱, 속도를 바꿀 때, 일시 정지를 풀 때 다시 잡는다(그동안 흐른 실제 시간을 따라잡지 않는다). 사이드카가
//   MAX_LAG_MS보다 늦으면 그 틱에서 기준점을 다시 잡는다(긴 GC·느린 init 뒤에 빨리 감기처럼 몰아서 돌지 않게, Unity의
//   Maximum Allowed Timestep과 같은 생각). 'max'는 바로 답한다.
// 일시 정지: 받은 틱에 답하지 않고 둔다(사이드카는 그 틱 경계에서 멈춰 있다).
// Step: 일시 정지 중에만. 둔 틱에 답하고, 그 뒤 틱은 바로 답하다가 loops(루프 표시 수)가 시작 때보다 커진 틱(또는
//   가상 1초가 지난 틱)을 다시 둔다. 틱(5 ms)보다 짧은 루프는 한 틱 안에 여러 번 돌 수 있다(Step의 단위는 틱 경계다).
// START·STOP: 다음 tickReply의 events에 싣는다. 일시 정지 중이면 일시 정지를 푼다(DS 버튼은 바로 동작해야 한다).
//   Autonomous는 START 뒤 가상 30초가 된 틱의 답에 STOP을 싣는다(설정). STOP 뒤 kill 시간(실제, 일시 정지로 둔 동안은
//   세지 않는다) 안에 끝나지 않거나, stall(무한 루프)을 받은 뒤 STOP이면 JVM을 끝낸다(killed). 틱을 주고받기 전
//   (preparing·compiling)의 STOP은 shutdown을 보낸다.
// 세계(시뮬레이터, SimWorld): 틱이 **도착할 때** world.step(그 틱의 시각·출력)을 부르고, 돌려받은 입력을 모아 두었다가
//   그 틱의 답(tickReply)에 싣는다. 그래서 답을 늦추거나(속도·일시 정지) 답하지 못한 틱(끝)도 적분은 틱 순서대로 한 번씩
//   결정적으로 하고, 일시 정지 중의 자세는 둔 틱의 것이다. 답 없이 넘긴 틱의 입력은 다음 답에 합쳐 싣는다(세계는 바뀐 키만
//   주므로). 세계의 예외는 실행을 멈추지 않는다: simNotice worldError를 한 번 보내고 사이드카는 이전 입력을 계속 쓴다.
//   끝나면(finished·프로세스 종료) 마지막 틱의 출력으로 세계를 한 틱(tickNanos) 더 돌린다(settleWorld). 세계는 [앞 틱, 이 틱]을
//   앞 틱의 출력으로 적분하므로 마지막 틱의 출력(사이드카 finish의 마지막 tick: STOP fail safe 뒤 출력)은 다음 틱이 와야 입력에
//   보이는데, 끝난 실행에는 다음 틱이 없다. 그러지 않으면 장치 탭에 enabled=false power=0 옆에 STOP 전 명령으로 잰 입력(모터
//   전류 등)이 남는다. 답은 보내지 않고, 끝 시각(status·finished의 tNanos)은 사이드카의 것 그대로이며, 자세(잔상)도 그 한 틱 뒤다.
// FTC Dashboard(라이브러리 L2): 사이드카가 전송 간격(가상)마다 보낸 패킷 묶음(dash)을 텔레메트리처럼 30 Hz 이하로 다시 묶어
//   보낸다. 묶음 사이도 사이드카와 같은 규칙으로 합친다(cleared는 OR, data는 마지막 cleared 묶음부터 키마다 마지막 값, log는
//   마지막 cleared 묶음부터의 마지막 null 아닌 것, ops는 마지막 null 아닌 것). 설정 트리(dashConfig)는 마지막 것만 보낸다. Config 탭의 값(PlayCommand config)은 다음 틱 답의
//   configSet에 싣는다(일시 정지 중이면 답을 보낼 때). 사이드카 안내(notice)는 simNotice다.
// 경기 관측기(6d-1, SessionOptions.match가 있을 때만): 틱이 도착해 세계를 돌릴 때마다 observer.observe(틱 시각, START 틱 시각,
//   world.matchView())를 부른다(START가 적용된 틱은 START 시각을 알고 한 번 더). STOP이 적용된 틱(렌더러의 STOP, Autonomous 30초,
//   TeleOp 2:00 자동 정지)에 observer.stop을 한 번 부른다. 끝나면(finished·프로세스 종료) settleWorld 한 틱 뒤에도 세계가
//   atRest(모두 멈춤)일 때까지(최대 가상 10초) 마지막 출력으로 계속 돌리며(묶음마다 이벤트 루프에 양보) 관측하고, 그다음
//   observer.finish와 마지막 match 이벤트를 보낸다(pose·gameState final 다음, phase·finished 전). 끝 시각(finished.tNanos)은
//   STOP 시각 그대로다. 관측기가 없으면(옵션 없음·세계가 matchView·atRest를 모름) 아무것도 바뀌지 않는다.
// 렌더러 이벤트: phase·status(10 Hz와 바뀔 때)·compiled·telemetry(최신만, 30 Hz 이하)·dash(합쳐서, 30 Hz 이하)·dashConfig(최신만,
//   30 Hz 이하)·log(50 ms 묶음)·error·devices(20 Hz, 바뀔 때, 출력과 세계가 보낸 입력의 누적)·pose(약 60 Hz 마지막 값, 로봇
//   자세나 관절 값(joints)이 바뀔 때만, 일시 정지·Step 멈춤·끝에는 바로)·gameState(경기 요소 표시 상태, 6a: pose와 같은 16 ms
//   간격과 바로 보내는 때, 세계의 revision이 바뀔 때만, 끝에는 전체 정밀도 상태 final을 실어 한 번 더. 6b: 움직이는 HIVE가
//   있으면 같은 이벤트에 HIVE 각 hives와 넘어간 횟수 hiveTips, 끝에 HIVE 상태 finalHives)·simNotice(같은 code·params는
//   한 번)·match(경기 관측기가 있을 때만, 경기 시계·점수·사건)·finished.
//   순서가 중요한 이벤트(phase·compiled·error·simNotice·finished) 전에는 모아 둔 로그를 먼저 보낸다.

export type HostClock = {
  // 단조 증가하는 밀리초
  now: () => number
  setTimeout: (fn: () => void, ms: number) => unknown
  clearTimeout: (handle: unknown) => void
}

export const systemClock: HostClock = {
  now: () => performance.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as NodeJS.Timeout)
}

export type SessionTimeouts = {
  // STOP 뒤 이만큼(실제 밀리초) 안에 finished가 없으면 JVM을 끝낸다
  stopKillMs: number
  // shutdown(창 닫기·앱 종료·다른 실행) 뒤 기다리는 시간
  shutdownGraceMs: number
  // finished 뒤 프로세스가 스스로 끝나기를 기다리는 시간(사이드카는 Runtime.halt로 바로 끝난다)
  exitAfterFinishedMs: number
  // JVM이 hello를 보내기까지
  helloMs: number
}

export const DEFAULT_TIMEOUTS: SessionTimeouts = {
  stopKillMs: 5000,
  shutdownGraceMs: 1000,
  exitAfterFinishedMs: 2000,
  helloMs: 30_000
}

// killed의 detail(렌더러가 번역한다)
// - stopTimeout: STOP 뒤 시간 안에 끝나지 않음, stalled: 멈춘(무한 루프) 스레드에 STOP, shutdownTimeout: shutdown에 답하지 않음
export type KillReason = 'stopTimeout' | 'stalled' | 'shutdownTimeout'

// 절대 경로 → TeamCode 기준 경로(외부 편집기로 열 수 있는 팀 코드만, 아니면 null)와 보일 이름
export type SourceMapper = (absolute: string) => { path: string | null; file: string }

// 세션이 경기 관측기(MatchObserver, 6d-1)에 쓰는 부분. 시험은 가짜를 넣는다
export type MatchObserverLike = Pick<
  MatchObserver,
  'observe' | 'stop' | 'finish' | 'clock' | 'score' | 'drainEvents'
>

// 경기 관측기 설정(match.ts createSessionMatch가 실행마다 만든다)
export type SessionMatch = {
  observer: MatchObserverLike
  // TeleOp OpMode를 경기 끝(teleopSeconds)에 자동 정지한다(개인 설정). Autonomous는 기존 30초 자동 정지가 있다
  stopTeleopAtEnd: boolean
  // TELEOP 구간 길이(초, 시즌 득점표 periods.teleop)
  teleopSeconds: number
}

export type SessionOptions = {
  runId: string
  flavor: OpModeFlavor
  speed: PlaySpeed
  autoStopAutonomous: boolean
  // 이 OpMode의 @Autonomous(preselectTeleOp). TeleOp이면 ''.
  preselectTeleOp: string
  mapSource: SourceMapper
  // 라이브러리 jar 절대 경로 → 'g:a:v'(링크 검사 경고). 없으면 파일 이름으로 보인다.
  jarCoordinates?: Record<string, string>
  // 컴파일 진단에 붙일 라이브러리 안내(launch.LibraryResolution.diagnosticHint)
  diagnosticHint?: (diagnostic: CompileDiagnostic) => DiagnosticHint | null
  emit: (event: PlayEvent) => void
  clock?: HostClock
  world?: SimWorld
  // 경기 관측기(6d-1). 없으면 match 이벤트를 하나도 보내지 않고 정지 대기도 없다(예전과 같다)
  match?: SessionMatch
  // 사람 선수의 NECTAR 투입 일정(6d-2). 없으면 투입하지 않는다(예전과 같다)
  humanPlayer?: SessionHumanPlayer
  timeouts?: Partial<SessionTimeouts>
}

const STATUS_INTERVAL_MS = 100
const TELEMETRY_INTERVAL_MS = 34
// 다음 틱 답을 기다리는 Config 탭의 값 바꾸기 수(일시 정지 중에 계속 바꿔도 끝없이 쌓이지 않게, 넘으면 버린다)
const MAX_PENDING_CONFIG = 256
const DEVICES_INTERVAL_MS = 50
// 로봇 자세(pose)와 경기 요소 표시 상태(gameState, 6a)의 간격(약 60 Hz). 둘은 같은 throttle 하나로 같은 틱의 값을 함께 보낸다:
// 따로 두면 공이 쉬다 움직이기 시작할 때 gameState만 새 박자로 나가 실려 가는 공이 로봇과 다른 틱으로 그려졌다(6a 리뷰)
const POSE_INTERVAL_MS = 16
// match 이벤트(6d-1)의 최소 간격(실제 밀리초). 단계가 바뀌거나 사건이 있거나 끝이면 바로 보내고, 그 밖에 경기 시계의 초나
// 점수가 바뀌었을 때만 이 간격으로 보낸다(spec-6d1 §5.2) [결정: 렌더러가 10 Hz 넘게 다시 그리지 않게]
const MATCH_INTERVAL_MS = 100
// 정지 대기(6d-1 §5.3): 끝난 실행의 세계를 마지막 출력으로 "모두 멈춤"(atRest)까지 더 돌리는 최대 가상 시간 [가정: CM 10.5는
// 모두 멈춘 뒤 판정하지만 멈춤의 수치 정의가 없고(Q&A 54 미답) 한도도 없다]. 묶음마다 이벤트 루프에 양보하는 틱 수
export const REST_WAIT_NANOS = 10_000_000_000
const REST_BATCH_TICKS = 100
// 한 묶음의 실제 시간 한도(ms): 틱 하나의 비용이 장면마다 100배쯤 다르므로 틱 수만으로는 메인 프로세스가 1 s 가까이 막힐 수 있다
// (공이 많이 엉킨 장면에서 100틱이 0.8–1.1 s, 6d-1 리뷰). 한도를 넘으면 묶음을 끊고 양보한다 [결정: UI·IPC가 한 프레임 안에 돌아오게]
const REST_BATCH_MS = 10
// 실행 하나에서 보내는 simNotice의 최대 수(세계가 안내를 끝없이 만들지 않게)
const MAX_SIM_NOTICES = 64
const LOG_FLUSH_MS = 50
const LOG_BATCH_MAX = 500
const MAX_LOG_TEXT = 64 * 1024
// 이보다 늦으면 따라잡지 않고 기준점을 다시 잡는다
export const MAX_LAG_MS = 100
const REALTIME_WINDOW_MS = 1000
const REALTIME_MIN_SPAN_MS = 200
const SAMPLE_GAP_MS = 20
export const STEP_MAX_NANOS = 1_000_000_000
const STDERR_TAIL_LINES = 30
const DETAIL_LIMIT = 2000
// JVM이 환경 변수를 읽었다는 안내(JAVA_TOOL_OPTIONS 등). 오류가 아니므로 crashed detail에 넣지 않는다.
const JVM_NOTICE = /^(?:NOTE: )?Picked up (?:JAVA_TOOL_OPTIONS|_JAVA_OPTIONS|JDK_JAVA_OPTIONS):/

export function isValidSpeed(speed: unknown): speed is PlaySpeed {
  return speed === 'max' || (typeof speed === 'number' && Number.isFinite(speed) && speed > 0)
}

// 장치 → 키 → 값. 장치 이름은 팀 구성에서 오므로('__proto__' 등) Map에 두고 보낼 때 Object.fromEntries로 만든다.
type InputState = Map<string, Map<string, DeviceValues[string]>>

function mergeInputs(into: InputState, inputs: unknown): void {
  if (typeof inputs !== 'object' || inputs === null) return
  for (const [device, values] of Object.entries(inputs)) {
    if (typeof values !== 'object' || values === null) continue
    let known = into.get(device)
    for (const [key, value] of Object.entries(values as Record<string, unknown>)) {
      // 배열은 웹캠 tags(isTagsInput: 키·길이·원소·id 규칙, 4d)만 복사해 받고 다른 배열·규칙에 어긋난 tags는 버린다
      // (세계는 이 규칙에 맞지 않는 배열을 만들지 않는다. 사이드카가 같은 규칙으로 한 번 더 거른다)
      const tags = isTagsInput(key, value)
      const ok =
        tags ||
        value === null ||
        typeof value === 'boolean' ||
        typeof value === 'string' ||
        (typeof value === 'number' && Number.isFinite(value))
      if (!ok) continue
      if (!known) {
        known = new Map()
        into.set(device, known)
      }
      known.set(key, tags ? [...value] : (value as DeviceValues[string]))
    }
  }
}

// 세계 자세의 관절 값(세계 설명의 관절 순번 순 q, rad 또는 m). 관절이 없으면 undefined(키를 넣지 않는다). 배열이 아니거나
// MAX_WORLD_JOINTS를 넘거나 유한하지 않은 값이 있으면 null이고, 그 자세를 버린다(x·y·yaw와 같은 규칙). 세계가 같은 배열을
// 다시 써도 이미 보낸 값이 바뀌지 않게 복사한다.
function poseJoints(pose: SimPose): number[] | undefined | null {
  const joints: unknown = pose.joints
  if (joints === undefined) return undefined
  if (!Array.isArray(joints) || joints.length > MAX_WORLD_JOINTS) return null
  return joints.every((q) => typeof q === 'number' && Number.isFinite(q)) ? [...joints] : null
}

// 경기 요소 끝 상태(elementSnapshot, 6a)의 모양: 공 수가 표시 상태와 같고, 공마다 아는 종류·유한한 수·boolean이다. 맞으면
// 새 객체로 복사한다(세계가 같은 객체를 다시 써도 보낸 값이 바뀌지 않게), 아니면 null(끝 상태를 싣지 않는다)
function elementSnapshot(value: unknown, count: number): SimElementState[] | null {
  if (!Array.isArray(value) || value.length !== count) return null
  const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
  const vec = (v: unknown): Vec3 | null => {
    if (typeof v !== 'object' || v === null) return null
    const { x, y, z } = v as Record<string, unknown>
    return finite(x) && finite(y) && finite(z) ? { x, y, z } : null
  }
  const out: SimElementState[] = []
  for (const item of value as unknown[]) {
    if (typeof item !== 'object' || item === null) return null
    const s = item as Record<string, unknown>
    const position = vec(s.position)
    const velocity = vec(s.velocity)
    const angularVelocity = vec(s.angularVelocity)
    const q = s.orientation
    if (
      !(ELEMENT_KINDS as readonly unknown[]).includes(s.kind) ||
      !position ||
      !velocity ||
      !angularVelocity ||
      !Array.isArray(q) ||
      q.length !== 4 ||
      !q.every(finite) ||
      typeof s.asleep !== 'boolean' ||
      typeof s.out !== 'boolean'
    )
      return null
    out.push({
      kind: s.kind as SimElementState['kind'],
      position,
      orientation: [q[0], q[1], q[2], q[3]],
      velocity,
      angularVelocity,
      asleep: s.asleep,
      out: s.out
    })
  }
  return out
}

function inputsRecord(state: InputState): Record<string, DeviceValues> {
  return Object.fromEntries(
    [...state].map(([device, values]) => [device, Object.fromEntries(values)])
  )
}

// 아직 보내지 않은 Dashboard 패킷 묶음(사이드카 dash 여럿을 합친 것)
type DashMerge = {
  tNanos: number
  cleared: boolean
  // 키 → 마지막 값(마지막 cleared 묶음부터)
  data: Map<string, string>
  log: string[] | null
  ops: DashOp[] | null
}

// 사이드카가 묶음 안에서 하는 것과 같다: cleared는 OR, data는 cleared 뒤부터, log·ops는 마지막 null 아닌 것.
// clearTelemetry는 그 앞의 data와 로그를 지우고(실제 웹 화면도 둘 다 지운다) 그림은 남긴다(실제 FieldView는 빈 묶음에
// 그림을 그대로 둔다). 지운 로그는 빈 배열이라 cleared 묶음의 log는 null이 아니다(사이드카도 그렇게 보낸다).
function mergeDash(into: DashMerge | null, message: DashMessage): DashMerge {
  const merged: DashMerge =
    into === null || message.cleared
      ? {
          tNanos: message.tNanos,
          cleared: message.cleared || (into?.cleared ?? false),
          data: new Map(),
          log: message.cleared ? [] : null,
          ops: into?.ops ?? null
        }
      : into
  merged.tNanos = message.tNanos
  for (const [key, value] of message.data) merged.data.set(key, value)
  if (message.log !== null) merged.log = message.log
  if (message.ops !== null) merged.ops = message.ops
  return merged
}

// 키 정렬(사이드카의 TreeMap과 같은 UTF-16 순서), 한 묶음의 키 한도까지
function dashData(data: Map<string, string>): [string, string][] {
  return [...data].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).slice(0, MAX_DASH_DATA)
}

function errorMessage(error: unknown): string {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  return text.length > DETAIL_LIMIT ? `${text.slice(0, DETAIL_LIMIT)}…` : text
}

// 일정 간격보다 자주 보내지 않는다. 사이에 온 요청은 간격이 지난 때 한 번(최신 값으로) 보낸다.
class Throttle {
  private last = -Infinity
  private timer: unknown = null

  constructor(
    private readonly clock: HostClock,
    private readonly interval: number,
    private readonly fire: () => void
  ) {}

  request(): void {
    if (this.timer !== null) return
    const now = this.clock.now()
    const wait = this.last + this.interval - now
    if (wait <= 0) {
      this.last = now
      this.fire()
      return
    }
    this.timer = this.clock.setTimeout(() => {
      this.timer = null
      this.last = this.clock.now()
      this.fire()
    }, wait)
  }

  // 기다리는 것이 있으면 지금 보낸다
  flush(): void {
    if (this.timer === null) return
    this.clock.clearTimeout(this.timer)
    this.timer = null
    this.last = this.clock.now()
    this.fire()
  }

  // 간격과 관계없이 지금 보낸다(기다리던 것은 이것이 대신한다)
  fireNow(): void {
    if (this.timer !== null) {
      this.clock.clearTimeout(this.timer)
      this.timer = null
    }
    this.last = this.clock.now()
    this.fire()
  }

  // 기다리는 것을 보내지 않고 버린다
  cancel(): void {
    if (this.timer === null) return
    this.clock.clearTimeout(this.timer)
    this.timer = null
  }
}

type Anchor = { wall: number; virt: number }

export class SidecarSession {
  readonly runId: string
  // 프로세스가 끝나면(그리고 finished를 보낸 뒤) 풀린다
  readonly done: Promise<void>

  private readonly clock: HostClock
  private readonly world: SimWorld
  private readonly timeouts: SessionTimeouts
  private readonly splitter = new LineSplitter()
  // 이 실행의 모의 저장소(RunRequest.firstFolder). 사이드카가 알린 그 안의 상대 경로를 절대 경로로 바꾼다.
  private readonly firstFolder: string
  // 틱 길이(RunRequest.tickNanos). 끝난 뒤 세계를 한 틱 더 돌릴 때 쓴다(settleWorld).
  private readonly tickNanos: number

  private phase: PlayPhase = 'preparing'
  private helloSeen = false
  private paused = false
  private speed: PlaySpeed
  private pending: TickMessage | null = null
  private replyTimer: unknown = null
  private anchor: Anchor | null = null
  private lastRepliedNanos: number | null = null
  private latestNanos = 0
  private lastLoops = 0
  private queued: DsEvent[] = []
  private startQueued = false
  private startNanos: number | null = null
  private stopRequested = false
  private stalled = false
  private step: { baseLoops: number; deadline: number } | null = null
  private gamepads: [GamepadState | null, GamepadState | null] = [null, null]
  private samples: Anchor[] = []

  // STOP 뒤 kill까지 남은 시간(STOP 전에는 null)
  private killRemaining: number | null = null
  private killTimer: unknown = null
  private killStartedAt = 0
  private killReason: KillReason | null = null
  private protocolError: string | null = null
  private shutdownSent = false
  private disposeTimer: unknown = null
  private helloTimer: unknown = null
  private exitTimer: unknown = null
  private statusTimer: unknown = null
  private lastStatusKey = ''

  private finishedEmitted = false
  private exitedFlag = false
  private resolveDone: () => void = () => {}

  private stderrLines: string[] = []
  private stderrPending = ''
  private logs: { tNanos: number; stream: LogMessage['stream']; text: string }[] = []
  private logTimer: unknown = null
  private telemetry: TelemetryMessage | null = null
  private readonly telemetryThrottle: Throttle
  private dash: DashMerge | null = null
  private readonly dashThrottle: Throttle
  private dashConfig: DashConfigMessage | null = null
  private readonly dashConfigThrottle: Throttle
  // stopping: 이 틱을 보낸 때 사이드카가 이미 STOP 처리(허브 fail safe)를 했다(OpModePhase 'stopping')
  private outputs: {
    tNanos: number
    outputs: Record<string, DeviceValues>
    stopping: boolean
  } | null = null
  private lastDevicesKey = ''
  private readonly devicesThrottle: Throttle
  // 세계가 보낸 입력: 다음 답에 실을 것(답 없이 넘긴 틱의 것도 합친다)과 지금까지의 누적(devices 이벤트)
  private pendingInputs: InputState = new Map()
  // Config 탭에서 바꾼 Dashboard 값(다음 tickReply.configSet)
  private pendingConfig: DashConfigSet[] = []
  private readonly inputState: InputState = new Map()
  private latestPose: ({ tNanos: number } & SimPose) | null = null
  private lastPoseKey = ''
  // 자세와 경기 요소 표시 상태를 함께 보낸다(POSE_INTERVAL_MS)
  private readonly poseThrottle: Throttle
  // 경기 요소(6a): 세계가 낸 마지막 표시 상태(revision이 바뀐 것만, 복사본), 보낸 revision, 공 수와 HIVE 수(6b, 첫 상태로
  // 정하고 실행 동안 바뀌지 않는다: 다른 수의 상태는 버린다), 끝에 실을 전체 정밀도 상태와 HIVE 상태(6b)
  private latestGame: ({ tNanos: number } & GameState) | null = null
  private sentGameRevision: number | null = null
  private gameCount: number | null = null
  private hiveCount: number | null = null
  private gameFinal: SimElementState[] | null = null
  private gameFinalHives: SimHiveState[] | null = null
  private readonly noticeKeys = new Set<string>()
  private worldFailed = false

  // 경기 관측기(6d-1): 없으면 아래는 모두 쓰이지 않는다
  private readonly match: SessionMatch | null
  // 사람 선수(6d-2). STOP이 적용되거나 끝나면 null로 접는다
  private humanPlayer: SessionHumanPlayer | null
  private readonly matchThrottle: Throttle
  // observe가 한 번이라도 성공했다(아니면 보낼 경기 상태가 없다: 컴파일 실패 등)
  private matchObserved = false
  // 관측기가 던졌다(worldError를 한 번 알리고 그 뒤로는 경기 이벤트를 보내지 않는다)
  private matchBroken = false
  private matchStopped = false
  private matchFinished = false
  // STOP이 적용된 뒤 마지막 match 이벤트까지: 렌더러가 "판정 중"을 보인다
  private matchJudging = false
  private matchForce = false
  // 아직 보내지 않은 사건(꺼낸 순서, 보낼 때 모두 싣는다: 조절로 버리지 않는다)
  private matchBuffer: MatchEvent[] = []
  private matchTNanos = 0
  private matchSentKey: string | null = null
  private matchSentPhase: string | null = null
  // finish가 시작되었고 finished는 아직 나가지 않은 동안(정지 대기): 새 명령·사이드카 메시지·kill 시간 초과를 받지 않는다
  private finishing: {
    reason: FinishReason | 'killed' | 'crashed'
    detail: string
    // 정지 대기에서 세계에 계속 주는 출력(마지막 틱의 것)
    outputs: Record<string, DeviceValues>
    // 마지막으로 돌린 세계 시각과 대기를 끝낼 시각
    t: number
    endT: number
    timer: unknown
  } | null = null
  private disposed = false

  constructor(
    private readonly process: SidecarProcess,
    request: RunRequest,
    private readonly options: SessionOptions
  ) {
    this.runId = options.runId
    this.firstFolder = request.firstFolder
    this.tickNanos = request.tickNanos
    this.clock = options.clock ?? systemClock
    this.world = options.world ?? EMPTY_WORLD
    this.match = options.match ?? null
    this.humanPlayer = options.humanPlayer ?? null
    this.timeouts = { ...DEFAULT_TIMEOUTS, ...options.timeouts }
    this.speed = isValidSpeed(options.speed) ? options.speed : 1
    this.telemetryThrottle = new Throttle(this.clock, TELEMETRY_INTERVAL_MS, () =>
      this.sendTelemetry()
    )
    this.dashThrottle = new Throttle(this.clock, TELEMETRY_INTERVAL_MS, () => this.sendDash())
    this.dashConfigThrottle = new Throttle(this.clock, TELEMETRY_INTERVAL_MS, () =>
      this.sendDashConfig()
    )
    this.devicesThrottle = new Throttle(this.clock, DEVICES_INTERVAL_MS, () => this.sendDevices())
    this.poseThrottle = new Throttle(this.clock, POSE_INTERVAL_MS, () => {
      this.sendPose()
      this.sendGame()
    })
    this.matchThrottle = new Throttle(this.clock, MATCH_INTERVAL_MS, () => this.sendMatch())
    this.done = new Promise((resolve) => {
      this.resolveDone = resolve
    })

    process.onStdout((chunk) => this.onStdout(chunk))
    process.onStderr((chunk) => this.onStderr(chunk))
    process.onExit((exit) => this.onExit(exit))

    this.emit({ type: 'phase', runId: this.runId, phase: 'preparing' })
    this.emitStatus(true)
    this.statusTimer = this.clock.setTimeout(() => this.statusTick(), STATUS_INTERVAL_MS)
    this.helloTimer = this.clock.setTimeout(() => {
      this.helloTimer = null
      this.protocolFail('no hello from the sidecar')
    }, this.timeouts.helloMs)
    // 사이드카는 hello를 보낸 뒤 stdin에서 run을 읽는다(먼저 보내도 쌓여 있다)
    process.send(request)
  }

  get finished(): boolean {
    return this.finishedEmitted
  }

  get exited(): boolean {
    return this.exitedFlag
  }

  // ---- 렌더러 명령 ----

  command(command: PlayCommand): void {
    if (this.finishedEmitted || this.finishing !== null) return
    switch (command.type) {
      case 'start':
        this.requestStart()
        break
      case 'stop':
        this.requestStop(true)
        break
      case 'pause':
        this.setPaused(command.paused)
        break
      case 'step':
        this.startStep()
        break
      case 'speed':
        this.setSpeed(command.speed)
        break
      case 'config':
        // 다음 틱 답에 싣는다(일시 정지 중이면 답을 보낼 때)
        if (this.pendingConfig.length < MAX_PENDING_CONFIG)
          this.pendingConfig.push({ path: [...command.path], value: command.value })
        break
    }
  }

  private takeConfig(): DashConfigSet[] {
    const config = this.pendingConfig
    this.pendingConfig = []
    return config
  }

  setGamepads(gamepads: [GamepadState | null, GamepadState | null]): void {
    this.gamepads = gamepads
  }

  // 정리: shutdown을 보내고 잠깐 기다린 뒤 끝낸다(창 닫기·앱 종료·다른 실행). 끝나면 풀린다.
  dispose(): Promise<void> {
    // 정지 대기 중이면 기다리지 않고 지금 상태로 끝낸다(새 실행·창 닫기가 오래 기다리지 않게)
    this.disposed = true
    this.abortRest()
    if (this.exitedFlag) return this.done
    this.cancelReply()
    if (!this.finishedEmitted && !this.shutdownSent) {
      this.shutdownSent = true
      this.process.send({ type: 'shutdown' })
    }
    if (this.disposeTimer === null) {
      this.disposeTimer = this.clock.setTimeout(() => {
        this.disposeTimer = null
        this.killNow('shutdownTimeout')
      }, this.timeouts.shutdownGraceMs)
    }
    return this.done
  }

  private requestStart(): void {
    if (this.phase !== 'init' || this.startQueued || this.stopRequested) return
    this.startQueued = true
    this.queued.push('start')
    if (this.paused) this.setPaused(false)
  }

  // unpause: 렌더러의 STOP은 일시 정지를 푼다. Autonomous 자동 정지는 그 틱의 답에 싣기만 한다(일시 정지는 그대로).
  private requestStop(unpause: boolean): void {
    if (this.finishedEmitted || this.finishing !== null || this.stopRequested) return
    this.stopRequested = true
    this.killRemaining = this.timeouts.stopKillMs
    if (this.stalled) {
      this.killNow('stalled')
      return
    }
    if (this.phase === 'preparing' || this.phase === 'compiling') {
      if (!this.shutdownSent) {
        this.shutdownSent = true
        this.process.send({ type: 'shutdown' })
      }
    } else {
      this.queued.push('stop')
    }
    if (unpause && this.paused) this.setPaused(false)
    this.updateKillTimer()
  }

  private setPaused(paused: boolean): void {
    if (paused === this.paused) return
    this.paused = paused
    this.step = null
    if (paused) {
      this.cancelReply()
      this.samples = []
      // 멈춘 자리(둔 틱의 자세·공)를 바로 보인다
      this.poseThrottle.flush()
      this.matchThrottle.flush()
    } else {
      this.reanchor()
      this.schedule()
    }
    this.updateKillTimer()
    this.emitStatus(true)
  }

  private startStep(): void {
    if (!this.paused || this.step) return
    const from = this.pending?.tNanos ?? this.lastRepliedNanos ?? this.latestNanos
    this.step = {
      baseLoops: this.pending?.loops ?? this.lastLoops,
      deadline: from + STEP_MAX_NANOS
    }
    if (this.pending) this.reply()
    this.updateKillTimer()
  }

  private setSpeed(speed: PlaySpeed): void {
    if (!isValidSpeed(speed) || speed === this.speed) return
    this.speed = speed
    this.samples = []
    this.reanchor()
    if (this.pending && !this.paused && !this.step) {
      this.cancelReply()
      this.schedule()
    }
    this.emitStatus(true)
  }

  // ---- 페이스 ----

  private reanchor(): void {
    this.anchor =
      this.lastRepliedNanos === null
        ? null
        : { wall: this.clock.now(), virt: this.lastRepliedNanos }
  }

  private cancelReply(): void {
    if (this.replyTimer === null) return
    this.clock.clearTimeout(this.replyTimer)
    this.replyTimer = null
  }

  private schedule(): void {
    const tick = this.pending
    if (
      !tick ||
      this.paused ||
      this.step ||
      this.replyTimer !== null ||
      this.finishedEmitted ||
      this.finishing !== null
    )
      return
    if (this.speed === 'max') {
      this.reply()
      return
    }
    const now = this.clock.now()
    this.anchor ??= { wall: now, virt: this.lastRepliedNanos ?? tick.tNanos }
    const due = this.anchor.wall + (tick.tNanos - this.anchor.virt) / (1e6 * this.speed)
    if (due <= now) {
      if (now - due > MAX_LAG_MS) this.anchor = { wall: now, virt: tick.tNanos }
      this.reply()
      return
    }
    this.replyTimer = this.clock.setTimeout(() => {
      this.replyTimer = null
      this.reply()
    }, due - now)
  }

  private reply(): void {
    const tick = this.pending
    if (!tick || this.finishedEmitted || this.finishing !== null) return
    this.cancelReply()
    this.pending = null
    const events = this.queued
    this.queued = []
    if (events.includes('start')) {
      this.startNanos = tick.tNanos
      // 경기 시계의 0초: 이 틱의 상태를 START 시각을 알고 한 번 더 관측한다(START 전에 도착해 이미 한 번 관측했다)
      this.matchObserveAt(tick.tNanos)
    }
    // 이 틱에 STOP이 적용된다: 경기가 끝났다(정지 대기와 마지막 판정은 끝낼 때)
    if (events.includes('stop')) {
      this.matchStop(tick.tNanos)
      this.humanStop()
    }
    // 세계는 이 틱이 도착할 때 이미 돌렸다(onTick → stepWorld)
    const inputs = inputsRecord(this.pendingInputs)
    this.pendingInputs = new Map()
    this.process.send({
      type: 'tickReply',
      tick: tick.tick,
      events,
      gamepads: this.gamepads,
      inputs,
      configSet: this.takeConfig()
    })
    this.lastRepliedNanos = tick.tNanos
    this.addSample(tick.tNanos)
    if (events.length > 0) this.emitStatus(true)
    this.updateKillTimer()
  }

  private onTick(tick: TickMessage): void {
    this.observe(tick.tNanos)
    // 틱이 왔다 = OpMode 스레드가 다시 가상 시계를 쓴다(stall이 풀렸다)
    this.stalled = false
    this.lastLoops = tick.loops
    this.outputs = {
      tNanos: tick.tNanos,
      outputs: tick.outputs,
      stopping: tick.phase === 'stopping'
    }
    this.stepWorld(tick.tNanos, tick.outputs)
    this.devicesThrottle.request()
    // 답하지 않은 틱이 있는데 새 틱이 오면(사이드카가 답을 기다리지 않은 틱) 앞의 것은 답 없이 넘긴다
    this.cancelReply()
    this.pending = tick
    if (
      this.options.flavor === 'Autonomous' &&
      this.options.autoStopAutonomous &&
      this.startNanos !== null &&
      tick.tNanos - this.startNanos >= AUTONOMOUS_SECONDS * 1e9
    )
      this.requestStop(false)
    // TeleOp 2:00 자동 정지(6d-1, 개인 설정): Autonomous 30초와 같은 방식으로 그 틱의 답에 STOP을 싣는다
    else if (
      this.match !== null &&
      this.match.stopTeleopAtEnd &&
      this.options.flavor === 'TeleOp' &&
      this.startNanos !== null &&
      tick.tNanos - this.startNanos >= this.match.teleopSeconds * 1e9
    )
      this.requestStop(false)
    if (this.finishedEmitted || this.exitedFlag) return
    if (this.step) {
      if (tick.loops > this.step.baseLoops || tick.tNanos >= this.step.deadline) {
        this.step = null
        this.poseThrottle.flush()
        this.matchThrottle.flush()
        this.updateKillTimer()
        this.emitStatus(true)
      } else {
        this.reply()
      }
      return
    }
    if (this.paused) {
      this.updateKillTimer()
      return
    }
    this.schedule()
  }

  // 세계를 tNanos까지 돌리고(틱 순서대로 한 번씩) 입력·자세·안내를 받아 둔다. 세계의 예외로 실행을 멈추지 않는다(돌려준 값은
  // 이번 틱이 던지지 않았는지: 정지 대기가 던진 세계를 더 돌리지 않는 데 쓴다).
  private stepWorld(tNanos: number, outputs: Record<string, DeviceValues>): boolean {
    let inputs: Record<string, DeviceValues>
    let pose: SimPose | null
    let game: GameState | null
    let notices: { code: SimNoticeCode; params: Record<string, string> }[]
    // 경기 관측기가 이 틱에 읽을 상태(6d-1). 관측기가 없으면 읽지 않는다
    let view: MatchView | null = null
    try {
      inputs = this.world.step(tNanos, outputs)
      pose = this.world.pose()
      // 경기 요소가 없는 세계(EMPTY_WORLD, 공을 끈 세계 설명)는 null
      game = this.world.gameState?.() ?? null
      notices = this.world.drainNotices()
      if (this.match !== null || this.humanPlayer !== null) view = this.world.matchView?.() ?? null
    } catch (error) {
      if (!this.worldFailed) {
        this.worldFailed = true
        this.simNotice(tNanos, 'worldError', { detail: errorMessage(error) })
      }
      return false
    }
    mergeInputs(this.pendingInputs, inputs)
    mergeInputs(this.inputState, inputs)
    const joints = pose ? poseJoints(pose) : null
    // 공은 자세와 같은 throttle이다(바뀌지 않은 revision은 sendGame이 거른다). 자세가 틀린 틱에도 공은 보낸다
    let display = game !== null && this.takeGame(tNanos, game)
    if (
      pose &&
      joints !== null &&
      Number.isFinite(pose.x) &&
      Number.isFinite(pose.y) &&
      Number.isFinite(pose.yaw)
    ) {
      this.latestPose = {
        tNanos,
        x: pose.x,
        y: pose.y,
        yaw: pose.yaw,
        blocked: pose.blocked === true,
        // 관절이 없는 세계는 키를 넣지 않는다(이벤트 모양이 관절 전과 같다)
        ...(joints === undefined ? {} : { joints })
      }
      display = true
    }
    if (display) this.poseThrottle.request()
    for (const notice of notices) this.simNotice(tNanos, notice.code, notice.params)
    if (view !== null && this.match !== null) this.matchObserve(tNanos, view)
    if (view !== null) this.humanPlan(tNanos, view)
    return true
  }

  // 사람 선수(6d-2): 이 틱의 상태로 다음 틱 경계에 넣을 공을 정해 세계에 넘긴다. 예외는 worldError로 한 번 알리고 투입만 접는다
  private humanPlan(tNanos: number, view: MatchView): void {
    if (this.humanPlayer === null) return
    try {
      this.world.setHumanEntries?.(this.humanPlayer.plan(tNanos, this.startNanos, view))
    } catch (error) {
      this.simNotice(tNanos, 'worldError', { detail: `human player: ${errorMessage(error)}` })
      this.humanStop()
    }
  }

  // 투입을 끝낸다(STOP이 적용된 틱, STOP 없이 끝난 실행, 예외): 정지 대기 동안에도 넣지 않는다
  private humanStop(): void {
    if (this.humanPlayer === null) return
    this.humanPlayer = null
    try {
      this.world.setHumanEntries?.([])
    } catch {
      // 요청을 비우지 못해도 실행을 끝내는 것을 막지 않는다
    }
  }

  // 경기 요소 표시 상태(6a): 모양이 맞고(isValidGameState: 정수 7칸·표식·HIVE 각·넘어간 횟수, 공 수와 HIVE 수는 실행의 첫
  // 상태와 같음) revision이 바뀐 것만 둔다(둔 때 true). 세계가 같은 배열을 다시 써도 보낸 값이 바뀌지 않게 복사한다. 모양이 틀린
  // 상태는 버리고 마지막 좋은 상태를 둔다(pose와 같은 규칙). HIVE 각이 없는 세계는 hives·hiveTips 키를 두지 않는다(이벤트 모양이
  // 6a와 같다)
  private takeGame(tNanos: number, game: GameState): boolean {
    if (!isValidGameState(game, this.gameCount ?? undefined, this.hiveCount ?? undefined))
      return false
    if (this.latestGame !== null && this.latestGame.revision === game.revision) return false
    const count = game.poses.length / GAME_POSE_STRIDE
    this.gameCount ??= count
    this.hiveCount ??= Array.isArray(game.hives) ? game.hives.length : 0
    this.latestGame = {
      tNanos,
      revision: game.revision,
      poses: [...game.poses],
      flags: Array.isArray(game.flags) ? [...game.flags] : new Array<number>(count).fill(0),
      // 모양 검사가 hiveTips를 hives와 같은 길이로 맞춰 두었다
      ...(Array.isArray(game.hives) && game.hives.length > 0
        ? { hives: [...game.hives], hiveTips: [...(game.hiveTips ?? [])] }
        : {})
    }
    return true
  }

  // 끝(finish): 세계의 전체 정밀도 상태(6d AUTO → TELEOP 이어 가기)를 마지막 gameState에 실을 final로 읽어 둔다(그다음 throttle을
  // 비우면 pose 다음에 final을 실은 gameState가 나간다, phase·finished 전). 경기 요소가 없는 실행(표시 상태를 받은 적 없음)은
  // 아무것도 하지 않는다. 끝 상태를 읽지 못하거나 모양이 틀리면 final 없이 끝난다(읽기 예외는 worldError 한 번)
  // HIVE 끝 상태(6b)도 같은 규칙이다: 표시 상태에 HIVE 각이 있었던 실행만 읽고(hiveSnapshot), 모양이 맞으면(validHiveStates: HIVE
  // 수가 표시 상태와 같음) finalHives로 싣는다
  private finishGame(): void {
    if (this.latestGame === null || this.gameCount === null) return
    let snapshot: unknown = null
    let hives: unknown = null
    const hiveCount = this.hiveCount ?? 0
    try {
      snapshot = this.world.elementSnapshot?.() ?? null
      if (hiveCount > 0) hives = this.world.hiveSnapshot?.() ?? null
    } catch (error) {
      if (!this.worldFailed) {
        this.worldFailed = true
        this.simNotice(this.latestGame.tNanos, 'worldError', { detail: errorMessage(error) })
      }
    }
    this.gameFinal = snapshot === null ? null : elementSnapshot(snapshot, this.gameCount)
    this.gameFinalHives = hives === null ? null : validHiveStates(hives, hiveCount)
  }

  // 끝: 마지막 틱의 출력으로 세계를 한 틱 더 돌린다(머리 주석의 "세계"). 받은 틱이 없으면(컴파일 실패 등) 돌리지 않는다.
  // 답(tickReply)은 보내지 않고 latestNanos도 옮기지 않는다(끝 시각은 사이드카의 것). 입력은 devices로, 자세는 pose로
  // phase·finished보다 먼저 나간다(finish가 그 뒤에 throttle을 비운다).
  private settleWorld(): boolean {
    const last = this.outputs
    if (last === null) return false
    const ok = this.stepWorld(last.tNanos + this.tickNanos, last.outputs)
    this.devicesThrottle.request()
    return ok
  }

  // 사이드카 안내의 매개변수. rrTuningSaved는 모의 저장소 기준 경로(path)에 절대 경로(file)를 더한다: 렌더러는 모의
  // 저장소가 어디인지 모르고, Console이 그 경로를 보이고 파일 관리자로 연다(revealSimFile이 다시 확인한다). 모의 저장소 밖을
  // 가리키는 경로면 더하지 않는다.
  private sidecarNoticeParams(message: NoticeMessage): Record<string, string> {
    if (message.code !== 'rrTuningSaved') return message.params
    // file은 메인만 채운다(사이드카가 보낸 file은 믿지 않고 버린다)
    const { file: _untrusted, ...params } = message.params
    void _untrusted
    const file = simFilePath(this.firstFolder, params.path ?? '')
    return file === null ? params : { ...params, file }
  }

  private simNotice(tNanos: number, code: SimNoticeCode, params: Record<string, string>): void {
    const key = JSON.stringify([code, params])
    if (this.noticeKeys.has(key) || this.noticeKeys.size >= MAX_SIM_NOTICES) return
    this.noticeKeys.add(key)
    this.flushLogs()
    this.emit({ type: 'simNotice', runId: this.runId, tNanos, code, params: { ...params } })
  }

  // ---- STOP 시간 초과 ----

  // 일시 정지로 틱을 두고 있는 동안은 세지 않는다(사이드카가 멈춘 것은 호스트 때문이다)
  private updateKillTimer(): void {
    if (
      this.killRemaining === null ||
      this.exitedFlag ||
      this.finishedEmitted ||
      this.finishing !== null ||
      this.killReason !== null
    ) {
      this.clearKillTimer()
      return
    }
    const holding = this.paused && this.pending !== null && this.step === null
    const now = this.clock.now()
    if (holding) {
      if (this.killTimer !== null) {
        this.killRemaining -= now - this.killStartedAt
        this.clearKillTimer()
      }
      return
    }
    if (this.killTimer !== null) return
    this.killStartedAt = now
    this.killTimer = this.clock.setTimeout(
      () => {
        this.killTimer = null
        this.killNow('stopTimeout')
      },
      Math.max(0, this.killRemaining)
    )
  }

  private clearKillTimer(): void {
    if (this.killTimer === null) return
    this.clock.clearTimeout(this.killTimer)
    this.killTimer = null
  }

  private killNow(reason: KillReason): void {
    if (this.exitedFlag) return
    this.killReason ??= reason
    this.clearKillTimer()
    this.cancelReply()
    this.process.kill()
  }

  private protocolFail(what: string): void {
    if (this.exitedFlag || this.protocolError !== null) return
    this.protocolError = what
    this.cancelReply()
    this.process.kill()
  }

  // ---- 사이드카 출력 ----

  private onStdout(chunk: string): void {
    if (this.protocolError !== null || this.exitedFlag) return
    try {
      for (const line of this.splitter.push(chunk)) {
        if (this.protocolError !== null) return
        if (line.trim() === '') continue
        // finished 뒤의 출력은 보지 않는다(프로세스가 곧 끝난다). 정지 대기 중(finishing)도 같다
        if (this.finishedEmitted || this.finishing !== null) continue
        this.handle(parseSidecarLine(line))
      }
    } catch (error) {
      this.protocolFail(error instanceof ProtocolError ? error.message : String(error))
    }
  }

  private onStderr(chunk: string): void {
    const lines = (this.stderrPending + chunk).split(/\r?\n/)
    this.stderrPending = (lines.pop() ?? '').slice(-DETAIL_LIMIT)
    for (const line of lines) this.pushStderr(line)
  }

  private pushStderr(line: string): void {
    if (line.trim() === '' || JVM_NOTICE.test(line)) return
    this.stderrLines.push(line.slice(0, DETAIL_LIMIT))
    if (this.stderrLines.length > STDERR_TAIL_LINES) this.stderrLines.shift()
  }

  private handle(message: SidecarMessage): void {
    if (!this.helloSeen && message.type !== 'hello') throw new ProtocolError('message before hello')
    switch (message.type) {
      case 'hello':
        if (this.helloSeen) throw new ProtocolError('second hello')
        this.helloSeen = true
        if (this.helloTimer !== null) {
          this.clock.clearTimeout(this.helloTimer)
          this.helloTimer = null
        }
        if (message.protocol !== SIDECAR_PROTOCOL_VERSION)
          throw new ProtocolError(
            `protocol ${message.protocol} (host speaks ${SIDECAR_PROTOCOL_VERSION})`
          )
        this.setPhase('compiling')
        break
      case 'compiled':
        this.flushLogs()
        this.emit({
          type: 'compiled',
          runId: this.runId,
          ok: message.ok,
          millis: message.millis,
          diagnostics: message.diagnostics.map((d): PlayDiagnostic => {
            const mapped =
              d.file === null ? { path: null, file: '' } : this.options.mapSource(d.file)
            return {
              kind: d.kind,
              path: mapped.path,
              file: mapped.file,
              line: d.line,
              column: d.column,
              message: d.message,
              code: d.code,
              hint: this.options.diagnosticHint?.(d) ?? null
            }
          })
        })
        break
      case 'linkReport':
        this.emit({
          type: 'linkWarnings',
          runId: this.runId,
          warnings: message.warnings.map((warning) => ({
            library: this.options.jarCoordinates?.[warning.jar] ?? path.basename(warning.jar),
            kind: warning.kind,
            from: warning.from,
            target: warning.target
          }))
        })
        break
      case 'state':
        this.observe(message.tNanos)
        this.setPhase(message.phase)
        break
      case 'tick':
        this.onTick(message)
        break
      case 'telemetry':
        this.observe(message.tNanos)
        // STOP 뒤(stopping)에 온 프레임은 버리고 STOP 전 마지막 프레임을 남긴다. 실제 DS는 곧
        // DefaultOpMode의 "Robot is stopped"로 바꾸고, 끊긴 OpMode 스레드의 하드웨어 읽기는 자리값이라
        // (사이드카 package-info "끊긴 스레드") 마지막 화면이 0으로 남으면 위치를 잃은 것처럼 보인다.
        if (this.phase === 'stopping' || this.phase === 'finished') break
        this.telemetry = message
        this.telemetryThrottle.request()
        break
      case 'dash':
        this.observe(message.tNanos)
        this.dash = mergeDash(this.dash, message)
        this.dashThrottle.request()
        break
      case 'dashConfig':
        this.observe(message.tNanos)
        this.dashConfig = message
        this.dashConfigThrottle.request()
        break
      case 'notice':
        this.observe(message.tNanos)
        this.simNotice(message.tNanos, message.code, this.sidecarNoticeParams(message))
        break
      case 'log':
        this.observe(message.tNanos)
        this.pushLog(message)
        break
      case 'error':
        this.observe(message.tNanos)
        if (message.kind === 'stall') {
          this.stalled = true
          if (this.stopRequested) this.killNow('stalled')
        }
        this.flushLogs()
        this.emit({
          type: 'error',
          runId: this.runId,
          tNanos: message.tNanos,
          kind: message.kind,
          message: message.message,
          exception: message.exception,
          thread: message.thread,
          stack: message.stack.map((frame): PlayStackFrame => ({
            className: frame.className,
            method: frame.method,
            file: frame.file,
            line: frame.line,
            path: frame.source === null ? null : this.options.mapSource(frame.source).path
          }))
        })
        break
      case 'finished':
        this.observe(message.tNanos)
        this.finish(message.reason, '')
        this.exitTimer = this.clock.setTimeout(() => {
          this.exitTimer = null
          if (!this.exitedFlag) this.process.kill()
        }, this.timeouts.exitAfterFinishedMs)
        break
    }
  }

  private observe(tNanos: number): void {
    if (tNanos > this.latestNanos) this.latestNanos = tNanos
  }

  private setPhase(phase: PlayPhase): void {
    if (phase === this.phase || this.finishedEmitted) return
    this.phase = phase
    this.flushLogs()
    this.emit({ type: 'phase', runId: this.runId, phase })
    this.emitStatus(true)
  }

  // ---- 프로세스 종료 ----

  private onExit(exit: ProcessExit): void {
    if (this.exitedFlag) return
    this.exitedFlag = true
    if (this.stderrPending) this.pushStderr(this.stderrPending)
    this.stderrPending = ''
    for (const timer of [this.helloTimer, this.exitTimer, this.disposeTimer, this.statusTimer])
      if (timer !== null) this.clock.clearTimeout(timer)
    this.helloTimer = this.exitTimer = this.disposeTimer = this.statusTimer = null
    this.clearKillTimer()
    this.cancelReply()
    if (!this.finishedEmitted) {
      const how = exit.code !== null ? `exit code ${exit.code}` : `signal ${exit.signal ?? '?'}`
      if (this.protocolError !== null)
        this.finish('crashed', this.detail(`protocol error: ${this.protocolError}`))
      else if (this.killReason !== null) this.finish('killed', this.killReason)
      else
        this.finish(
          'crashed',
          this.detail(this.splitter.hasPartial ? `${how}; truncated output` : how)
        )
    }
    // 정지 대기 중이면 대기가 끝나 finished를 보낸 뒤에 푼다(completeFinish)
    if (this.finishedEmitted) this.resolveDone()
  }

  // 머리줄 + stderr 끝부분(JVM 안내 줄은 뺀다)
  private detail(head: string): string {
    const text = [head, ...this.stderrLines].join('\n')
    return text.length > DETAIL_LIMIT ? `…${text.slice(-DETAIL_LIMIT)}` : text
  }

  private finish(reason: FinishReason | 'killed' | 'crashed', detail: string): void {
    if (this.finishedEmitted || this.finishing !== null) return
    this.cancelReply()
    this.pending = null
    this.step = null
    this.clearKillTimer()
    // 경기 관측기(6d-1): STOP이 적용되지 않고 끝났으면(OpMode가 스스로 끝남·종료·충돌) 지금 경기가 끝난 것이다
    this.matchEnsureStopped()
    this.humanStop()
    const settled = this.settleWorld()
    this.flushLogs()
    this.telemetryThrottle.flush()
    this.dashThrottle.flush()
    this.dashConfigThrottle.flush()
    // 정지 대기(6d-1 §5.3): 관측기가 있으면 세계가 "모두 멈출" 때까지 마지막 출력으로 더 돌린다(묶음마다 양보). 없으면 바로 끝낸다
    if (settled && this.beginRest(reason, detail)) return
    this.completeFinish(reason, detail)
  }

  // finished를 보내기까지의 나머지: 마지막 입력·자세·경기 요소 끝 상태·경기 점수를 보내고 단계를 finished로 바꾼다
  private completeFinish(reason: FinishReason | 'killed' | 'crashed', detail: string): void {
    if (this.finishedEmitted) return
    const rest = this.finishing
    if (rest !== null && rest.timer !== null) this.clock.clearTimeout(rest.timer)
    // 정지 대기에서 돌린 틱의 입력이 장치 탭에 남도록 한 번 더 보낸다(대기가 없었으면 settleWorld가 이미 요청했다)
    if (rest !== null) this.devicesThrottle.request()
    this.devicesThrottle.flush()
    this.finishGame()
    this.poseThrottle.flush()
    // 기다리던 것이 없었으면(마지막 상태를 이미 보냄) 같은 상태에 final(과 finalHives)만 실어 한 번 더 보낸다
    if (this.gameFinal !== null || this.gameFinalHives !== null) this.sendGame()
    this.matchComplete()
    this.emitStatus(true)
    this.finishedEmitted = true
    this.finishing = null
    if (this.statusTimer !== null) {
      this.clock.clearTimeout(this.statusTimer)
      this.statusTimer = null
    }
    if (this.helloTimer !== null) {
      this.clock.clearTimeout(this.helloTimer)
      this.helloTimer = null
    }
    this.phase = 'finished'
    this.emit({ type: 'phase', runId: this.runId, phase: 'finished' })
    // Autonomous가 제대로 끝났을 때만 DS처럼 다음 TeleOp을 고르게 한다
    const ended = reason === 'stopped' || reason === 'returned' || reason === 'terminated'
    this.emit({
      type: 'finished',
      runId: this.runId,
      tNanos: this.latestNanos,
      reason,
      detail,
      preselectTeleOp:
        this.options.flavor === 'Autonomous' && ended ? this.options.preselectTeleOp : ''
    })
    // 프로세스가 이미 끝났으면(정지 대기 중에 끝남) 이제 푼다
    if (this.exitedFlag) this.resolveDone()
  }

  // ---- 정지 대기(6d-1) ----

  // 끝난 실행을 세계가 atRest(모든 공 잠듦·HIVE 쉼·로봇 거의 멈춤)일 때까지 마지막 출력으로 더 돌린다. 시작할 수 없으면(관측기·
  // atRest 없음, 정리 중, 돌릴 출력 없음) false: 대기 없이 끝낸다. 이미 멈춰 있으면 바로 끝난다(true를 돌려주고 그 안에서 끝냄)
  private beginRest(reason: FinishReason | 'killed' | 'crashed', detail: string): boolean {
    const last = this.outputs
    // 경기가 끝나지 않았으면(START 전에 끝남·STOP을 적용하지 못함) 판정할 것이 없으니 기다리지 않는다
    if (
      this.match === null ||
      this.matchBroken ||
      !this.matchObserved ||
      !this.matchStopped ||
      this.disposed ||
      last === null ||
      typeof this.world.atRest !== 'function'
    )
      return false
    // settleWorld가 돌린 틱(last.tNanos + tickNanos)부터 센다
    const t = last.tNanos + this.tickNanos
    this.finishing = {
      reason,
      detail,
      // 사이드카가 fail safe를 걸지 못하고 끝났으면(충돌·프로토콜 오류·stall 종료) 같은 효과를 준다(failSafe.ts)
      outputs: last.stopping ? last.outputs : failSafeOutputs(last.outputs),
      t,
      endT: t + REST_WAIT_NANOS,
      timer: null
    }
    this.restBatch()
    return true
  }

  // 한 묶음(REST_BATCH_TICKS틱, 실제 시간 REST_BATCH_MS까지)을 돌리고, 아직 멈추지 않았으면 이벤트 루프에 양보한 뒤 다음 묶음을 부른다.
  // 세계 밖의 예외(알림·throttle·emit)가 나도 세션이 갇히지 않게 늘 끝낸다(finished를 보내고 done을 푼다)
  private restBatch(): void {
    const rest = this.finishing
    if (rest === null) return
    rest.timer = null
    let ended = false
    try {
      const began = this.clock.now()
      for (let i = 0; i < REST_BATCH_TICKS; i++) {
        if (this.restAtRest() || rest.t >= rest.endT) {
          ended = true
          break
        }
        rest.t += this.tickNanos
        // 세계가 던지면(worldError는 stepWorld가 한 번 알렸다) 더 돌리지 않고 있는 것으로 끝낸다
        if (!this.stepWorld(rest.t, rest.outputs)) {
          ended = true
          break
        }
        // 묶음이 실제 시간으로 길어지면 끊고 양보한다(가짜 시계는 now()가 늘 같아 틱 수 한도만 적용된다)
        if (this.clock.now() - began >= REST_BATCH_MS) break
      }
    } catch (error) {
      ended = true
      this.restFailed(error)
    }
    if (ended) this.completeRest(rest.reason, rest.detail)
    else rest.timer = this.clock.setTimeout(() => this.restBatch(), 0)
  }

  // 정지 대기를 마친다. 마무리(completeFinish)가 던져도 finished는 반드시 보내 컨트롤러가 '바쁨'에 갇히지 않게 한다
  private completeRest(reason: FinishReason | 'killed' | 'crashed', detail: string): void {
    try {
      this.completeFinish(reason, detail)
    } catch (error) {
      this.restFailed(error)
      if (this.finishedEmitted) return
      this.finishing = null
      this.finishedEmitted = true
      this.phase = 'finished'
      try {
        this.emit({ type: 'phase', runId: this.runId, phase: 'finished' })
        this.emit({
          type: 'finished',
          runId: this.runId,
          tNanos: this.latestNanos,
          reason,
          detail,
          preselectTeleOp: ''
        })
      } catch {
        // 보낼 수 없으면 더 할 수 있는 것이 없다
      }
      if (this.exitedFlag) this.resolveDone()
    }
  }

  // 정지 대기 중 세계 밖에서 난 예외: worldError를 한 번 알린다(알림 자체가 던져도 막지 않는다)
  private restFailed(error: unknown): void {
    if (this.worldFailed) return
    this.worldFailed = true
    try {
      this.simNotice(this.matchTNanos, 'worldError', { detail: errorMessage(error) })
    } catch {
      // 알릴 수 없어도 끝내는 것이 먼저다
    }
  }

  // 세계가 모두 멈췄는지. 던지면 worldError를 한 번 알리고 멈춘 것으로 본다(더 기다려 봐야 같다)
  private restAtRest(): boolean {
    try {
      return this.world.atRest?.() ?? true
    } catch (error) {
      if (!this.worldFailed) {
        this.worldFailed = true
        this.simNotice(this.matchTNanos, 'worldError', { detail: errorMessage(error) })
      }
      return true
    }
  }

  // 정리(창 닫기·새 실행)가 정지 대기 중에 오면 기다리지 않고 지금 상태로 끝낸다
  private abortRest(): void {
    const rest = this.finishing
    if (rest === null) return
    this.completeRest(rest.reason, rest.detail)
  }

  // ---- 경기 관측기(6d-1) ----

  // 관측기를 부르는 곳의 공통: 던지면 worldError를 한 번 알리고 이 실행의 경기 이벤트를 접는다(실행은 멈추지 않는다)
  private matchGuard(tNanos: number, what: string, run: () => void): void {
    if (this.matchBroken) return
    try {
      run()
    } catch (error) {
      this.matchBroken = true
      this.matchBuffer = []
      this.matchThrottle.cancel()
      this.simNotice(tNanos, 'worldError', { detail: `match ${what}: ${errorMessage(error)}` })
    }
  }

  // 틱 경계마다(세계를 돌린 직후): 관측기에 이 틱의 상태를 준다. START가 오기 전이면 startNanos는 null이다
  private matchObserve(tNanos: number, view: MatchView): void {
    const match = this.match
    if (match === null || this.matchFinished) return
    this.matchGuard(tNanos, 'observe', () => {
      match.observer.observe(tNanos, this.startNanos, view)
      this.matchObserved = true
      this.matchCollect(tNanos)
    })
  }

  // START가 적용된 틱: 세계는 이 틱이 도착할 때 이미 돌렸으니 지금 세계 상태가 그 틱의 것이다
  private matchObserveAt(tNanos: number): void {
    if (this.match === null || this.matchFinished) return
    const view = this.matchViewNow(tNanos)
    if (view !== null) this.matchObserve(tNanos, view)
  }

  // 지금 세계의 경기 상태(읽는 데 던지면 worldError 한 번, null)
  private matchViewNow(tNanos: number): MatchView | null {
    try {
      return this.world.matchView?.() ?? null
    } catch (error) {
      if (!this.worldFailed) {
        this.worldFailed = true
        this.simNotice(tNanos, 'worldError', { detail: errorMessage(error) })
      }
      return null
    }
  }

  // 관측 뒤: 쌓인 사건을 꺼내 보낼 것에 더하고, 사건이 있거나 단계가 바뀌었거나 force면 바로, 아니면 간격을 두고 보낸다
  private matchCollect(tNanos: number, force = false): void {
    const match = this.match
    if (match === null) return
    const events = match.observer.drainEvents()
    for (const event of events) this.matchBuffer.push(event)
    this.matchTNanos = tNanos
    if (force || events.length > 0 || match.observer.clock().phase !== this.matchSentPhase) {
      this.matchForce = force
      this.matchThrottle.fireNow()
    } else this.matchThrottle.request()
  }

  // STOP이 적용된 틱(또는 STOP 없이 끝난 실행의 마지막 상태)에 한 번: 경기가 끝났다. 그 뒤로 마지막 match 이벤트까지 "판정 중"이다
  private matchStop(tNanos: number): void {
    const match = this.match
    // START 전에 STOP·끝난 실행은 경기가 아니다(시계는 pre에 머물고 판정·정지 대기·final이 없다)
    if (
      match === null ||
      this.matchStopped ||
      this.matchFinished ||
      !this.matchObserved ||
      this.startNanos === null
    )
      return
    const view = this.matchViewNow(tNanos)
    if (view === null) return
    this.matchStopped = true
    this.matchGuard(tNanos, 'stop', () => {
      match.observer.stop(tNanos, this.startNanos, view)
      this.matchJudging = true
      this.matchCollect(tNanos, true)
    })
  }

  // STOP이 적용된 적 없이 끝나는 실행의 stop(마지막으로 본 틱 시각, 지금 세계 상태)
  private matchEnsureStopped(): void {
    if (this.match !== null && !this.matchStopped) this.matchStop(this.matchTNanos)
  }

  // 끝(정지 대기까지 마침): 마지막 평가와 final 이벤트. 관측한 틱이 없으면(컴파일 실패 등) 아무것도 보내지 않는다
  private matchComplete(): void {
    const match = this.match
    if (match === null || this.matchFinished || this.matchBroken || !this.matchObserved) return
    this.matchFinished = true
    this.matchThrottle.cancel()
    // 경기가 끝나지 않은 채 끝난 실행(START 전에 끝남): 평가·final 없이 쌓인 사건만 보낸다
    if (!this.matchStopped) {
      this.sendMatch()
      return
    }
    const tNanos = this.matchTNanos
    // 세계가 상태를 내주지 못하면 평가는 마지막 관측 그대로 두고 final 표시만 보낸다
    const view = this.matchViewNow(tNanos)
    if (view !== null)
      this.matchGuard(tNanos, 'finish', () => {
        match.observer.finish(tNanos, this.startNanos, view)
        for (const event of match.observer.drainEvents()) this.matchBuffer.push(event)
      })
    if (this.matchBroken) return
    this.matchJudging = false
    this.sendMatch(true)
  }

  // match 이벤트 하나: 시계·점수와 마지막으로 보낸 뒤 쌓인 사건 전부. 바뀐 것이 없고(단계·경기 시계의 초·점수 같음) 사건도
  // 없으면 보내지 않는다(force·final은 늘 보낸다)
  private sendMatch(final = false): void {
    const match = this.match
    const force = this.matchForce
    this.matchForce = false
    if (match === null || this.matchBroken || !this.matchObserved) return
    const clock = match.observer.clock()
    const score = match.observer.score()
    const key = JSON.stringify([clock.phase, Math.floor(clock.seconds), clock.finalMinute, score])
    const events = this.matchBuffer
    if (!final && !force && events.length === 0 && key === this.matchSentKey) return
    this.matchBuffer = []
    this.matchSentKey = key
    this.matchSentPhase = clock.phase
    this.emit({
      type: 'match',
      runId: this.runId,
      tNanos: this.matchTNanos,
      clock,
      score,
      events,
      ...(final ? { final: true } : this.matchJudging ? { judging: true } : {})
    })
  }

  // ---- 렌더러로 ----

  private emit(event: PlayEvent): void {
    this.options.emit(event)
  }

  private pushLog(message: LogMessage): void {
    const text =
      message.text.length > MAX_LOG_TEXT ? `${message.text.slice(0, MAX_LOG_TEXT)}…` : message.text
    this.logs.push({ tNanos: message.tNanos, stream: message.stream, text })
    if (this.logs.length >= LOG_BATCH_MAX) {
      this.flushLogs()
      return
    }
    this.logTimer ??= this.clock.setTimeout(() => {
      this.logTimer = null
      this.flushLogs()
    }, LOG_FLUSH_MS)
  }

  private flushLogs(): void {
    if (this.logTimer !== null) {
      this.clock.clearTimeout(this.logTimer)
      this.logTimer = null
    }
    if (this.logs.length === 0) return
    const entries = this.logs
    this.logs = []
    this.emit({ type: 'log', runId: this.runId, entries })
  }

  private sendTelemetry(): void {
    const message = this.telemetry
    if (!message) return
    this.telemetry = null
    this.emit({
      type: 'telemetry',
      runId: this.runId,
      tNanos: message.tNanos,
      frame: message.frame
    })
  }

  private sendDash(): void {
    const merged = this.dash
    if (!merged) return
    this.dash = null
    this.emit({
      type: 'dash',
      runId: this.runId,
      tNanos: merged.tNanos,
      cleared: merged.cleared,
      data: dashData(merged.data),
      log: merged.log,
      ops: merged.ops
    })
  }

  private sendDashConfig(): void {
    const message = this.dashConfig
    if (!message) return
    this.dashConfig = null
    this.emit({ type: 'dashConfig', runId: this.runId, tNanos: message.tNanos, root: message.root })
  }

  private sendDevices(): void {
    const latest = this.outputs
    if (!latest) return
    const inputs = inputsRecord(this.inputState)
    const key = JSON.stringify([latest.outputs, inputs])
    if (key === this.lastDevicesKey) return
    this.lastDevicesKey = key
    this.emit({
      type: 'devices',
      runId: this.runId,
      tNanos: latest.tNanos,
      outputs: latest.outputs,
      // 세계가 보낸 센서 값의 누적 상태(허브 원시 값)
      inputs
    })
  }

  private sendPose(): void {
    const pose = this.latestPose
    if (!pose) return
    // 관절만 움직여도(로봇은 서 있어도) 보내도록 관절 값도 키에 넣는다
    const key = JSON.stringify([pose.x, pose.y, pose.yaw, pose.blocked, pose.joints ?? null])
    if (key === this.lastPoseKey) return
    this.lastPoseKey = key
    this.emit({ type: 'pose', runId: this.runId, ...pose })
  }

  // 경기 요소 표시 상태(6a): revision이 보낸 것과 같으면 보내지 않는다(끝 상태 final·finalHives를 실을 때만 같은 상태를 다시
  // 보낸다). 표식이 모두 0이면 flags 키를 넣지 않는다(이벤트가 짧다). HIVE 각과 넘어간 횟수(6b)는 있을 때만 hives·hiveTips로
  // 함께 싣는다
  private sendGame(): void {
    const game = this.latestGame
    if (!game) return
    const final = this.gameFinal
    const finalHives = this.gameFinalHives
    if (game.revision === this.sentGameRevision && final === null && finalHives === null) return
    this.sentGameRevision = game.revision
    this.gameFinal = null
    this.gameFinalHives = null
    this.emit({
      type: 'gameState',
      runId: this.runId,
      tNanos: game.tNanos,
      revision: game.revision,
      poses: game.poses,
      ...(game.flags.some((flag) => flag !== 0) ? { flags: game.flags } : {}),
      ...(game.hives !== undefined ? { hives: game.hives, hiveTips: game.hiveTips ?? [] } : {}),
      ...(final !== null ? { final } : {}),
      ...(finalHives !== null ? { finalHives } : {})
    })
  }

  private addSample(virt: number): void {
    const now = this.clock.now()
    const last = this.samples[this.samples.length - 1]
    if (last && now - last.wall < SAMPLE_GAP_MS) return
    this.samples.push({ wall: now, virt })
  }

  // 최근 1초 동안 가상 시간이 실제 시간보다 몇 배 흘렀나. 일시 정지 중이면 0, 잴 만큼 쌓이지 않았으면 설정한 속도
  // (최대면 0).
  private realtime(): number {
    if (this.paused) return 0
    const now = this.clock.now()
    while (this.samples.length > 1 && this.samples[1].wall <= now - REALTIME_WINDOW_MS)
      this.samples.shift()
    const first = this.samples[0]
    const nominal = this.speed === 'max' ? 0 : this.speed
    if (!first || this.lastRepliedNanos === null) return nominal
    const span = now - first.wall
    if (span < REALTIME_MIN_SPAN_MS) return nominal
    return Math.round(((this.lastRepliedNanos - first.virt) / 1e6 / span) * 1000) / 1000
  }

  private emitStatus(force: boolean): void {
    if (this.finishedEmitted) return
    const event: PlayEvent = {
      type: 'status',
      runId: this.runId,
      tNanos: this.latestNanos,
      paused: this.paused,
      speed: this.speed,
      realtime: this.realtime(),
      startedNanos:
        this.startNanos === null ? null : Math.max(0, this.latestNanos - this.startNanos)
    }
    const key = JSON.stringify(event)
    if (!force && key === this.lastStatusKey) return
    this.lastStatusKey = key
    this.emit(event)
  }

  private statusTick(): void {
    this.statusTimer = null
    if (this.finishedEmitted || this.exitedFlag) return
    this.emitStatus(false)
    this.statusTimer = this.clock.setTimeout(() => this.statusTick(), STATUS_INTERVAL_MS)
  }
}
