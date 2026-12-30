import i18n from 'i18next'
import type {
  GrantCodeTrustResult,
  ListOpModesResult,
  ListRegisteredResult,
  PlayEvent,
  PlayInitResult,
  PlaySpeed
} from '../../../shared/play'
import { openPreferences, showDialog } from '../editor/dialogStore'
import { sensorSelfHit } from '../editor/hardware/sensorSelfHit'
import { massModelFor } from '../editor/mass/useMassModel'
import { useEditorStore } from '../editor/editorStore'
import { dismissNotice, showNotice, type NoticeKey } from '../editor/noticeStore'
import { commitFocusedInput } from '../editor/useDraft'
import { ipcErrorDetail } from '../java/ipcError'
import { saveProject } from '../project/projectActions'
import { useProjectStore } from '../project/projectStore'
import { objectLocalBounds } from '../scene/localBounds'
import { objectHullPoints } from '../scene/meshHull'
import { useSceneStore } from '../scene/sceneStore'
import { formatLength, loadLengthUnit, type LengthUnit } from '../units/units'
import type { ConsoleEntry } from './consoleModel'
import { initConfigSources, refreshConfigSources } from './dashConfigApply'
import { configCommandFits } from './dashConfigModel'
import {
  browserGamepads,
  createGamepadPoller,
  padInfo,
  samePadSlots,
  type GamepadPair
} from './gamepad'
import {
  createKeyboardPad,
  focusSceneView,
  installKeyboardGamepad,
  keyboardPadActive,
  useKeyboardPadStore,
  type PadKeyEvent
} from './keyboardGamepad'
import { installLibraryNotice } from './libraryNotice'
import { matchRequestFor, seasonHasScoring } from './matchOptions'
import { EMPTY_MATCH, initialMatch } from './matchState'
import { compareOpModes, findOpMode, opModeKey, preselectedTeleOp } from './opModeList'
import { browserStorage, loadLastOpMode, runSettings, saveLastOpMode } from './playSettings'
import {
  consoleEntry,
  EMPTY_OPMODE_LIST,
  EMPTY_REGISTERED_LIST,
  isRunActive,
  listedOpModes,
  newRun,
  showsRegisteredConsent,
  usePlayStore,
  withEntries,
  withPendingConfig,
  type PlayData,
  type PlayRunField,
  type RegisteredListState,
  type RegisteredProblem
} from './playStore'
import { chooseRobotConfig, expectedConfig, generationWarning } from './robotConfig'
import {
  buildWorldSpec,
  robotNeedsMassModel,
  runFieldOf,
  withRunField,
  WORLD_INFO_NOTICES,
  type WorldSpecResult
} from './worldSpec'
import { ballLayerFor, runElementsOf, withElements } from './worldElements'
import { withSensorNoise, withSensorWarnings } from './worldSensors'
import { runCamerasOf, withCameraWarnings } from './worldCameras'
import { cameraSelfHit } from '../editor/hardware/cameraSelfHit'
import { tagsHiddenByBalls } from '../editor/hardware/cameraReading'
import { sensorEditPose } from '../editor/hardware/sensorReading'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'

// 실행 흐름: OpMode 목록 읽기, INIT(필요하면 저장) → START → STOP, 일시 정지·한 단계·속도, 게임패드,
// 그리고 메인의 PlayEvent를 스토어에 넣는 구독. JVM·컴파일·페이스는 메인(src/main/sidecar)이 맡는다.

// ---- OpMode 목록 ----

let opModeRequest = 0

// TeamCode의 OpMode를 다시 읽는다(프로젝트를 열 때, 선택 목록을 열 때, 창 포커스 때). 늦게 온 이전 결과는 버린다.
// 등록기(@OpModeRegistrar)가 있으면 그것이 등록하는 OpMode도 읽는다(refreshRegisteredOpModes, 메인은 이 프로젝트의 코드 실행을
// 믿은 뒤에만 등록기를 실행하고 그 전에는 needsConsent로 답한다 — confirmRegisteredConsent).
export async function refreshOpModes(): Promise<void> {
  const root = useProjectStore.getState().root
  const request = ++opModeRequest
  if (!root) {
    usePlayStore.setState({ opModeList: EMPTY_OPMODE_LIST })
    return
  }
  const current = usePlayStore.getState().opModeList
  // 같은 프로젝트면 이전 목록을 보인 채로 읽는다
  if (current.root !== root)
    usePlayStore.setState({ opModeList: { ...EMPTY_OPMODE_LIST, root, status: 'loading' } })
  let result: ListOpModesResult
  try {
    result = await window.api.listOpModes(root)
  } catch (error) {
    result = { ok: false, code: 'notAllowed', detail: ipcErrorDetail(error) }
  }
  if (request !== opModeRequest || useProjectStore.getState().root !== root) return
  if (result.ok) {
    const previous = usePlayStore.getState().opModeList
    const registrars = result.registrars
    usePlayStore.setState({
      opModeList: {
        root,
        status: 'ready',
        opModes: [...result.opModes].sort(compareOpModes),
        registrars,
        // 등록기가 있으면 이전 등록 OpMode를 보인 채로 다시 읽는다(고른 것을 잃지 않게)
        registered:
          registrars.length > 0 && previous.root === root
            ? previous.registered
            : EMPTY_REGISTERED_LIST,
        truncated: result.truncated,
        hasTeamCode: result.hasTeamCode,
        detail: ''
      }
    })
    if (registrars.length > 0) await refreshRegisteredOpModes(root)
    return
  }
  // 읽지 못하면 이 프로젝트의 이전 목록은 그대로 두고(잠깐의 실패로 고른 OpMode를 잃지 않게) 이유만 보인다
  const previous = usePlayStore.getState().opModeList
  usePlayStore.setState({
    opModeList: {
      ...(previous.root === root ? previous : { ...EMPTY_OPMODE_LIST, root }),
      status: 'failed',
      detail: result.detail
    }
  })
}

