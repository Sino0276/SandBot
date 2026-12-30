import { MAX_DASH_CONFIG_DEPTH, MAX_DASH_TEXT } from '../../shared/dashboard'
import type { GradleProject } from '../../shared/gradle'
import type {
  GamepadState,
  JdkInfo,
  PlayCommand,
  PlayEvent,
  PlayInitResult
} from '../../shared/play'
import type { RegistrarRef } from '../../shared/sidecarProtocol'
import { javaTool } from '../jdk'
import {
  buildRunRequest,
  DASHBOARD_JAR,
  dashboardJarPath,
  javaArgs,
  prepareRun,
  sourceMapper,
  validateRequest,
  type Failure,
  type LibraryRequest,
  type LibraryResolution,
  type PlatformResolution,
  type SidecarFiles
} from './launch'
import type { HumanPlayerFactory } from './humanPlayer'
import type { MatchFactory } from './match'
import type { SidecarProcess, SpawnSidecar } from './process'
import { isValidSpeed, SidecarSession, type HostClock, type SessionTimeouts } from './session'
import type { WorldFactory } from './world'

// 실행(Play) 관리: 한 번에 사이드카 하나. playInit은 확인(루트 → OpMode 소스 → 로봇 구성, 여기까지 맞으면 그 프로젝트의 코드
// 실행을 믿는다고 기억한다 → 사이드카 → JDK → 바쁨) 뒤 팀 Gradle 파일을 읽어 컴파일 기준(Android 플랫폼 API)과 라이브러리를
// 정하고(그동안 STOP으로 취소), TeamCode의 등록기(@OpModeRegistrar, 실제 SDK처럼 실행마다 모두 돈다)와 프로젝트의 모의
// 저장소(AppUtil.ROOT_FOLDER)를 정한 뒤 JVM을 띄우고 SidecarSession을 만든다. 명령·게임패드는 그 실행을 시작한 창의 것만
// 받는다. 아직 끝나지 않은 실행이 있으면 busy. 끝났지만(finished) 프로세스가 남아 있으면 새 실행 전에 정리한다(shutdown →
// 잠깐 기다림 → kill).

// 이벤트를 받을 창(Electron은 WebContents, 테스트는 가짜). 같은 창은 같은 객체여야 한다.
export type PlayOwner = { send: (event: PlayEvent) => void }

export type ControllerDeps = {
  resolveJdk: () => Promise<JdkInfo | null>
  locateSidecar: () => Promise<SidecarFiles | Failure>
  spawn: SpawnSidecar
  // 사이드카의 작업 폴더(빈 폴더)를 만들고, 실행이 끝나면 지운다
  makeRunDir: () => Promise<string>
  removeRunDir: (dir: string) => Promise<void>
  platform: NodeJS.Platform
  env: NodeJS.ProcessEnv
  clock?: HostClock
  timeouts?: Partial<SessionTimeouts>
  // 실행마다 새 세계(요청의 world로 만든다). 없으면 EMPTY_WORLD.
  world?: WorldFactory
  // 실행마다 경기 관측기(6d-1, match.ts createSessionMatch: 점수를 켰고 세계가 matchView를 갖고 시즌에 득점표가 있을 때만).
  // 없거나 null이면 경기 이벤트를 보내지 않는다(예전과 같다).
  match?: MatchFactory
  // 실행마다 사람 선수 투입(6d-2, humanPlayer.ts createSessionHumanPlayer). 없거나 null이면 투입하지 않는다
  humanPlayer?: HumanPlayerFactory
  // 팀 코드의 currentTimeMillis 시작값
  epochMillis?: () => number
  // 팀 Gradle 파일 읽기(프로젝트 루트 안만). 없으면 빈 프로젝트.
  readGradle?: (projectRoot: string) => Promise<GradleProject>
  // compileSdk(부 버전 compileSdkMinor)의 플랫폼 API jar(javac 부트 클래스패스). 없으면 [](--release 8, 시험만).
  resolvePlatform?: (
    projectRoot: string,
    compileSdk: number | null,
    compileSdkMinor: number | null
  ) => Promise<PlatformResolution | Failure>
  // 라이브러리 받기·캐시. 없으면 라이브러리 없음.
  resolveLibraries?: (request: LibraryRequest) => Promise<LibraryResolution | Failure>
  // TeamCode의 모든 등록기(@OpModeRegistrar, 소스는 절대 경로). 실제 SDK처럼 실행마다 모두 돈다. 없으면 [].
  registrars?: (root: string) => Promise<RegistrarRef[]>
  // 등록기 OpMode의 preselectTeleOp(등록기 OpMode 목록 캐시의 transitionTarget, 모르면 '')
  registeredPreselect?: (root: string, name: string) => string
  // 프로젝트의 모의 저장소(AppUtil.ROOT_FOLDER)를 만들고 그 경로를 준다. 없으면 실행 작업 폴더.
  makeFirstFolder?: (projectRoot: string) => Promise<string>
  // INIT은 팀 코드를 실행하므로 그 프로젝트(절대 경로)의 코드를 믿는다고 기억한다(codeTrust.ts, 등록기 OpMode 목록이 본다)
  grantCodeTrust?: (projectRoot: string) => Promise<void>
}