// ---- 등록기 OpMode ----

// 루트마다 한 번에 하나만 읽는다(JVM에서 등록기를 실행한다. 메인이 결과를 캐시해 같으면 JVM을 띄우지 않는다). 읽는
// 동안 다시 부르면 끝난 뒤 한 번 더 읽는다(그사이 바뀐 파일을 놓치지 않게).
const registeredReads = new Map<string, { promise: Promise<void>; again: boolean }>()
// Console에 마지막으로 남긴 문제(같은 문제를 창 포커스마다 다시 남기지 않는다). 다른 프로젝트를 열면 지운다.
let loggedRegisteredProblem: { root: string; key: string } | null = null

function setRegistered(root: string, patch: Partial<RegisteredListState>): void {
  usePlayStore.setState((state) =>
    state.opModeList.root === root && state.opModeList.registrars.length > 0
      ? {
          opModeList: {
            ...state.opModeList,
            registered: { ...state.opModeList.registered, ...patch }
          }
        }
      : {}
  )
}

export function refreshRegisteredOpModes(root: string): Promise<void> {
  const running = registeredReads.get(root)
  if (running) {
    running.again = true
    return running.promise
  }
  const entry = { promise: Promise.resolve(), again: false }
  entry.promise = (async () => {
    try {
      do {
        entry.again = false
        await readRegistered(root)
      } while (entry.again && useProjectStore.getState().root === root)
    } finally {
      registeredReads.delete(root)
    }
  })()
  registeredReads.set(root, entry)
  return entry.promise
}

async function readRegistered(root: string): Promise<void> {
  const { session } = useProjectStore.getState()
  // 동의를 기다리는 동안은 '등록기 OpMode 읽기…' 줄을 그대로 둔다(목록을 열거나 창에 포커스가 올 때마다 '읽는 중'으로
  // 깜박이지 않게. 메인은 믿지 않은 프로젝트면 아무것도 하지 않고 바로 답한다)
  const { opModeList } = usePlayStore.getState()
  if (!(opModeList.root === root && opModeList.registered.needsConsent))
    setRegistered(root, { status: 'loading' })
  let result: ListRegisteredResult
  try {
    result = await window.api.listRegisteredOpModes(root)
  } catch (error) {
    result = { ok: false, code: 'failed', detail: ipcErrorDetail(error) }
  }
  const project = useProjectStore.getState()
  if (project.root !== root || project.session !== session) return
  if (!result.ok) {
    if (result.code === 'needsConsent') {
      // 이 프로젝트의 코드 실행을 아직 믿지 않았다: 오류가 아니라 고르기 목록의 '등록기 OpMode 읽기…' 줄(Console에도 남기지
      // 않는다)
      setRegistered(root, {
        status: 'ready',
        opModes: [],
        replaced: [],
        problem: null,
        needsConsent: true
      })
      logRegisteredProblem(root, null, result)
      return
    }
    // 읽지 못하면 이전 등록 OpMode는 그대로 둔다(annotated 목록과 같음)
    const problem: RegisteredProblem = { kind: 'failed', code: result.code, detail: result.detail }
    setRegistered(root, { status: 'failed', problem, needsConsent: false })
    logRegisteredProblem(root, problem, result)
    return
  }
  const errors = result.diagnostics.filter((d) => d.kind === 'error').length
  const problem: RegisteredProblem | null =
    errors > 0
      ? { kind: 'compile', errors }
      : result.errors.length > 0
        ? { kind: 'registrar', registrars: result.errors.map((error) => error.registrar) }
        : null
  setRegistered(root, {
    status: 'ready',
    opModes: [...result.opModes].sort(compareOpModes),
    replaced: result.replaced,
    problem,
    needsConsent: false
  })
  logRegisteredProblem(root, problem, result)
}

// 고르기 목록의 '등록기 OpMode 읽기…': 등록기를 읽으려면 이 프로젝트의 Java 코드를 이 PC에서 실행해야 하므로 앱 안 대화상자로
// 묻고, [실행하고 기억]이면 메인에 이 프로젝트를 믿는다고 기억시킨 뒤(userData, 다음부터는 묻지 않는다) 다시 읽는다. 프로젝트를
// 열 때는 묻지 않는다(목록에서 고를 때만).
export async function confirmRegisteredConsent(): Promise<void> {
  const { root, session, name } = useProjectStore.getState()
  const list = usePlayStore.getState().opModeList
  if (!root || list.root !== root || !showsRegisteredConsent(list)) return
  const answer = await showDialog({
    message: i18n.t('play.codeTrust.message', { project: name ?? root }),
    buttons: [
      { id: 'run', label: i18n.t('play.codeTrust.confirm'), primary: true },
      { id: 'cancel', label: i18n.t('dialog.cancel') }
    ],
    cancelId: 'cancel'
  })
  const sameProject = (): boolean => {
    const project = useProjectStore.getState()
    return project.root === root && project.session === session
  }
  if (answer !== 'run' || !sameProject()) return
  let granted: GrantCodeTrustResult
  try {
    granted = await window.api.grantCodeTrust(root)
  } catch (error) {
    granted = { ok: false, code: 'failed', detail: ipcErrorDetail(error) }
  }
  if (!sameProject()) return
  if (!granted.ok) {
    // 기억하지 못했다(열린 프로젝트가 아님, 폴더가 없음): 줄은 두고(다시 고를 수 있다) 이유를 목록 아래와 Console에 알린다
    const problem: RegisteredProblem = {
      kind: 'failed',
      code: granted.code,
      detail: granted.detail
    }
    setRegistered(root, { status: 'failed', problem })
    logRegisteredProblem(root, problem, granted)
    return
  }
  setRegistered(root, { status: 'loading', needsConsent: false })
  await refreshRegisteredOpModes(root)
}

// 문제를 Console에도 남긴다(컴파일 진단은 더블클릭하면 그 줄을 연다). 같은 결과는 한 번만 남긴다.
function logRegisteredProblem(
  root: string,
  problem: RegisteredProblem | null,
  result: ListRegisteredResult
): void {
  const key = problem === null ? '' : JSON.stringify(result)
  if (loggedRegisteredProblem?.root === root && loggedRegisteredProblem.key === key) return
  loggedRegisteredProblem = { root, key }
  if (problem === null) return
  const added: ConsoleEntry[] = []
  if (problem.kind === 'failed')
    added.push(
      consoleEntry(
        { type: 'registeredFailed', code: problem.code, detail: problem.detail },
        null,
        'error'
      )
    )
  else if (result.ok) {
    if (problem.kind === 'compile')
      added.push(
        consoleEntry(
          { type: 'notice', key: 'registeredCompileFailed', params: { count: problem.errors } },
          null,
          'error'
        )
      )
    for (const diagnostic of result.diagnostics)
      added.push(consoleEntry({ type: 'diagnostic', diagnostic }, null, undefined, root))
    for (const error of result.errors)
      added.push(
        consoleEntry(
          {
            type: 'error',
            kind: 'registrar',
            message: `${error.registrar}: ${error.message}`,
            exception: null,
            stack: [],
            thread: ''
          },
          null,
          undefined,
          root
        )
      )
  }
  usePlayStore.setState((state) => withEntries(state, added))
}

// DS처럼 고른 OpMode는 프로젝트마다 기억한다(key는 opModeKey). 실행 중에는 바꾸지 않는다.
export function selectOpMode(key: string): void {
  const root = useProjectStore.getState().root
  if (!root || isRunActive(usePlayStore.getState().run)) return
  usePlayStore.setState({ selectedClass: key })
  saveLastOpMode(root, key)
}

// ---- INIT을 막는 이유 ----

export type InitBlock = 'noProject' | 'noTeamCode' | 'noOpMode' | 'busy' | 'running'

// INIT을 누를 수 없는 이유(누를 수 있으면 null). 툴바 버튼의 도움말이 쓴다.
export function initBlock(
  project: { root: string | null; busy: boolean },
  play: Pick<PlayData, 'opModeList' | 'selectedClass' | 'run'>
): InitBlock | null {
  if (isRunActive(play.run)) return 'running'
  if (!project.root) return 'noProject'
  const list = play.opModeList
  if (list.root === project.root && list.status === 'ready' && !list.hasTeamCode)
    return 'noTeamCode'
  if (list.root !== project.root || !findOpMode(listedOpModes(list), play.selectedClass))
    return 'noOpMode'
  if (project.busy) return 'busy'
  return null
}

function currentInitBlock(): InitBlock | null {
  return initBlock(useProjectStore.getState(), usePlayStore.getState())
}

// ---- 알림 ----

let lastPlayNotice = 0

function replacePlayNotice(...args: Parameters<typeof showNotice>): void {
  dismissNotice(lastPlayNotice)
  lastPlayNotice = showNotice(...args)
}

const INIT_FAILED_NOTICES: Record<
  Exclude<PlayInitResult, { ok: true }>['code'],
  { level: 'warning' | 'error'; key: NoticeKey }
> = {
  notAllowed: { level: 'error', key: 'playNotAllowed' },
  missing: { level: 'warning', key: 'playMissing' },
  noJdk: { level: 'error', key: 'playNoJdk' },
  noSidecar: { level: 'error', key: 'playNoSidecar' },
  busy: { level: 'warning', key: 'playBusy' },
  failed: { level: 'error', key: 'playFailed' },
  noAndroidSdk: { level: 'error', key: 'playNoAndroidSdk' },
  noAndroidPlatform: { level: 'error', key: 'playNoAndroidPlatform' },
  // 받기 진행 알림을 보인 뒤의 취소만. 그 전(Gradle 읽기·플랫폼 jar, 캐시만 쓴 해석)의 취소는 STOP처럼 끝난다(runInit)
  cancelled: { level: 'warning', key: 'playCancelled' }
}

// ---- 실행 ----

const command = (value: Parameters<typeof window.api.playCommand>[0]): void =>
  window.api.playCommand(value)

function updateRun(
  runId: string,
  patch: (run: NonNullable<PlayData['run']>) => Partial<NonNullable<PlayData['run']>>
): void {
  usePlayStore.setState((state) =>
    state.run && state.run.runId === runId ? { run: { ...state.run, ...patch(state.run) } } : {}
  )
}