export const EMPTY_GRADLE: GradleProject = {
  dependencies: [],
  repositories: [],
  compileSdk: null,
  compileSdkMinor: null,
  diagnostics: [],
  files: []
}

export function noLibraries(request: LibraryRequest): Promise<LibraryResolution> {
  return Promise.resolve({
    ok: true,
    report: {
      entries: [],
      gradle: request.gradle.diagnostics,
      compileSdk: request.gradle.compileSdk,
      compileSdkMinor: request.gradle.compileSdkMinor,
      platform: null
    },
    compileClasspath: [],
    libraryClasspath: [],
    jarCoordinates: {},
    diagnosticHint: () => null
  })
}

type Active = { session: SidecarSession; owner: PlayOwner }

function isFailure(value: object): value is Failure {
  return 'ok' in value && value.ok === false
}

const AXES = ['left_stick_x', 'left_stick_y', 'right_stick_x', 'right_stick_y'] as const
const TRIGGERS = ['left_trigger', 'right_trigger'] as const
const BUTTONS = [
  'dpad_up',
  'dpad_down',
  'dpad_left',
  'dpad_right',
  'a',
  'b',
  'x',
  'y',
  'guide',
  'start',
  'back',
  'left_bumper',
  'right_bumper',
  'left_stick_button',
  'right_stick_button',
  'touchpad'
] as const

function clampNumber(value: unknown, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : 0
}

// 렌더러가 보낸 게임패드(믿지 않는 입력)를 정해진 필드만 담은 값으로. 객체가 아니면 연결되지 않은 것(null).
export function sanitizeGamepad(value: unknown): GamepadState | null {
  if (typeof value !== 'object' || value === null) return null
  const data = value as Record<string, unknown>
  const state = {} as Record<string, number | boolean>
  for (const key of AXES) state[key] = clampNumber(data[key], -1, 1)
  for (const key of TRIGGERS) state[key] = clampNumber(data[key], 0, 1)
  for (const key of BUTTONS) state[key] = data[key] === true
  return state as GamepadState
}