function newRunId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `run-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

let initInFlight = false

// INIT: 저장하지 않은 변경이 있으면 묻고 저장한 뒤(사이드카는 디스크의 TeamCode와 생성한 구성 XML을 컴파일·읽는다)
// 로봇 구성을 골라 playInit을 보낸다. 진행은 PlayEvent로 온다.
export async function initPlay(): Promise<void> {
  if (initInFlight) return
  initInFlight = true
  try {
    await runInit()
  } finally {
    initInFlight = false
  }
}

async function runInit(): Promise<void> {
  // 입력 중인 칸을 먼저 확정해 변경으로 반영한다(Ctrl+S와 같음). 입력칸이 아니면 포커스를 그대로 둔다
  // (Console 목록 등에서 Ctrl+P를 눌러도 포커스가 <body>로 떨어져 다음 Delete·F가 씬에 가지 않게).
  commitFocusedInput()
  if (currentInitBlock()) return
  if (useProjectStore.getState().dirty) {
    const answer = await showDialog({
      message: i18n.t('play.saveBeforeRun'),
      buttons: [
        { id: 'save', label: i18n.t('play.saveAndRun'), primary: true },
        { id: 'cancel', label: i18n.t('dialog.cancel') }
      ],
      cancelId: 'cancel'
    })
    if (answer !== 'save') return
    if (!(await saveProject())) return
  }
  // 묻고 저장하는 사이 바뀌었을 수 있다(프로젝트를 닫음, 목록이 바뀜)
  if (currentInitBlock()) return
  const { root, generation } = useProjectStore.getState()
  const play = usePlayStore.getState()
  const opMode = findOpMode(listedOpModes(play.opModeList), play.selectedClass)
  if (!root || !opMode) return

  const config = chooseRobotConfig(
    useSceneStore.getState().objects,
    useEditorStore.getState().selectedId
  )
  const configPath = config?.configPath ?? null
  // 지금 씬으로 만들 구성(저장 없이 연 프로젝트도 디스크 구성과 맞는지 메인이 해시로 확인한다)
  const { objects, settings } = useSceneStore.getState()
  const expected = expectedConfig(objects, settings.codeUnits, configPath)
  const warning = generationWarning(generation, configPath, expected)
  // 시뮬레이터의 세계(구성과 같은 로봇). 저장한 뒤의 씬이라 디스크의 생성 구성과 장치 이름이 같다
  // (생성이 막혔거나 팀이 고친 구성이면 다를 수 있어 알린다).
  // 실행의 시즌·HIVE 상태(문서 시즌과 실행 설정, 세계 설명이 없어도 정한다). 실행 중 문서 시즌이 바뀌어도 그대로다.
  // 경기 요소(6a)도 INIT 때의 개인 설정으로 정하고 실행 동안 고정한다
  const runField = runFieldOf(
    useSceneStore.getState().field,
    play.settings.hiveState,
    play.settings.gameElements,
    play.settings.humanPlayer
  )
  const world = config ? worldFor(config.robotId, play.settings, runField) : null
  // 경기 관측기 설정(6d-1): 로봇이 있는 세계 설명이 있고 그 실행의 시즌에 득점표가 있을 때만 보낸다(아니면 키가 없다)
  const match = matchRequestFor(play.settings, {
    hasWorld: !!world?.spec,
    seasonHasScoring: seasonHasScoring(runField.season)
  })
  // 사람 선수(6d-2): 세계 설명에 그 공이 있을 때만 보낸다(아니면 키가 없다)
  const humanPlayer = world?.spec?.elements?.groups.includes('humanPlayer')
    ? { delaySeconds: play.settings.humanPlayerDelay }
    : null
  const runId = newRunId()
  if (play.consolePrefs.clearOnPlay) play.clearConsole()
  // 이전 실행의 잔상·Dashboard 오버레이·설정은 다음 INIT에 지운다(Unity처럼 로봇은 편집 위치에서 다시 시작한다)
  usePlayStore.setState({
    simPose: null,
    ghostPose: null,
    // 경기 요소 잔상(6a, 6b HIVE 잔상 각 포함)도 지운다. 끝 상태(lastRunElements, HIVE 끝 상태 포함)는 둔다(6d 이어 가기가
    // INIT에서 읽는다)
    simGame: null,
    ghostGame: null,
    dash: null,
    dashOverlay: null,
    dashConfig: null,
    // 경기 시계·점수·사건(6d-1)도 다음 INIT에 새 실행의 빈 조각으로 바꾼다(끝난 실행의 점수는 그때까지 남는다)
    match: initialMatch({
      runId,
      season: runField.season,
      request: match ?? null,
      flavor: opMode.flavor
    }),
    run: newRun({
      runId,
      root,
      opMode,
      robotId: config?.robotId ?? null,
      configPath,
      speed: play.settings.speed,
      paused: play.paused,
      joints: world?.jointObjectIds ?? [],
      // 시뮬레이터가 쓰는 센서 장착(세계 설명 목록 순서, 실행 중 씬 뷰 기즈모가 그린다)
      sensors: (world?.spec ? world.sensors : []).map((sensor) => ({
        objectId: sensor.objectId,
        componentId: sensor.componentId,
        kind: sensor.kind,
        body: sensor.body,
        mount: sensor.mount
      })),
      // 시뮬레이터가 쓰는 웹캠 장착(4d, 세계 설명 cameras 순서, 실행 중 씬 뷰 기즈모가 그린다)
      cameras: world ? runCamerasOf(world) : [],
      // 시뮬레이터가 쓰는 충돌 몸체(5, 세계 설명 그대로: 실행 중 씬 뷰 기즈모, Console collisionOverlap의 몸체 이름)
      colliders: (world?.spec ? world.colliders : []).map((body) => ({
        body: body.body,
        objectId: body.objectId,
        name: body.name,
        colliders: body.colliders.map((entry) => entry.collider)
      })),
      field: runField,
      // 시뮬레이터가 첫 틱에 만들 공(6a, 세계 설명 elements와 같은 공유 elementSpawns, gameState의 공 순서)
      elements: runElementsOf(world?.spec ?? null)
    })
  })
  const { addConsole } = usePlayStore.getState()
  addConsole({ type: 'run', name: opMode.name, config: configPath })
  if (warning) addConsole({ type: 'notice', ...warning }, null, 'warning')
  // 바퀴·관절이 쓰는 장치 이름이 디스크 구성과 다를 수 있다(INIT 결과의 configStale도 같은 줄을 남긴다)
  const movesInWorld =
    !!world?.spec && (world.spec.wheels.length > 0 || world.spec.joints.length > 0)
  if (warning && movesInWorld)
    addConsole({ type: 'notice', key: 'worldGenerationStale', params: {} }, null, 'warning')
  for (const notice of world?.warnings ?? [])
    addConsole(
      { type: 'notice', ...notice },
      null,
      WORLD_INFO_NOTICES.has(notice.key) ? 'info' : 'warning'
    )
  dismissNotice(lastPlayNotice)
  lastPlayNotice = 0

  let result: PlayInitResult
  try {
    result = await window.api.playInit({
      runId,
      root,
      // 등록기 OpMode: className·path는 그것을 등록한 등록기 클래스와 소스다
      opMode: opMode.registered
        ? {
            className: opMode.registered.registrar,
            path: opMode.path,
            flavor: opMode.flavor,
            registeredName: opMode.name
          }
        : { className: opMode.className, path: opMode.path, flavor: opMode.flavor },
      configPath,
      configHash: expected.configHash,
      // 공유 다섯 키만(렌더러 전용 hiveState는 메인·사이드카가 쓰지 않는다)
      settings: runSettings(play.settings),
      // 경기 관측기(6d-1): 점수를 셀 수 없는 실행은 키를 보내지 않는다(예전 요청과 같다)
      ...(match ? { match } : {}),
      ...(humanPlayer ? { humanPlayer } : {}),
      world: world?.spec ?? null
    })
  } catch (error) {
    failRun(runId, 'error', 'playInitFailed', ipcErrorDetail(error))
    return
  }
  const run = usePlayStore.getState().run
  if (!run || run.runId !== runId) return
  if (!result.ok) {
    // 받기 진행(네트워크에 닿을 때부터 온다)이 오기 전에 STOP이 멈춘 INIT은 받던 것이 없다: 받기 취소로 알리지 않고 JVM을
    // 띄운 뒤의 STOP처럼 끝낸다(라이브러리가 없는 프로젝트의 빠른 STOP·두 번 누름·다른 프로젝트 열기)
    if (result.code === 'cancelled' && !run.libraryProgress) {
      endStoppedBeforeLaunch(runId, run.status.tNanos)
      return
    }
    const notice = INIT_FAILED_NOTICES[result.code]
    failRun(runId, notice.level, notice.key, result.detail)
    // 그사이 OpMode 파일을 옮기거나 지웠을 수 있다
    if (result.code === 'missing') void refreshOpModes()
    return
  }
  updateRun(runId, () => ({ accepted: true }))
  // INIT은 이 프로젝트의 코드를 실행한다: 메인이 그 프로젝트를 믿는다고 기억했으므로 동의를 기다리던 등록기 목록을 읽는다
  const listed = usePlayStore.getState().opModeList
  if (listed.root === root && listed.registered.needsConsent) {
    setRegistered(root, { status: 'loading', needsConsent: false })
    void refreshRegisteredOpModes(root)
  }
  // 막힌 씬의 configBlocked가 이미 "없으면 장치 없는 hardwareMap"을 알렸고, 저장해도 생성되지 않으므로 configMissing의
  // "저장하면 생성됩니다"는 맞지 않는다. 디스크 구성이 다르다(configStale)는 다른 구성 경고가 없을 때만 알린다
  // (팀이 고친 구성·생성 실패는 그 경고가 이미 말한다).
  if (result.configMissing && run.configPath && warning?.key !== 'configBlocked')
    usePlayStore
      .getState()
      .addConsole(
        { type: 'notice', key: 'configMissing', params: { file: run.configPath } },
        null,
        'warning'
      )
  if (result.configStale && run.configPath && !warning) {
    const { addConsole: add } = usePlayStore.getState()
    add({ type: 'notice', key: 'configStale', params: { file: run.configPath } }, null, 'warning')
    if (movesInWorld)
      add({ type: 'notice', key: 'worldGenerationStale', params: {} }, null, 'warning')
  }
  if (run.stopRequested) {
    command({ type: 'stop' })
    return
  }
  // Unity처럼 일시 정지를 켜 둔 채 시작하면 init에서 바로 멈춘다
  if (usePlayStore.getState().paused) command({ type: 'pause', paused: true })
  // 응답을 기다리는 동안 바꾼 속도
  const { speed } = usePlayStore.getState().settings
  if (speed !== play.settings.speed) command({ type: 'speed', speed })
  if (isRunActive(usePlayStore.getState().run)) startGamepads()
}

// 세계 설명을 만들다 예상하지 못한 오류가 나도 실행은 시뮬레이터 없이 계속한다(Console에 알림)
// 관절이나 바퀴가 있으면 관절 몸체·섀시 몸체·바퀴 회전 관성에 질량 모델(인스펙터와 같은 마지막 계산, 문서 밖 형상 정보,
// 문서·형상 판으로 캐시)을 쓴다. 시즌·HIVE 상태와 필드 경고(모르는 시즌, 시작 겹침)는 빌더 결과에 덧붙인다(withRunField).
// 거리·컬러 센서(4c)는 형상 조회(scene/localBounds.ts objectLocalBounds)로 하우징 앞면에 두고, 센서 경고(형상 없음, 로봇에
// 붙음, 하우징이 멂, 바닥 아래, 자기 로봇 가림)와 개인 실행 설정의 센서 잡음을 덧붙인다(withSensorWarnings·withSensorNoise).
// 웹캠(4d) 경고(형상 없음, 로봇에 붙음, 렌즈가 멂, 자기 로봇 가림)는 센서 경고 뒤에 웹캠 하이어라키 순서로 더한다
// (withCameraWarnings). 웹캠 꼭짓점 잡음은 센서 잡음과 같은 noise 칸이다.
function worldFor(
  robotId: string,
  settings: PlayData['settings'],
  field: PlayRunField
): WorldSpecResult {
  try {
    const { objects, geometryRevision, field: doc } = useSceneStore.getState()
    const mass = robotNeedsMassModel(objects, robotId)
      ? massModelFor(objects, geometryRevision)
      : null
    // 충돌 형상(5)은 STEP 워커가 형상과 함께 등록한 메시 껍질을 읽는다(메시 꼭짓점을 훑지 않아 INIT은 동기 그대로)
    const built = buildWorldSpec(
      objects,
      robotId,
      settings,
      mass,
      (id) => objectLocalBounds(objects, id),
      (id) => objectHullPoints(objects, id)
    )
    // 표시 단위(개인 설정, units/unitStore.ts가 같은 저장소에 쓴다. 고르기 전에는 그 기본 'in'). 스토어를 import하면 모듈을
    // 읽을 때 localStorage가 있어야 해서 저장소를 읽는다
    let lengthUnit: LengthUnit = 'in'
    try {
      const storage = browserStorage()
      lengthUnit = (storage && loadLengthUnit(storage)) || 'in'
    } catch {
      // 막힌 저장소는 기본 단위
    }
    const formatDistance = (meters: number): string =>
      `${formatLength(meters, lengthUnit)} ${i18n.t(`units.symbols.${lengthUnit}`)}`
    // 센서·웹캠이 t = 0에 볼 경기 요소 공(6c): 인스펙터 값 줄·기즈모와 같은 층을 실행의 개인 설정(field)으로 만든다. withElements는
    // 센서 경고 뒤에 세계 설명에 공을 넣으므로(Console 경고 순서) 층은 따로 만든다. 설정이 꺼졌으면 null(공 없는 필드)
    const balls = ballLayerFor(objects, robotId, field)
    const withSensors = withSensorWarnings(
      built,
      objects,
      formatDistance,
      (sensor, reachM) =>
        sensorSelfHit(
          objects,
          robotId,
          sensor.objectId,
          sensor.inRobot,
          sensor.kind === 'distance' ? 'distanceSensor' : 'colorSensor',
          reachM
        ),
      field.season,
      balls,
      (kind) => i18n.t(`hardware.sensorReading.surfaces.balls.${kind}`)
    )
    const withCameras = withCameraWarnings(
      withSensors,
      objects,
      formatDistance,
      (camera) => cameraSelfHit(objects, robotId, camera.objectId, camera.inRobot, camera.model),
      balls
        ? (camera) =>
            tagsHiddenByBalls(
              resolveSeason(field.season),
              field.hiveTipped,
              sensorEditPose(objects, robotId, camera.inRobot),
              camera.model,
              balls
            )
        : undefined
    )
    // 시즌 경고는 센서·웹캠 경고 뒤(필드 쪽 경고를 모아 둔다). 경기 요소(6a)는 실행의 시즌을 넣은 뒤(시즌에 공이 있을 때만)
    return withSensorNoise(
      withElements(withRunField(withCameras, doc, field, i18n.t), objects, robotId, field, i18n.t),
      settings
    )
  } catch (error) {
    return {
      spec: null,
      warnings: [{ key: 'worldInvalid', params: { detail: ipcErrorDetail(error) } }],
      jointObjectIds: [],
      jointMotorIds: [],
      sensors: [],
      sensorExclusions: new Map(),
      cameras: [],
      cameraExclusions: new Map(),
      colliders: [],
      ignoredPairs: []
    }
  }
}

// 실패 알림의 행동 버튼: 고칠 곳(환경 설정의 JDK·Android SDK 칸)을 연다
function failedNoticeAction(key: NoticeKey): Parameters<typeof showNotice>[3] {
  if (key === 'playNoJdk')
    return { action: { label: 'openJdkPreferences', run: () => openPreferences('jdk') } }
  if (key === 'playNoAndroidSdk' || key === 'playNoAndroidPlatform')
    return {
      action: { label: 'openAndroidSdkPreferences', run: () => openPreferences('androidSdk') }
    }
  return {}
}

function failRun(runId: string, level: 'warning' | 'error', key: NoticeKey, detail: string): void {
  const run = usePlayStore.getState().run
  if (!run || run.runId !== runId) return
  usePlayStore.setState({ run: null, simPose: null, simGame: null, match: EMPTY_MATCH })
  usePlayStore.getState().addConsole({ type: 'initFailed', notice: key, detail }, null, level)
  replacePlayNotice(level, key, { detail }, failedNoticeAction(key))
}

// JVM을 띄우기 전에 STOP으로 멈춘 실행은 메인이 보내는 끝(finished stopped)과 같은 길로 끝낸다: 알림 없이 Console에 정보
// 줄, 그사이 다른 프로젝트를 열었으면 실행을 지운다(handlePlayEvent). OpMode를 돌리지 않았으므로 preselectTeleOp은 없다.
function endStoppedBeforeLaunch(runId: string, tNanos: number): void {
  handlePlayEvent({
    type: 'finished',
    runId,
    tNanos,
    reason: 'stopped',
    detail: '',
    preselectTeleOp: ''
  })
}

export function startPlay(): void {
  const { run } = usePlayStore.getState()
  if (!run || run.phase !== 'init' || !run.accepted || run.startRequested || run.stopRequested)
    return
  updateRun(run.runId, () => ({ startRequested: true }))
  command({ type: 'start' })
  // Unity의 Play Focused: 씬 뷰에 포커스를 줘 키보드 게임패드가 바로 받고, 툴바 버튼에 남은 포커스로 Enter(start)가
  // STOP을 누르지 않게 한다
  focusSceneView()
}

// STOP(INIT 중의 작은 ■도 같다). playInit 응답 전에도 바로 보낸다: 메인이 INIT을 준비하는 중(Gradle 읽기~라이브러리
// 받기)이면 그것을 멈추고 INIT을 cancelled로 끝낸다(라이브러리 진행 알림의 [취소]도 이것이다). 그 전 단계(확인·JDK)면
// 메인이 버리므로 받기가 시작될 때(첫 진행, handlePlayEvent)와 응답을 받은 뒤(runInit) 한 번 더 보낸다. 받기 진행 전에
// 멈춘 INIT은 경고 없이 STOP처럼 끝난다(받기 취소 알림은 진행 알림을 보인 뒤만).
export function stopPlay(): void {
  const { run } = usePlayStore.getState()
  if (!isRunActive(run) || run.stopRequested) return
  updateRun(run.runId, () => ({ stopRequested: true }))
  command({ type: 'stop' })
}

// 툴바의 한 버튼과 Ctrl+P: INIT → START → STOP 순서
export function playButton(): void {
  const { run } = usePlayStore.getState()
  if (!isRunActive(run)) {
    void initPlay()
    return
  }
  if (run.phase === 'init' && !run.startRequested) startPlay()
  else stopPlay()
}

// 일시 정지 토글. 실행 전에도 켤 수 있다(다음 INIT이 init에서 멈춘다).
export function togglePause(): void {
  const { run, paused } = usePlayStore.getState()
  const next = !paused
  usePlayStore.setState({ paused: next })
  if (!isRunActive(run)) return
  updateRun(run.runId, (current) => ({ status: { ...current.status, paused: next } }))
  if (run.accepted) command({ type: 'pause', paused: next })
}

export function canStep(data: Pick<PlayData, 'run' | 'paused'>): boolean {
  const { run } = data
  return (
    isRunActive(run) &&
    run.accepted &&
    data.paused &&
    !run.stopRequested &&
    (run.phase === 'init' || run.phase === 'running')
  )
}

// Unity의 Step: 일시 정지 중에 루프 하나만 진행한다
export function stepPlay(): void {
  if (canStep(usePlayStore.getState())) command({ type: 'step' })
}

// playInit 응답 전이면 받은 뒤 보낸다(runInit)
export function setPlaySpeed(speed: PlaySpeed): void {
  usePlayStore.getState().updateSettings({ speed })
  const { run } = usePlayStore.getState()
  if (!isRunActive(run)) return
  updateRun(run.runId, (current) => ({ status: { ...current.status, speed } }))
  if (run.accepted) command({ type: 'speed', speed })
}

// ---- 게임패드 ----

// 키보드 게임패드(실행 중 씬 뷰에 포커스가 있을 때만, keyboardGamepad.ts). 포커스를 잃는 등으로 모두 떼면 다음 읽기를
// 기다리지 않고 바로 보낸다(창을 내리면 interval이 1초에 한 번으로 늦어져 그동안 눌린 값으로 달린다).
const keyboardPad = createKeyboardPad(keyboardPadActive, () => poller.pollNow())

// 단축키 리스너(EditorLayout)의 keyboardGamepad: 키보드가 지금 게임패드이거나, 게임패드로 누른 키의 반복 입력이다
// (그 키를 뗄 때까지. Backspace(back)를 누른 채 실행이 끝나도 반복 입력이 편집기의 Delete가 되지 않게)
export function isKeyboardPadInput(event: PadKeyEvent): boolean {
  return keyboardPadActive() || keyboardPad.isPadRepeat(event)
}

const poller = createGamepadPoller({
  getGamepads: browserGamepads,
  send: (pair: GamepadPair) => window.api.playGamepads(pair),
  onSlots: (gamepads) => usePlayStore.setState({ gamepads }),
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
  keyboard: {
    state: () => keyboardPad.state(),
    releaseAll: () => keyboardPad.releaseAll(),
    setSlot: (slot) => useKeyboardPadStore.setState({ slot })
  }
})

function startGamepads(): void {
  poller.start()
}

function stopGamepads(): void {
  poller.stop()
}

// 실행 중에는 폴러가 자리(키보드 포함)를 보인다
function updateGamepadSlots(): void {
  if (poller.running()) return
  const slots = padInfo(browserGamepads())
  if (!samePadSlots(slots, usePlayStore.getState().gamepads))
    usePlayStore.setState({ gamepads: slots })
}

// ---- 이벤트 ----

export function handlePlayEvent(event: PlayEvent): void {
  const before = usePlayStore.getState().run
  if (!before || before.runId !== event.runId) return
  usePlayStore.getState().applyEvent(event)
  const after = usePlayStore.getState().run
  if (!isRunActive(after)) stopGamepads()
  // 메인이 준비를 시작하기 전에 누른 STOP은 버려졌을 수 있다(stopPlay): 받기가 시작되면 다시 보내 받기를 멈춘다
  if (
    event.type === 'libraryProgress' &&
    before.stopRequested &&
    !before.libraryProgress &&
    after?.libraryProgress
  )
    command({ type: 'stop' })
  // Autonomous가 끝나면 DS처럼 preselectTeleOp으로 정한 TeleOp을 고른다. 그사이 다른 프로젝트를 열었으면
  // (STOP을 보내고 끝을 기다리는 중) 그 프로젝트의 같은 이름 OpMode를 고르지 않는다.
  if (
    event.type === 'finished' &&
    before.opMode.flavor === 'Autonomous' &&
    before.root === useProjectStore.getState().root &&
    usePlayStore.getState().opModeList.root === before.root
  ) {
    const teleOp = preselectedTeleOp(
      listedOpModes(usePlayStore.getState().opModeList),
      event.preselectTeleOp
    )
    if (teleOp) selectOpMode(opModeKey(teleOp))
  }
  // 다른 프로젝트를 연 뒤 끝난 실행은 지운다(그 프로젝트의 텔레메트리·장치·시간이 남지 않게, Console은 그대로)
  if (!isRunActive(after) && before.root !== useProjectStore.getState().root)
    usePlayStore.setState({
      run: null,
      simPose: null,
      ghostPose: null,
      simGame: null,
      ghostGame: null,
      dash: null,
      dashOverlay: null,
      dashConfig: null,
      match: EMPTY_MATCH
    })
}

// 프로젝트를 바꾸면(다른 프로젝트를 열거나 같은 것을 다시 염) 지금 실행을 멈추고 그 프로젝트의 목록·선택을 읽는다
function onProjectChanged(root: string | null, rootChanged: boolean): void {
  const { run } = usePlayStore.getState()
  // 끝난 실행은 바로 지운다(아직 도는 실행은 끝날 때 handlePlayEvent가 지운다)
  if (run && run.phase === 'finished' && run.root !== root) usePlayStore.setState({ run: null })
  // 잔상·Dashboard 오버레이·설정은 프로젝트를 열 때 지운다(다른 씬이거나 다시 읽은 씬이다. 설정의 [파일에 반영]은 그
  // 실행의 TeamCode를 가리킨다)
  usePlayStore.setState({
    ghostPose: null,
    ghostGame: null,
    lastRunElements: null,
    dashOverlay: null,
    dashConfig: null,
    // 경기 점수·사건도 다른 씬의 것이므로 지운다(6d-1)
    match: EMPTY_MATCH
  })
  if (rootChanged) loggedRegisteredProblem = null
  if (isRunActive(run)) {
    // 아직 도는 실행은 새로 연 씬과 떼어 놓는다: 그 로봇을 시뮬레이터 자세로 그리거나 잠그지 않고, 끝나도 잔상을 남기지
    // 않는다(같은 프로젝트를 다시 열면 오브젝트 id가 같다). Dashboard 오버레이·설정도 더 받지 않는다.
    usePlayStore.setState((state) =>
      state.run?.runId === run.runId
        ? { run: { ...state.run, robotId: null, detached: true }, simPose: null, simGame: null }
        : {}
    )
    stopPlay()
  }
  if (rootChanged)
    usePlayStore.setState({
      selectedClass: root ? loadLastOpMode(root) : null,
      opModeList: EMPTY_OPMODE_LIST
    })
  void refreshOpModes()
}

const FOCUS_REFRESH_DELAY = 300
let focusTimer: ReturnType<typeof setTimeout> | null = null

function scheduleFocusRefresh(): void {
  if (focusTimer !== null) clearTimeout(focusTimer)
  focusTimer = setTimeout(() => {
    focusTimer = null
    const { root, busy } = useProjectStore.getState()
    if (!root || busy) return
    void refreshOpModes()
    // 설정값 탭의 [파일에 반영]이 보는 연결하지 않은 파일(연결한 파일은 javaIndex가 다시 읽는다)
    refreshConfigSources()
  }, FOCUS_REFRESH_DELAY)
}

let initialized = false

// 앱 시작 때 한 번(EditorLayout): PlayEvent 구독, 프로젝트 변경, 창 포커스, 창 닫기·새로 고침 때 STOP, 게임패드 연결,
// 설정값 탭이 읽은 파일의 연결 캐시 따라가기
export function initPlaySession(): void {
  if (initialized) return
  initialized = true
  window.api.onPlayEvent(handlePlayEvent)
  useProjectStore.subscribe((state, previous) => {
    if (state.root !== previous.root || state.session !== previous.session)
      onProjectChanged(state.root, state.root !== previous.root)
  })
  window.addEventListener('focus', scheduleFocusRefresh)
  // 창을 닫거나 새로 고치면 JVM을 멈추게 한다(메인도 창이 닫히면 사이드카를 정리한다)
  window.addEventListener('beforeunload', () => {
    if (isRunActive(usePlayStore.getState().run)) command({ type: 'stop' })
  })
  window.addEventListener('gamepadconnected', updateGamepadSlots)
  window.addEventListener('gamepaddisconnected', updateGamepadSlots)
  installKeyboardGamepad(keyboardPad, window)
  installLibraryNotice(stopPlay)
  initConfigSources()
  const { root } = useProjectStore.getState()
  if (root) onProjectChanged(root, true)
}

// ---- Dashboard 설정(Config 탭) ----

// Config 탭 값을 고칠 수 있는지: 그 실행이 받아들여졌고 INIT·실행 중이다(정지 중·끝난 뒤는 읽기 전용)
export function canEditDashConfig(data: Pick<PlayData, 'run' | 'dashConfig'>): boolean {
  const { run, dashConfig } = data
  return (
    isRunActive(run) &&
    run.accepted &&
    !run.stopRequested &&
    !run.detached &&
    (run.phase === 'init' || run.phase === 'running') &&
    dashConfig?.runId === run.runId
  )
}

// 실행 중 Config 탭에서 확정한 값 하나를 보낸다(다음 틱 경계에서 사이드카가 적용하고 트리를 다시 보낸다). 일시 정지
// 중이면 다음 틱 답에 실려 간다. 새 트리를 받을 때까지 칸은 보낸 값을 보인다. 메인이 받지 않을 명령(너무 긴 글자 등,
// configCommandFits)은 보내지 않는다(입력칸이 먼저 막는다).
export function sendDashConfig(path: readonly string[], value: string): void {
  const state = usePlayStore.getState()
  if (!canEditDashConfig(state) || !state.dashConfig || !configCommandFits(path, value)) return
  usePlayStore.setState({ dashConfig: withPendingConfig(state.dashConfig, path, value) })
  command({ type: 'config', path: [...path], value })
}

// 테스트용: 모듈 상태를 처음으로 되돌린다
export function resetPlayActionsState(): void {
  initInFlight = false
  opModeRequest = 0
  lastPlayNotice = 0
  registeredReads.clear()
  loggedRegisteredProblem = null
  poller.stop()
  keyboardPad.releaseAll()
}