export function parseCommand(value: unknown): PlayCommand | null {
  if (typeof value !== 'object' || value === null) return null
  const data = value as Record<string, unknown>
  switch (data.type) {
    case 'start':
    case 'stop':
    case 'step':
      return { type: data.type }
    case 'pause':
      return typeof data.paused === 'boolean' ? { type: 'pause', paused: data.paused } : null
    case 'speed':
      return isValidSpeed(data.speed) ? { type: 'speed', speed: data.speed } : null
    case 'config': {
      // Dashboard 설정 경로(루트부터 이름들)와 값 글자. 사이드카가 형식에 맞는지 다시 본다.
      const { path, value } = data
      if (
        !Array.isArray(path) ||
        path.length === 0 ||
        path.length > MAX_DASH_CONFIG_DEPTH ||
        !path.every((name) => typeof name === 'string' && name.length <= MAX_DASH_TEXT) ||
        typeof value !== 'string' ||
        value.length > MAX_DASH_TEXT
      )
        return null
      return { type: 'config', path: [...(path as string[])], value }
    }
    default:
      return null
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class PlayController {
  private active: Active | null = null
  private starting = false
  // Gradle 읽기부터 라이브러리를 다 받을 때까지의 INIT(그 창의 STOP·창 닫기가 취소한다)
  private preparing: { owner: PlayOwner; abort: AbortController } | null = null
  // 창마다 disposeOwner를 부른 횟수. 준비(await) 중에 그 창이 닫히거나 새로고침되면 띄운 실행을 바로 정리한다
  // (아니면 받을 창이 없는 JVM이 남아 다른 실행을 busy로 막는다).
  private readonly disposals = new WeakMap<PlayOwner, number>()

  constructor(private readonly deps: ControllerDeps) {}

  // 프로세스가 아직 살아 있는지(앱을 끝내기 전에 정리할 것이 있는지)
  get hasProcess(): boolean {
    return this.active !== null && !this.active.session.exited
  }

  async init(input: unknown, owner: PlayOwner): Promise<PlayInitResult> {
    const generation = this.disposals.get(owner) ?? 0
    const ownerGone = (): boolean => (this.disposals.get(owner) ?? 0) !== generation
    const request = validateRequest(input)
    if (isFailure(request)) return request
    const prepared = await prepareRun(request)
    if (isFailure(prepared)) return prepared
    // 사용자가 INIT을 눌러 이 프로젝트의 코드를 실행하기로 했다(등록기 목록도 같은 코드를 실행한다). 기억하지 못해도 실행은 한다.
    await this.deps.grantCodeTrust?.(prepared.projectRoot).catch(() => undefined)
    const files = await this.deps.locateSidecar()
    if (isFailure(files)) return files
    const jdk = await this.deps.resolveJdk()
    if (!jdk) return { ok: false, code: 'noJdk', detail: '' }
    if (ownerGone()) return { ok: false, code: 'failed', detail: 'the window was closed' }
    // 확인과 표시를 같은 동기 구간에서 한다(동시에 온 playInit 둘이 같이 통과하지 않게)
    if (this.starting || (this.active && !this.active.session.finished))
      return { ok: false, code: 'busy', detail: '' }
    this.starting = true
    // 여기서부터 라이브러리를 다 받을 때까지 그 창의 STOP·창 닫기가 INIT을 취소한다(Gradle 읽기·플랫폼 jar는 끝난 뒤
    // 다음 단계로 가지 않는다). 첫 진행 알림 전에 누른 STOP도 받기를 시작하지 않게 한다.
    const abort = new AbortController()
    this.preparing = { owner, abort }
    const cancelled: PlayInitResult = { ok: false, code: 'cancelled', detail: '' }
    try {
      const gradle = await (this.deps.readGradle?.(prepared.projectRoot) ??
        Promise.resolve(EMPTY_GRADLE))
      if (abort.signal.aborted) return cancelled
      const platform = await (this.deps.resolvePlatform?.(
        prepared.projectRoot,
        gradle.compileSdk,
        gradle.compileSdkMinor
      ) ??
        Promise.resolve<PlatformResolution>({
          ok: true,
          bootClasspath: [],
          api: null,
          minor: null,
          guessed: false
        }))
      if (abort.signal.aborted) return cancelled
      if (isFailure(platform)) return platform
      // 해석이 끝난 뒤에 오는 진행(이기지 못한 버전의 미리 받기가 늦게 끝남)은 보내지 않는다. 보고 뒤의 진행은
      // 실행 내내 남는 진행 알림이 되고, 그 [취소]는 도는 OpMode를 멈춘다.
      let settled = false
      let libraries: LibraryResolution | Failure
      try {
        libraries = await (this.deps.resolveLibraries ?? noLibraries)({
          projectRoot: prepared.projectRoot,
          gradle,
          signal: abort.signal,
          progress: (progress) => {
            if (!settled) owner.send({ type: 'libraryProgress', runId: request.runId, ...progress })
          }
        })
      } finally {
        settled = true
        this.preparing = null
      }
      if (abort.signal.aborted) return cancelled
      if (isFailure(libraries)) return libraries
      // FTC Dashboard 대체를 쓰는 실행인데 이 사이드카 빌드에 그 jar가 없으면 다른 사이드카 파일처럼 안내한다(JVM이 라이브러리
      // jar를 읽지 못한다고 늦게 실패하지 않게)
      if (
        files.dashboardJar === null &&
        libraries.libraryClasspath.includes(dashboardJarPath(files.dir))
      )
        return { ok: false, code: 'noSidecar', detail: `${DASHBOARD_JAR} not found` }
      owner.send({
        type: 'libraryReport',
        runId: request.runId,
        report: {
          ...libraries.report,
          platform:
            platform.api === null
              ? null
              : { api: platform.api, minor: platform.minor, guessed: platform.guessed }
        }
      })
      if (ownerGone()) return { ok: false, code: 'failed', detail: 'the window was closed' }
      // 등록기(annotated OpMode를 실행할 때도 모두)와 모의 저장소
      const registrars = (await this.deps.registrars?.(request.root).catch(() => [])) ?? []
      let firstFolder: string | null = null
      if (this.deps.makeFirstFolder) {
        try {
          firstFolder = await this.deps.makeFirstFolder(prepared.projectRoot)
        } catch (error) {
          return { ok: false, code: 'failed', detail: `sim files: ${errorText(error)}` }
        }
      }
      const registeredName = request.opMode.registeredName
      const preselectTeleOp =
        registeredName === null
          ? prepared.preselectTeleOp
          : request.opMode.flavor === 'Autonomous'
            ? (this.deps.registeredPreselect?.(request.root, registeredName) ?? '')
            : ''
      if (this.active) await this.active.session.dispose()
      const runDir = await this.deps.makeRunDir()
      let process: SidecarProcess
      try {
        process = await this.deps.spawn(
          javaTool(jdk.home, 'java', this.deps.platform),
          javaArgs(files, this.deps.platform),
          { cwd: runDir, env: this.deps.env }
        )
      } catch (error) {
        await this.deps.removeRunDir(runDir).catch(() => undefined)
        return { ok: false, code: 'failed', detail: errorText(error) }
      }
      const world = this.deps.world?.(request.world)
      // 경기 관측기(6d-1): 없으면 null → 경기 이벤트를 보내지 않는다
      const match = world ? (this.deps.match?.(request, world) ?? undefined) : undefined
      const humanPlayer = world ? (this.deps.humanPlayer?.(request, world) ?? undefined) : undefined
      const session = new SidecarSession(
        process,
        buildRunRequest(
          prepared,
          request,
          {
            bootClasspath: platform.bootClasspath,
            compileClasspath: [files.sdkJar, ...libraries.compileClasspath],
            libraryClasspath: libraries.libraryClasspath
          },
          { registrars, firstFolder: firstFolder ?? runDir },
          (this.deps.epochMillis ?? Date.now)()
        ),
        {
          runId: request.runId,
          flavor: request.opMode.flavor,
          speed: request.settings.speed,
          autoStopAutonomous: request.settings.autoStopAutonomous,
          preselectTeleOp,
          mapSource: sourceMapper(prepared.projectRoot),
          jarCoordinates: libraries.jarCoordinates,
          diagnosticHint: libraries.diagnosticHint,
          emit: (event) => owner.send(event),
          clock: this.deps.clock,
          world,
          match,
          humanPlayer,
          timeouts: this.deps.timeouts
        }
      )
      const active: Active = { session, owner }
      this.active = active
      void session.done.then(async () => {
        await this.deps.removeRunDir(runDir).catch(() => undefined)
        if (this.active === active) this.active = null
      })
      if (ownerGone()) {
        void session.dispose()
        return { ok: false, code: 'failed', detail: 'the window was closed' }
      }
      return {
        ok: true,
        ...(prepared.configMissing ? { configMissing: true as const } : {}),
        ...(prepared.configStale ? { configStale: true as const } : {})
      }
    } finally {
      this.starting = false
      // Gradle 읽기·플랫폼 jar에서 끝났거나 던졌을 때(starting이라 이 INIT의 것이다)
      this.preparing = null
    }
  }

  // 실행이 없거나 다른 창의 명령이면 무시한다. INIT을 준비하는 중(Gradle 읽기~라이브러리 받기)이면 그 창의 STOP이
  // INIT을 취소한다.
  command(input: unknown, owner: PlayOwner): void {
    const command = parseCommand(input)
    if (!command) return
    const preparing = this.preparing
    if (preparing && preparing.owner === owner && command.type === 'stop') {
      preparing.abort.abort()
      return
    }
    const active = this.active
    if (!active || active.owner !== owner) return
    active.session.command(command)
  }

  gamepads(input: unknown, owner: PlayOwner): void {
    const active = this.active
    if (!active || active.owner !== owner || !Array.isArray(input) || input.length !== 2) return
    active.session.setGamepads([sanitizeGamepad(input[0]), sanitizeGamepad(input[1])])
  }

  // 창이 닫히거나 새로고침되면 그 창의 실행을 정리한다(받는 중인 라이브러리도 멈춘다)
  disposeOwner(owner: PlayOwner): Promise<void> {
    this.disposals.set(owner, (this.disposals.get(owner) ?? 0) + 1)
    if (this.preparing?.owner === owner) this.preparing.abort.abort()
    const active = this.active
    if (!active || active.owner !== owner) return Promise.resolve()
    return active.session.dispose()
  }

  disposeAll(): Promise<void> {
    return this.active ? this.active.session.dispose() : Promise.resolve()
  }
}
