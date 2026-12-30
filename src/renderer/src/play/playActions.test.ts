import i18n from 'i18next'
import { BoxGeometry, Vector3 } from 'three'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { simulationWorld } from '../../../main/sidecar/world'
import { withBalls } from '../../../shared/sim/ballRays'
import type { RayCaster } from '../../../shared/sim/fieldRaycast'
import { FieldVision, type TagObservation } from '../../../shared/sim/vision'
import { MAX_DASH_TEXT, type DashConfigNode } from '../../../shared/dashboard'
import { generatedHash } from '../../../shared/generatedFiles'
import { motorType, rotationSign } from '../../../shared/sim/motorTypes'
import { parseWorldSpec, WORLD_SPEC_VERSION, type WorldSpec } from '../../../shared/sim/worldSpec'
import { meshHullOf } from '../cad/stepImport'
import type {
  GrantCodeTrustResult,
  ListOpModesResult,
  ListRegisteredResult,
  OpModeInfo,
  PlayCommand,
  PlayEvent,
  PlayInitRequest,
  PlayInitResult
} from '../../../shared/play'
import { useDialogStore, usePreferencesStore } from '../editor/dialogStore'
import { useEditorStore } from '../editor/editorStore'
import { cancelNotice, runNoticeAction, useNoticeStore } from '../editor/noticeStore'
import { propertyDefaults } from '../hardware/catalog'
import { generateTeamCodeFiles } from '../hardware/generate'
import { sensorSelfHit } from '../editor/hardware/sensorSelfHit'
import { ballLayerFor, robotPreloads } from './worldElements'
import { BALL_TEST_WEBCAM, ballSlotAt, cameraBaseScene, onSightLine } from './ballSceneKit'
import { cameraExclusions } from './worldCameras'
import { sensorExclusions } from './worldSensors'
import { cameraReadingModel } from '../editor/hardware/cameraReading'
import { sensorReadingModel, type SensorReadingModel } from '../editor/hardware/sensorReading'
import { objectLocalBounds } from '../scene/localBounds'
import { resolveElementType } from '../../../shared/sim/elements/elementData'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import { tagFieldPose } from '../../../shared/sim/seasons/tagPoses'
import { WORLD_INFO_NOTICES } from './worldSpec'
import { saveProject } from '../project/projectActions'
import { disposeGeometry, registerGeometry } from '../scene/geometryRegistry'
import { useProjectStore } from '../project/projectStore'
import {
  worldMatrix,
  type HardwareComponent,
  type SceneObject,
  type SceneObjects
} from '../scene/model'
import { useSceneStore } from '../scene/sceneStore'
import { defaultJoint } from '../scene/joint'
import { defaultWheel } from '../scene/wheel'
import {
  confirmRegisteredConsent,
  handlePlayEvent,
  initBlock,
  initPlay,
  initPlaySession,
  isKeyboardPadInput,
  playButton,
  refreshOpModes,
  refreshRegisteredOpModes,
  resetPlayActionsState,
  selectOpMode,
  sendDashConfig,
  startPlay,
  setPlaySpeed,
  stepPlay,
  stopPlay,
  togglePause
} from './playActions'
import { snapRobotToPreset } from '../editor/field/startPresetModel'
import { shortcutCommand } from '../editor/shortcuts'
import { emptyGamepadState } from './gamepad'
import { SCENE_VIEW_ATTRIBUTE, useKeyboardPadStore } from './keyboardGamepad'
import { opModeKey } from './opModeList'
import { seasonHasScoring } from './matchOptions'
import { EMPTY_MATCH, initialMatch } from './matchState'
import { clockAt, scoreOf, tipEvent } from './matchTestkit'
import { runSettings } from './playSettings'
import {
  displayRootOverride,
  EMPTY_OPMODE_LIST,
  initialPlayData,
  listedOpModes,
  showsRegisteredConsent,
  simJointValue,
  usePlayStore
} from './playStore'
import { DEFAULT_CODE_UNITS as SDK_UNITS } from '../scene/projectSettings'

// 실행 흐름(playActions)을 window.api 모의로 시험한다. 저장(projectActions)은 모의로 바꾼다.
vi.mock('../project/projectActions', () => ({ saveProject: vi.fn(async () => true) }))
// 6c: 센서·웹캠이 보는 공 층 연결 시험은 withBalls를 가로챈다(공의 기하는 shared 쪽 시험이 맡는다). 가로채지 않을 때는 실제 함수다.
vi.mock('../../../shared/sim/ballRays', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../shared/sim/ballRays')>()
  return { ...actual, withBalls: vi.fn(actual.withBalls) }
})
// 6d-1: "그 시즌에 득점표가 있는가"를 시험이 바꾼다(득점표 시즌 데이터는 공유 sim이 정한다). 기본은 실제 함수다.
vi.mock('./matchOptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./matchOptions')>()
  return { ...actual, seasonHasScoring: vi.fn(actual.seasonHasScoring) }
})
// 자기 로봇 가림(갈래 C가 BVH로 구현)은 시험 이중으로 바꾼다(기본: 가림 없음, spec-4c B11)
vi.mock('../editor/hardware/sensorSelfHit', () => ({ sensorSelfHit: vi.fn(() => null) }))
vi.mock('../editor/hardware/cameraSelfHit', () => ({ cameraSelfHit: vi.fn(() => null) }))

const P = 'src/main/java/org/firstinspires/ftc/teamcode/'

function opMode(name: string, flavor: OpModeInfo['flavor'], preselectTeleOp = ''): OpModeInfo {
  return {
    className: `org.firstinspires.ftc.teamcode.${name}`,
    path: `${P}${name}.java`,
    line: 5,
    flavor,
    name,
    group: '',
    preselectTeleOp
  }
}

const DRIVE = opMode('Drive', 'TeleOp')
const AUTO = opMode('RedAuto', 'Autonomous', 'Drive')
const LIST: ListOpModesResult = {
  ok: true,
  opModes: [AUTO, DRIVE],
  registrars: [],
  truncated: false,
  hasTeamCode: true
}

const T0 = { position: [0, 0, 0], rotation: [0, 0, 0] } as SceneObject['transform']
const SCENE: SceneObjects = {
  bot: {
    id: 'bot',
    name: 'Bot',
    kind: 'robot',
    parentId: null,
    transform: T0,
    hardware: {
      className: 'RobotHardware',
      configName: 'Bot',
      expansionHub: { enabled: false, address: 2 }
    }
  },
  arm: {
    id: 'arm',
    name: 'Arm',
    kind: 'part',
    parentId: 'bot',
    transform: T0,
    components: [
      {
        id: 'm',
        type: 'motor',
        name: 'arm',
        hub: 'controlHub',
        port: 0,
        props: propertyDefaults('motor')
      }
    ]
  }
}

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void }
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

const commands: PlayCommand[] = []
const gamepads: unknown[] = []
const listeners = new Map<string, (() => void)[]>()
let playEventListener: ((event: PlayEvent) => void) | null = null
let initResult: () => Promise<PlayInitResult> = async () => ({ ok: true })
let listResult: () => Promise<ListOpModesResult> = async () => LIST
let registeredResult: () => Promise<ListRegisteredResult> = async () => ({
  ok: true,
  opModes: [],
  replaced: [],
  diagnostics: [],
  errors: []
})
let grantResult: () => Promise<GrantCodeTrustResult> = async () => ({ ok: true })

const api = {
  listOpModes: vi.fn<(root: string) => Promise<ListOpModesResult>>(() => listResult()),
  listRegisteredOpModes: vi.fn<(root: string) => Promise<ListRegisteredResult>>(() =>
    registeredResult()
  ),
  grantCodeTrust: vi.fn<(root: string) => Promise<GrantCodeTrustResult>>(() => grantResult()),
  playInit: vi.fn<(request: PlayInitRequest) => Promise<PlayInitResult>>(() => initResult()),
  playCommand: (command: PlayCommand) => void commands.push(command),
  playGamepads: (pair: unknown) => void gamepads.push(pair),
  onPlayEvent: (callback: (event: PlayEvent) => void) => {
    playEventListener = callback
    return () => {}
  }
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

const lastRequest = (): PlayInitRequest => api.playInit.mock.calls.at(-1)![0]
const runId = (): string => usePlayStore.getState().run!.runId
// 지금 실행의 이벤트(runId를 채운다)
type WithoutRunId<E> = E extends PlayEvent ? Omit<E, 'runId'> : never
const event = (patch: WithoutRunId<PlayEvent>): PlayEvent =>
  ({ runId: runId(), ...patch }) as PlayEvent

beforeAll(() => {
  vi.stubGlobal('window', {
    api,
    addEventListener: (type: string, listener: () => void) =>
      listeners.set(type, [...(listeners.get(type) ?? []), listener])
  })
  useProjectStore.setState({ root: null })
  initPlaySession()
})

beforeEach(async () => {
  commands.length = 0
  gamepads.length = 0
  initResult = async () => ({ ok: true })
  listResult = async () => LIST
  registeredResult = async () => ({
    ok: true,
    opModes: [],
    replaced: [],
    diagnostics: [],
    errors: []
  })
  api.playInit.mockClear()
  api.listOpModes.mockClear()
  api.listRegisteredOpModes.mockClear()
  api.grantCodeTrust.mockClear()
  grantResult = async () => ({ ok: true })
  vi.mocked(saveProject).mockClear()
  vi.mocked(saveProject).mockImplementation(async () => true)
  resetPlayActionsState()
  usePlayStore.setState({ ...initialPlayData() })
  useNoticeStore.setState({ notices: [] })
  useDialogStore.setState({ request: null })
  usePreferencesStore.setState({ open: false, target: null })
  // 세계 설명 고정값은 'none'이다(spec-4ab §1.2: 스토어 기본 시즌 BIOBUZZ의 구조물·벽에 시험 로봇이 걸리지 않게, 'none'은 3c와
  // 바이트까지 같다). 시즌을 보는 시험은 따로 바꾼다.
  useSceneStore.setState({ objects: SCENE, field: { season: 'none' } })
  useEditorStore.getState().select(null)
  useProjectStore.setState({ root: '/p', busy: false, dirty: false, generation: null })
  await settle()
  await refreshOpModes()
  selectOpMode(DRIVE.className)
})

afterEach(() => {
  resetPlayActionsState()
})

describe('INIT → START → STOP', () => {
  it('한 버튼으로 INIT, init에서 START, running에서 STOP을 보낸다', async () => {
    playButton()
    await settle()
    expect(api.playInit).toHaveBeenCalledTimes(1)
    const request = lastRequest()
    expect(request).toMatchObject({
      root: '/p',
      opMode: { className: DRIVE.className, path: DRIVE.path, flavor: 'TeleOp' },
      configPath: 'src/main/res/xml/sandbot_robot_hardware.xml',
      // 공유 다섯 키만(렌더러 전용 hiveState는 보내지 않는다)
      settings: runSettings(usePlayStore.getState().settings)
    })
    expect(request.settings).not.toHaveProperty('hiveState')
    expect(request.runId).toBe(runId())
    expect(usePlayStore.getState().run!.accepted).toBe(true)
    // 실행을 받으면 게임패드를 읽기 시작해 지금 상태를 한 번 보낸다(패드가 없으면 키보드가 gamepad1, 모두 뗀 상태)
    expect(gamepads).toEqual([[emptyGamepadState(), null]])

    handlePlayEvent(event({ type: 'phase', phase: 'init' }))
    playButton()
    expect(commands).toEqual([{ type: 'start' }])
    // running이 오기 전에 다시 누르면 STOP
    handlePlayEvent(event({ type: 'phase', phase: 'running' }))
    playButton()
    expect(commands).toEqual([{ type: 'start' }, { type: 'stop' }])
    // STOP을 보낸 뒤에는 다시 보내지 않는다
    playButton()
    expect(commands).toHaveLength(2)
    handlePlayEvent(
      event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    expect(usePlayStore.getState().run!.phase).toBe('finished')
    // 끝난 뒤 누르면 다시 INIT
    playButton()
    await settle()
    expect(api.playInit).toHaveBeenCalledTimes(2)
  })

  it('INIT 중의 작은 ■(START하지 않고 STOP)', async () => {
    await initPlay()
    handlePlayEvent(event({ type: 'phase', phase: 'init' }))
    stopPlay()
    expect(commands).toEqual([{ type: 'stop' }])
  })

  it('playInit 응답 전의 STOP은 바로 보내고(메인이 준비 중이면 INIT을 취소한다) 받은 뒤 한 번 더 보낸다', async () => {
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    stopPlay()
    expect(commands).toEqual([{ type: 'stop' }])
    // 메인이 아직 준비를 시작하지 않아 버렸을 수 있다
    pending.resolve({ ok: true })
    await settle()
    expect(commands).toEqual([{ type: 'stop' }, { type: 'stop' }])
  })

  it('첫 라이브러리 진행 전에 누른 STOP도 받기를 취소한다(진행이 오면 한 번 더 보낸다)', async () => {
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    // 메인이 아직 Gradle·플랫폼 jar·JDK를 보는 중(진행 알림 전)에 STOP
    playButton()
    expect(commands).toEqual([{ type: 'stop' }])
    // 메인이 그 STOP을 받기 전 단계였으면 버렸다: 받기가 시작되면 다시 보낸다(한 번만)
    handlePlayEvent(
      event({ type: 'libraryProgress', phase: 'downloading', done: 0, total: 5, bytes: 0 })
    )
    expect(commands).toEqual([{ type: 'stop' }, { type: 'stop' }])
    handlePlayEvent(
      event({ type: 'libraryProgress', phase: 'downloading', done: 1, total: 5, bytes: 10 })
    )
    expect(commands).toHaveLength(2)
    pending.resolve({ ok: false, code: 'cancelled', detail: '' })
    await settle()
    expect(usePlayStore.getState().run).toBeNull()
    expect(useNoticeStore.getState().notices.map((n) => n.key)).toEqual(['playCancelled'])
  })

  it('받기 진행 전에 STOP이 멈춘 INIT은 받기 취소 경고 없이 보통 STOP처럼 끝난다', async () => {
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    // 라이브러리가 없는 프로젝트에서 실행 버튼을 두 번 누름(두 번째가 STOP). 메인은 Gradle 읽기·플랫폼 jar 뒤에 멈춘다.
    playButton()
    expect(commands).toEqual([{ type: 'stop' }])
    pending.resolve({ ok: false, code: 'cancelled', detail: '' })
    await settle()
    // 받던 것이 없으므로 알림·실패 줄이 없고, JVM을 띄운 뒤의 STOP과 같은 끝(정보 줄)이다
    expect(useNoticeStore.getState().notices).toEqual([])
    const entries = usePlayStore.getState().entries
    expect(entries.some((entry) => entry.type === 'initFailed')).toBe(false)
    expect(entries.at(-1)).toMatchObject({ type: 'finished', reason: 'stopped', level: 'info' })
    expect(usePlayStore.getState().run).toMatchObject({
      phase: 'finished',
      finished: { reason: 'stopped' }
    })
    expect(commands).toEqual([{ type: 'stop' }])
    // 버튼은 다시 INIT이다
    initResult = async () => ({ ok: true })
    playButton()
    await settle()
    expect(api.playInit).toHaveBeenCalledTimes(2)
    expect(usePlayStore.getState().run!.accepted).toBe(true)
  })

  it('받기 진행 전에 멈춘 Autonomous는 OpMode를 돌리지 않았으므로 preselectTeleOp을 고르지 않는다', async () => {
    selectOpMode(AUTO.className)
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    stopPlay()
    pending.resolve({ ok: false, code: 'cancelled', detail: '' })
    await settle()
    expect(usePlayStore.getState().selectedClass).toBe(AUTO.className)
    expect(useNoticeStore.getState().notices).toEqual([])
  })

  it('라이브러리를 받는 중(playInit 응답 전)의 STOP·[취소]는 바로 보내 INIT을 취소한다', async () => {
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    handlePlayEvent(
      event({ type: 'libraryProgress', phase: 'downloading', done: 1, total: 3, bytes: 10 })
    )
    const progress = useNoticeStore.getState().notices.find((n) => n.level === 'progress')
    expect(progress).toMatchObject({ key: 'libraryDownloading', cancellable: true })
    cancelNotice(progress!.id)
    expect(commands).toEqual([{ type: 'stop' }])
    // 두 번 보내지 않는다
    stopPlay()
    expect(commands).toHaveLength(1)
    pending.resolve({ ok: false, code: 'cancelled', detail: '' })
    await settle()
    expect(usePlayStore.getState().run).toBeNull()
    const notices = useNoticeStore.getState().notices
    expect(notices.map((n) => n.key)).toEqual(['playCancelled'])
    expect(commands).toHaveLength(1)
  })

  it('다른 실행의 이벤트는 버린다', async () => {
    await initPlay()
    const before = usePlayStore.getState().run
    handlePlayEvent({ type: 'phase', runId: 'other', phase: 'running' })
    handlePlayEvent({
      type: 'log',
      runId: 'other',
      entries: [{ tNanos: 0, stream: 'out', text: 'x' }]
    })
    expect(usePlayStore.getState().run).toBe(before)
    expect(usePlayStore.getState().entries.some((entry) => entry.type === 'log')).toBe(false)
  })

  it('실행할 때 지우기를 켜 두면 Console을 지우고 실행 줄을 남긴다', async () => {
    usePlayStore.getState().addConsole({ type: 'log', stream: 'out', text: 'old' })
    // 실행 안내(바퀴 없음 경고 등)는 빼고 본다
    const types = (): string[] =>
      usePlayStore
        .getState()
        .entries.filter((entry) => entry.type !== 'notice')
        .map((entry) => entry.type)
    await initPlay()
    expect(types()).toEqual(['run'])
    usePlayStore.getState().setClearOnPlay(false)
    usePlayStore.setState({ run: null })
    await initPlay()
    expect(types()).toEqual(['run', 'run'])
  })

  it('마지막 저장의 생성이 막혔으면 Console에 경고 한 줄', async () => {
    useProjectStore.setState({ generation: { status: 'blocked', errors: 3 } })
    await initPlay()
    const entries = usePlayStore.getState().entries
    expect(entries[1]).toMatchObject({
      type: 'notice',
      key: 'generationBlocked',
      level: 'warning'
    })
  })

  it('메인이 구성 XML이 없다고 하면 Console에 경고 한 줄', async () => {
    initResult = async () => ({ ok: true, configMissing: true })
    await initPlay()
    await settle()
    const configPath = lastRequest().configPath
    expect(configPath).not.toBeNull()
    expect(usePlayStore.getState().entries.at(-1)).toMatchObject({
      type: 'notice',
      key: 'configMissing',
      params: { file: configPath },
      level: 'warning'
    })
  })
})

// 장치 이름이 빈 모터는 검증 오류(emptyName)라 저장해도 아무 파일도 만들지 않는다
const BLOCKED_SCENE: SceneObjects = {
  ...SCENE,
  arm: {
    ...SCENE.arm,
    components: [{ ...SCENE.arm.components![0], name: '' }]
  }
}
// 구성 경고만 본다(바퀴 없음 같은 세계 경고는 뺀다)
const configNoticeKeys = (): string[] =>
  usePlayStore
    .getState()
    .entries.flatMap((entry) =>
      entry.type === 'notice' && entry.key.startsWith('config') ? [entry.key] : []
    )

describe('INIT의 구성 확인(저장하지 않고 연 프로젝트)', () => {
  it('지금 씬으로 만들 구성의 표식 해시를 보낸다', async () => {
    await initPlay()
    const { configPath, configHash } = lastRequest()
    const file = generateTeamCodeFiles(SCENE, SDK_UNITS).files.find((f) => f.path === configPath)!
    expect(configHash).toBe(generatedHash(file.content))
    expect(configHash).toMatch(/^[0-9a-f]{14}$/)
  })

  it('지금 씬에 검증 오류가 있으면 configBlocked를 남기고(해시 없음) 실행한다', async () => {
    useSceneStore.setState({ objects: BLOCKED_SCENE })
    await initPlay()
    await settle()
    const request = lastRequest()
    expect(request.configPath).not.toBeNull()
    expect(request.configHash).toBeNull()
    const entry = usePlayStore.getState().entries.find((e) => e.type === 'notice')
    expect(entry).toMatchObject({
      type: 'notice',
      key: 'configBlocked',
      params: { count: 1, file: request.configPath },
      level: 'warning'
    })
    expect(usePlayStore.getState().run?.accepted).toBe(true)
  })

  it('막힌 씬에 구성 파일도 없으면 configMissing("저장하면 생성됩니다")은 남기지 않는다', async () => {
    useSceneStore.setState({ objects: BLOCKED_SCENE })
    initResult = async () => ({ ok: true, configMissing: true })
    await initPlay()
    await settle()
    expect(configNoticeKeys()).toEqual(['configBlocked'])
  })

  it('메인이 디스크 구성이 다르다고 하면 configStale', async () => {
    initResult = async () => ({ ok: true, configStale: true })
    await initPlay()
    await settle()
    expect(usePlayStore.getState().entries.at(-1)).toMatchObject({
      type: 'notice',
      key: 'configStale',
      params: { file: lastRequest().configPath },
      level: 'warning'
    })
  })

  it('팀이 고친 구성처럼 이미 구성 경고가 있으면 configStale을 겹쳐 남기지 않는다', async () => {
    const configPath = 'src/main/res/xml/sandbot_robot_hardware.xml'
    useProjectStore.setState({
      generation: {
        status: 'synced',
        written: [],
        unchanged: [],
        deleted: [],
        skipped: [],
        modified: [configPath],
        caseRenamed: []
      }
    })
    initResult = async () => ({ ok: true, configStale: true })
    await initPlay()
    await settle()
    expect(lastRequest().configPath).toBe(configPath)
    expect(configNoticeKeys()).toEqual(['configNotGenerated'])
  })
})

describe('INIT의 세계 설명(운동학 시뮬레이터)', () => {
  // SCENE의 로봇에 구동 바퀴 넷(모두 arm 모터, 체인 구동처럼). 바퀴 하나만이면 하중을 나눌 수 없다고 경고한다(3c).
  const corner = (id: string, x: number, y: number): SceneObject => ({
    id,
    name: id,
    kind: 'part',
    parentId: 'bot',
    transform: { position: [x, y, 0.05], rotation: [0, 0, 0] },
    visual: { type: 'mesh', geometryId: `g:${id}`, color: [1, 1, 1] },
    wheel: { ...defaultWheel('traction'), motor: 'm' }
  })
  const withWheel = (): SceneObjects => ({
    ...SCENE,
    wheel: corner('wheel', 0.1, 0.2),
    wheelFR: corner('wheelFR', 0.1, -0.2),
    wheelBL: corner('wheelBL', -0.1, 0.2),
    wheelBR: corner('wheelBR', -0.1, -0.2)
  })
  const notices = (): unknown[] =>
    usePlayStore
      .getState()
      .entries.filter((entry) => entry.type === 'notice')
      .map((entry) => (entry.type === 'notice' ? entry.key : null))
  // 바퀴 메시 형상과 메시 껍질(STEP 워커가 내는 것, spec-5 §5.3)을 등록해 둔다(읽는 중인 메시가 없는 씬: 충돌 형상 경고가 없다)
  const WHEEL_MESHES = ['wheel', 'wheelFR', 'wheelBL', 'wheelBR']
  beforeEach(() => {
    for (const id of WHEEL_MESHES) {
      const geometry = new BoxGeometry(0.096, 0.096, 0.096)
      registerGeometry(`g:${id}`, geometry, {
        hull: meshHullOf(geometry.getAttribute('position').array)
      })
    }
  })
  afterEach(() => {
    for (const id of WHEEL_MESHES) disposeGeometry(`g:${id}`)
  })

  it('구성과 같은 로봇의 세계 설명을 보낸다', async () => {
    useSceneStore.setState({ objects: withWheel() })
    await initPlay()
    const { world } = lastRequest()
    expect(world).toMatchObject({
      version: WORLD_SPEC_VERSION,
      // 빌더 기본 'none'(문서 시즌은 갈래 B의 worldFor가 채운다)
      field: { season: 'none', hiveTipped: [false, false] },
      robot: { start: { x: 0, y: 0, yaw: 0 }, height: 0.4572 },
      batteryVoltage: usePlayStore.getState().settings.batteryVoltage,
      hubs: ['Control Hub'],
      motors: [{ device: 'arm', modelTag: 'goBILDA5202SeriesMotor', gearbox: 99.5 }]
    })
    expect(world!.wheels).toHaveLength(4)
    expect(world!.wheels[0]).toMatchObject({
      kind: 'traction',
      motor: 'arm',
      radius: 0.048,
      rollers: null
    })
    expect(world!.wheels[0].position.x).toBeCloseTo(0.1, 12)
    expect(notices()).toEqual([])
  })

  it('B8 INIT은 메시 껍질로 섀시 충돌 형상(자동 볼록 껍질)을 넣고 실행이 그 몸체를 기억한다', async () => {
    useSceneStore.setState({ objects: withWheel() })
    await initPlay()
    const { world } = lastRequest()
    expect(world!.robot.colliders).toHaveLength(1)
    expect(world!.robot.colliders![0].kind).toBe('convex')
    expect(world).not.toHaveProperty('collisionIgnore')
    expect(usePlayStore.getState().run!.colliders).toEqual([
      { body: -1, objectId: 'bot', name: 'Bot', colliders: world!.robot.colliders }
    ])
  })

  it('B8 바퀴 메시가 읽히지 않았으면 섀시는 외곽 대체 상자이고 Console이 알린다', async () => {
    for (const id of WHEEL_MESHES) disposeGeometry(`g:${id}`)
    useSceneStore.setState({ objects: withWheel() })
    await initPlay()
    expect(lastRequest().world!.robot.colliders![0].kind).toBe('box')
    expect(notices()).toEqual(['worldColliderPending'])
  })

  it('바퀴가 셋보다 적으면 하중을 나눌 수 없다고 경고한다', async () => {
    const { wheel } = withWheel()
    useSceneStore.setState({ objects: { ...SCENE, wheel } })
    await initPlay()
    expect(notices()).toEqual(['worldFewWheels'])
  })

  it('바퀴가 있으면 질량 모델로 섀시 몸체를 만든다(형상을 모르는 로봇은 기본 질량 상자, 경고 없음)', async () => {
    // 바퀴 형상(g:*)은 등록되지 않아 질량 모델은 정보 없는 로봇의 외곽 상자(DEFAULT_ROBOT_MASS)다. 2 kg 짐(점질량)은 섀시에
    // 들어간다.
    useSceneStore.setState({
      objects: {
        ...withWheel(),
        battery: {
          id: 'battery',
          name: 'Battery',
          kind: 'group',
          parentId: 'bot',
          transform: { position: [0.1, 0, 0.05], rotation: [0, 0, 0] },
          mass: { mass: 2 }
        }
      }
    })
    await initPlay()
    const body = lastRequest().world!.robot.body
    // 고정 2 kg + 나머지 13.6 − 2 = 11.6 kg 상자
    expect(body.mass).toBeCloseTo(13.6, 12)
    expect(body.centerOfMass.x).toBeCloseTo((2 * 0.1) / 13.6, 12)
    expect(notices()).toEqual([])
  })

  it('바퀴가 없으면 세계는 보내되 Console에 경고한다', async () => {
    await initPlay()
    expect(lastRequest().world?.wheels).toEqual([])
    expect(usePlayStore.getState().entries.at(-1)).toMatchObject({
      type: 'notice',
      key: 'worldNoWheels',
      level: 'warning'
    })
  })

  it('생성이 막혔으면 장치 이름이 다를 수 있다고 한 줄 더 알린다', async () => {
    useSceneStore.setState({ objects: withWheel() })
    useProjectStore.setState({ generation: { status: 'blocked', errors: 1 } })
    await initPlay()
    expect(notices()).toEqual(['generationBlocked', 'worldGenerationStale'])
  })

  it('디스크 구성이 다르면(configStale) 장치 이름이 다를 수 있다고 한 줄 더 알린다', async () => {
    useSceneStore.setState({ objects: withWheel() })
    initResult = async () => ({ ok: true, configStale: true })
    await initPlay()
    await settle()
    expect(notices()).toEqual(['configStale', 'worldGenerationStale'])
  })

  it('관절은 세계 설명에 들어가고 실행이 관절 순번 → 오브젝트 id를 기억한다(몸체 질량은 질량 모델에서)', async () => {
    useSceneStore.setState({
      objects: {
        ...withWheel(),
        lift: {
          id: 'lift',
          name: 'Lift',
          kind: 'group',
          parentId: 'bot',
          transform: { position: [0, 0, 0.1], rotation: [0, 0, 0] },
          joint: { ...defaultJoint('prismatic'), axis: 'z' }
        },
        payload: {
          id: 'payload',
          name: 'Payload',
          kind: 'group',
          parentId: 'lift',
          transform: { position: [0, 0, 0.2], rotation: [0, 0, 0] },
          mass: { mass: 1.5 }
        }
      }
    })
    await initPlay()
    const { world } = lastRequest()
    expect(world!.joints).toHaveLength(1)
    expect(world!.joints[0]).toMatchObject({
      parent: -1,
      type: 'prismatic',
      axis: { x: 0, y: 0, z: 1 },
      body: { mass: 1.5, centerOfMass: { x: 0, y: 0, z: expect.closeTo(0.2, 12) } }
    })
    // 섀시는 로봇 전체(짐 1.5 kg + 외곽 상자 12.1 kg)에서 관절 몸체를 뺀 것
    expect(world!.robot.body.mass).toBeCloseTo(13.6 - 1.5, 12)
    expect(usePlayStore.getState().run?.joints).toEqual(['lift'])
    expect(notices()).toEqual([])
  })

  it('관절 세계 끝까지: 빌더 → 실제 parseWorldSpec → 시뮬레이터 → pose.joints → 씬 뷰 관절 자세·잔상', async () => {
    // 리프트(직선 관절, +Z)를 모터 lift(m2, 바퀴 모터 m과 따로)가 스풀로 끌어 올린다. 1.5 kg 짐은 리프트 하위
    const base = withWheel()
    const objects: SceneObjects = {
      ...base,
      arm: {
        ...base.arm,
        components: [
          ...base.arm.components!,
          { ...base.arm.components![0], id: 'm2', name: 'lift', port: 1 }
        ]
      },
      lift: {
        id: 'lift',
        name: 'Lift',
        kind: 'group',
        parentId: 'bot',
        transform: { position: [0, 0, 0.1], rotation: [0, 0, 0] },
        joint: {
          ...defaultJoint('prismatic'),
          axis: 'z',
          drive: {
            kind: 'motor',
            motors: ['m2'],
            gearRatio: 1,
            spoolDiameter: 0.0357,
            rigging: { kind: 'direct' }
          }
        }
      },
      payload: {
        id: 'payload',
        name: 'Payload',
        kind: 'group',
        parentId: 'lift',
        transform: { position: [0, 0, 0.2], rotation: [0, 0, 0] },
        mass: { mass: 1.5 }
      }
    }
    useSceneStore.setState({ objects })
    await initPlay()
    expect(notices()).toEqual([])
    // 메인 프로세스: IPC(구조화 복제와 같은 JSON 모양)로 받은 세계 설명을 실제 검증으로 읽고 실행마다 세계를 만든다
    const parsed = parseWorldSpec(JSON.parse(JSON.stringify(lastRequest().world)))
    expect(typeof parsed).not.toBe('string')
    const world = simulationWorld(parsed as WorldSpec)
    const motorSpec = (parsed as WorldSpec).motors.find((m) => m.device === 'lift')!
    // 허브 power의 부호: +power × 형식 회전 부호 × 인스펙터 방향이 관절 + 방향이다
    const up = rotationSign(motorType(motorSpec.modelTag)) * motorSpec.directionSign
    const outputs = {
      lift: {
        mode: 'RUN_WITHOUT_ENCODER',
        power: up,
        velocity: null,
        enabled: true,
        zeroPower: 'BRAKE',
        targetPosition: null,
        targetTolerance: 5,
        encoderOffset: 0,
        encoderResets: 0
      }
    }
    const TICK = 5_000_000
    let inputs: Record<string, Record<string, unknown>> = {}
    for (let k = 0; k <= 100; k++) inputs = { ...inputs, ...world.step(k * TICK, outputs) }
    const pose = world.pose()!
    expect(pose.joints).toHaveLength(1)
    const q = pose.joints![0]
    // 0.5 s 동안 위로 움직였고 한계(0.5 m) 안이다
    expect(q).toBeGreaterThan(0.01)
    expect(q).toBeLessThanOrEqual(0.5 + 1e-9)
    // 관절 모터는 엔코더(움직인 만큼)와 전류를 보낸다
    expect(Math.abs(Number(inputs.lift?.position))).toBeGreaterThan(0)
    expect(Number(inputs.lift?.current)).toBeGreaterThan(0)
    // 렌더러: pose 이벤트(session이 보내는 모양)를 스토어에 넣으면 관절 순번 → 오브젝트로 풀린다
    handlePlayEvent({ type: 'pose', runId: runId(), tNanos: 100 * TICK, ...pose })
    const state = usePlayStore.getState()
    expect(state.run!.joints).toEqual(['lift'])
    expect(simJointValue(state, 'lift')).toBe(q)
    expect(simJointValue(state, 'payload')).toBeNull()
    // 씬 뷰 표시 덮어쓰기: 짐이 관절 값만큼 위에 그려진다(F 포커스·IMU·무게중심 표시가 같은 행렬을 쓴다)
    const override = displayRootOverride(state, objects)!
    expect([...override.joints!.keys()]).toEqual(['lift'])
    const before = new Vector3().setFromMatrixPosition(worldMatrix(objects, 'payload'))
    const after = new Vector3().setFromMatrixPosition(worldMatrix(objects, 'payload', override))
    expect(after.z - before.z).toBeCloseTo(q, 12)
    expect(after.x - before.x).toBeCloseTo(0, 12)
    // 끝나면 편집 자세로 돌아가고 마지막 관절 값은 잔상에 오브젝트 id로 남는다
    handlePlayEvent(
      event({
        type: 'finished',
        tNanos: 100 * TICK,
        reason: 'stopped',
        detail: '',
        preselectTeleOp: ''
      })
    )
    expect(simJointValue(usePlayStore.getState(), 'lift')).toBeNull()
    expect(usePlayStore.getState().ghostPose?.joints).toEqual({ lift: q })
  })

  it('하드웨어가 있는 로봇이 없으면 세계도 없다', async () => {
    useSceneStore.setState({
      objects: { bot: { ...SCENE.bot }, wheel: { ...withWheel().wheel } }
    })
    await initPlay()
    expect(lastRequest()).toMatchObject({ configPath: null, world: null })
    expect(notices()).toEqual([])
  })

  // spec-4ab §2.4·§3: 실행의 시즌은 문서 시즌(모르면 'none')과 실행 설정 hiveState에서 INIT 때 정한다
  describe('시즌과 HIVE 상태', () => {
    // 'none' +X 벽(안쪽 반폭 1.81630 m)에 붙인 18 in 로봇: BIOBUZZ 벽(1.79286 m)에 23 mm 걸친다
    // 섀시 충돌 형상은 외곽과 같은 18 in 상자(Box Collider)라 3D 판정도 4ab 외곽 프리즘과 같은 겹침을 낸다
    const atNoneWall = (): SceneObjects => {
      const objects = withWheel()
      const x = 1.8163 - 0.2286
      return {
        ...objects,
        bot: {
          ...objects.bot,
          transform: { ...T0, position: [x, 0, 0] },
          colliders: [
            { id: 'box', kind: 'box', center: [0, 0, 0.2286], size: [0.4572, 0.4572, 0.4572] }
          ]
        }
      }
    }

    it('B13: 세계 설명과 실행이 문서 시즌·HIVE 상태를 쓰고, INIT 뒤 문서 시즌을 바꿔도 실행은 그대로', async () => {
      useSceneStore.setState({ objects: withWheel(), field: { season: 'biobuzz' } })
      usePlayStore.getState().updateSettings({ hiveState: { red: 'start', blue: 'tipped' } })
      await initPlay()
      const field = { season: 'biobuzz', hiveTipped: [false, true] }
      expect(lastRequest().world!.field).toEqual(field)
      // 실행 요청의 settings에는 렌더러 전용 hiveState가 없다
      expect(lastRequest().settings).not.toHaveProperty('hiveState')
      // 실행의 필드는 경기 요소 설정(6a, 기본 켬)도 적어 둔다
      expect(usePlayStore.getState().run!.field).toEqual({
        ...field,
        gameElements: true,
        humanPlayer: true
      })
      expect(notices()).toEqual([])
      useSceneStore.getState().setFieldSeason('none')
      expect(usePlayStore.getState().run!.field).toEqual({
        ...field,
        gameElements: true,
        humanPlayer: true
      })
    })

    it('세계 설명이 없어도(로봇 구성 없음) 실행의 시즌을 정한다', async () => {
      useSceneStore.setState({
        objects: { bot: { ...SCENE.bot } },
        field: { season: 'biobuzz' }
      })
      usePlayStore.getState().updateSettings({ hiveState: { red: 'tipped', blue: 'start' } })
      await initPlay()
      expect(lastRequest().world).toBeNull()
      expect(usePlayStore.getState().run!.field).toEqual({
        season: 'biobuzz',
        hiveTipped: [true, false],
        gameElements: true,
        humanPlayer: true
      })
      // 공이 없으면 사람 선수 설정도 보내지 않는다(6d-2)
      expect(lastRequest()).not.toHaveProperty('humanPlayer')
      // 로봇 없는 세계에는 공이 없다(6a, EMPTY_WORLD)
      expect(usePlayStore.getState().run!.elements).toBeNull()
    })

    // 6a: 경기 요소(공)는 개인 설정 gameElements(기본 켬)와 시즌으로 INIT 때 정한다(withRunField 뒤 withElements)
    it('6a: BIOBUZZ에 켜 두면 세계 설명 elements(GARDEN + 자동 프리로드)와 run.elements가 같은 공 순서다', async () => {
      useSceneStore.setState({ objects: withWheel(), field: { season: 'biobuzz' } })
      await initPlay()
      const { world } = lastRequest()
      // 6b: 실행에 생기는 묶음 셋(GARDEN 8 + FLOWER 16 + 위 CELL NECTAR 6)과 사람 선수가 든 NECTAR 10(6d-2)
      expect(world!.elements?.groups).toEqual(['garden', 'flower', 'hiveCell', 'humanPlayer'])
      // 바퀴 로봇은 Preload Slot이 없어 자동 자리(앞 타일) 넷
      expect(world!.elements?.preloads).toHaveLength(4)
      const run = usePlayStore.getState().run!
      expect(run.elements?.kinds).toHaveLength(8 + 16 + 6 + 4 + 10)
      expect(run.elements?.spawns.map((s) => s.asleep)).toEqual([
        ...Array(8 + 16 + 6).fill(true),
        ...Array(4 + 10).fill(false)
      ])
      expect(run.elements?.spawns.map((s) => s.out)).toEqual([
        ...Array(8 + 16 + 6 + 4).fill(false),
        ...Array(10).fill(true)
      ])
      // 실행 요청의 settings에는 렌더러 전용 gameElements가 없다
      expect(lastRequest().settings).not.toHaveProperty('gameElements')
    })

    it('6d-2: 사람 선수를 켜면 지연을 요청에 싣고(점수를 꺼도), 끄면 묶음도 요청 키도 없다', async () => {
      useSceneStore.setState({ objects: withWheel(), field: { season: 'biobuzz' } })
      usePlayStore.getState().updateSettings({ matchScore: false, humanPlayerDelay: 4.5 })
      await initPlay()
      expect(lastRequest().humanPlayer).toEqual({ delaySeconds: 4.5 })
      expect(lastRequest().settings).not.toHaveProperty('humanPlayer')
      handlePlayEvent(
        event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
      )
      usePlayStore.getState().updateSettings({ humanPlayer: false })
      await initPlay()
      expect(api.playInit).toHaveBeenCalledTimes(2)
      expect(lastRequest()).not.toHaveProperty('humanPlayer')
      expect(lastRequest().world!.elements?.groups).toEqual(['garden', 'flower', 'hiveCell'])
      expect(usePlayStore.getState().run!.elements?.kinds).toHaveLength(8 + 16 + 6 + 4)
    })

    it('6a: 끄거나 경기 요소가 없는 시즌이면 elements 키가 없고 run.elements는 null', async () => {
      useSceneStore.setState({ objects: withWheel(), field: { season: 'biobuzz' } })
      usePlayStore.getState().updateSettings({ gameElements: false })
      await initPlay()
      expect(lastRequest().world).not.toHaveProperty('elements')
      expect(usePlayStore.getState().run).toMatchObject({
        elements: null,
        field: { gameElements: false }
      })
      handlePlayEvent(
        event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
      )
      usePlayStore.getState().updateSettings({ gameElements: true })
      useSceneStore.setState({ field: { season: 'none' } })
      await initPlay()
      expect(api.playInit).toHaveBeenCalledTimes(2)
      expect(lastRequest().world).not.toHaveProperty('elements')
      expect(usePlayStore.getState().run!.elements).toBeNull()
    })

    it('B3: 모르는 시즌은 none으로 시뮬레이션하고 Console에 worldUnknownSeason', async () => {
      useSceneStore.setState({ objects: withWheel(), field: { season: 'decode2027' } })
      await initPlay()
      expect(lastRequest().world!.field.season).toBe('none')
      expect(usePlayStore.getState().run!.field.season).toBe('none')
      expect(notices()).toEqual(['worldUnknownSeason'])
    })

    it('B9: none 벽에 붙인 바퀴 로봇을 BIOBUZZ로 INIT하면 worldStartOverlap(실행은 막지 않는다)', async () => {
      // 섀시는 3D 경로다(형상 조회를 늘 넘긴다, spec-5 §5.6). 시작 겹침은 진짜 3D 판정(startOverlaps)이고, 섀시 충돌 형상이
      // 18 in Box Collider(외곽 × 높이)라 4ab 외곽 프리즘 판정과 같은 결과다(통합 I3)
      useSceneStore.setState({ objects: atNoneWall(), field: { season: 'biobuzz' } })
      await initPlay()
      expect(lastRequest().world).not.toBeNull()
      expect(notices()).toEqual(['worldStartOverlap'])
      const entry = usePlayStore.getState().entries.at(-1)
      expect(entry).toMatchObject({ type: 'notice', key: 'worldStartOverlap', level: 'warning' })
      // 대상 이름(i18n 문구, 이 시험은 i18n을 초기화하지 않는다)은 worldField.test.ts가 본다
      expect(entry).toMatchObject({ params: { targets: expect.any(String) } })
      // 같은 자리도 'none' 시즌이면 겹치지 않는다
      useSceneStore.setState({ field: { season: 'none' } })
      await initPlay()
      expect(notices().filter((key) => key === 'worldStartOverlap')).toHaveLength(1)
    })

    // 5 통합 I3(spec-5 §10): INIT의 진짜 3D 시작 겹침(startOverlaps). 바퀴 로봇 + 18 in Box Collider 섀시를 빨강 관중석 벽
    // 프리셋에 스냅한다(로봇 앞이 필드 안쪽, 뒷면이 벽 안쪽 면에 간격 0)
    const snappedBot = (extra: SceneObjects = {}): void => {
      const objects = withWheel()
      useSceneStore.setState({
        objects: {
          ...objects,
          bot: {
            ...objects.bot,
            colliders: [
              { id: 'box', kind: 'box', center: [0, 0, 0.2286], size: [0.4572, 0.4572, 0.4572] }
            ]
          },
          ...extra
        },
        field: { season: 'biobuzz' }
      })
      expect(snapRobotToPreset('bot', 'audienceWall', 'default')).toBe(true)
    }
    const startKeys = (): unknown[] =>
      notices().filter((key) => key === 'worldStartOverlap' || key === 'worldJointStartOverlap')

    it('5 통합 I3: 프리셋에 스냅한 18 in 로봇은 벽에 닿기만 해 시작 겹침 경고가 없다(진짜 startOverlaps)', async () => {
      snappedBot()
      await initPlay()
      expect(lastRequest().world!.robot.colliders).toHaveLength(1)
      // 벽에 닿기만 한 섀시(분리 0 ≥ −1 mm)는 겹침이 아니다
      expect(startKeys()).toEqual([])
    })

    it('5 통합 I3: 벽 너머로 뻗은 팔 관절은 INIT에 worldJointStartOverlap(실행은 막지 않는다)', async () => {
      // 로봇 뒤(−X)로 3 cm 뻗은 팔 관절(Box Collider): 시작 자세에서 관중석 벽 판에 걸친다(바퀴와 관계없이 관절 몸체는 알린다)
      snappedBot({
        swing: {
          id: 'swing',
          name: 'Swing',
          kind: 'group',
          parentId: 'bot',
          transform: { position: [-0.2, 0, 0.15], rotation: [0, 0, 0] },
          joint: { ...defaultJoint('revolute'), axis: 'y' },
          colliders: [{ id: 'ab', kind: 'box', center: [-0.03, 0, 0], size: [0.06, 0.04, 0.04] }]
        }
      })
      await initPlay()
      const world = lastRequest().world!
      expect(world.joints).toHaveLength(1)
      expect(world.joints[0].colliders).toHaveLength(1)
      expect(startKeys()).toEqual(['worldJointStartOverlap'])
      const entry = usePlayStore
        .getState()
        .entries.find((e) => e.type === 'notice' && e.key === 'worldJointStartOverlap')
      expect(entry).toMatchObject({
        level: 'warning',
        params: { name: 'Swing', targets: expect.any(String) }
      })
      expect(usePlayStore.getState().run!.colliders.map((body) => body.body)).toEqual([-1, 0])
    })
  })
})

// 거리·컬러 센서(4c B, spec-4c §3 B1·B3·B7·B11): worldFor가 형상 조회로 하우징 앞면을 정하고 센서 경고·잡음을 더하며 실행이
// 센서 장착을 기억한다
describe('INIT의 센서', () => {
  const sensorPart = (
    id: string,
    position: [number, number, number],
    component: HardwareComponent,
    geometryId: string | null = 'g:sensorBox'
  ): SceneObject => ({
    id,
    name: id,
    kind: 'part',
    parentId: 'bot',
    transform: { position, rotation: [0, 0, 0] },
    ...(geometryId ? { visual: { type: 'mesh', geometryId, color: [1, 1, 1] } } : {}),
    components: [component]
  })
  const sensor = (
    id: string,
    type: 'distanceSensor' | 'colorSensor',
    name: string
  ): HardwareComponent => ({
    id,
    type,
    name,
    hub: 'controlHub',
    port: 0,
    props: propertyDefaults(type)
  })
  const scene = (): SceneObjects => ({
    ...SCENE,
    front: sensorPart('front', [0.2, 0, 0.1], sensor('ds', 'distanceSensor', 'frontDist')),
    floor: sensorPart('floor', [0.1, 0, 0.03], sensor('cs', 'colorSensor', 'floorColor')),
    bare: sensorPart('bare', [0, 0.1, 0.1], sensor('bs', 'distanceSensor', 'bareDist'), null)
  })
  const sensorNotices = (): unknown[] =>
    usePlayStore
      .getState()
      .entries.flatMap((entry) =>
        entry.type === 'notice' && entry.key.startsWith('worldSensor')
          ? [[entry.key, entry.params]]
          : []
      )

  beforeEach(() => {
    // 0.02 m 정육면체(경계 상자 ±0.01 m)
    registerGeometry('g:sensorBox', new BoxGeometry(0.02, 0.02, 0.02))
    vi.mocked(sensorSelfHit).mockReset()
    vi.mocked(sensorSelfHit).mockReturnValue(null)
  })
  afterEach(() => disposeGeometry('g:sensorBox'))

  it('B1·B3: 세계 설명의 센서 장착(하우징 앞면)과 실행의 run.sensors, 형상 없는 센서는 worldSensorNoHousing', async () => {
    useSceneStore.setState({ objects: scene() })
    await initPlay()
    const { world } = lastRequest()
    expect(world!.distanceSensors.map((s) => s.device)).toEqual(['frontDist', 'bareDist'])
    // 하우징 앞면: 앞을 보는 센서는 피벗 + 0.01 m(상자 반폭, 형상 꼭짓점이 float32라 1e-7 안), 형상 없는 센서는 피벗
    expect(world!.distanceSensors[0].mount.position.x).toBeCloseTo(0.21, 7)
    expect(world!.distanceSensors[1].mount).toEqual({
      body: -1,
      position: { x: 0, y: 0.1, z: 0.1 },
      rotation: { x: 0, y: 0, z: 0 }
    })
    expect(world!.colorSensors).toHaveLength(1)
    expect(world!.colorSensors[0].mount.position.z).toBeCloseTo(0.02, 7)
    expect(world!.noise).toEqual({ enabled: false, seed: usePlayStore.getState().settings.seed })
    expect(usePlayStore.getState().run!.sensors).toEqual([
      {
        objectId: 'front',
        componentId: 'ds',
        kind: 'distance',
        ...pick(world!.distanceSensors[0])
      },
      { objectId: 'bare', componentId: 'bs', kind: 'distance', ...pick(world!.distanceSensors[1]) },
      { objectId: 'floor', componentId: 'cs', kind: 'color', ...pick(world!.colorSensors[0]) }
    ])
    expect(sensorNotices()).toEqual([['worldSensorNoHousing', { name: 'bareDist' }]])
    // 자기 가림 검사는 센서마다(하이어라키 순서) 로봇 좌표 장착으로 부른다
    expect(vi.mocked(sensorSelfHit).mock.calls.map((call) => [call[2], call[4]])).toEqual([
      ['front', 'distanceSensor'],
      ['floor', 'colorSensor'],
      ['bare', 'distanceSensor']
    ])
  })

  it('B7: 센서 잡음 설정이 세계 설명 noise { enabled, seed }로 간다(실행 요청 settings에는 없다)', async () => {
    useSceneStore.setState({ objects: scene() })
    usePlayStore.getState().updateSettings({ sensorNoise: true, seed: -42 })
    await initPlay()
    expect(lastRequest().world!.noise).toEqual({ enabled: true, seed: -42 })
    expect(lastRequest().settings).not.toHaveProperty('sensorNoise')
  })

  it('B11: 자기 가림이 axis면 worldSensorSelfHit { name, part }, partial·null이면 없음', async () => {
    useSceneStore.setState({ objects: scene() })
    vi.mocked(sensorSelfHit).mockImplementation((_objects, _robot, objectId) =>
      objectId === 'front'
        ? { kind: 'axis', partId: 'arm', distance: 0.05 }
        : objectId === 'floor'
          ? { kind: 'partial' }
          : null
    )
    await initPlay()
    expect(sensorNotices()).toEqual([
      ['worldSensorSelfHit', { name: 'frontDist', part: 'Arm' }],
      ['worldSensorNoHousing', { name: 'bareDist' }]
    ])
  })

  it('이름이 모터와 겹친 센서는 세계 설명·run.sensors에서 빠지고 worldDuplicateSensor', async () => {
    useSceneStore.setState({
      objects: {
        ...scene(),
        dup: sensorPart('dup', [0, -0.1, 0.1], sensor('xs', 'distanceSensor', 'arm'))
      }
    })
    await initPlay()
    expect(lastRequest().world!.distanceSensors.map((s) => s.device)).toEqual([
      'frontDist',
      'bareDist'
    ])
    expect(usePlayStore.getState().run!.sensors.map((s) => s.componentId)).toEqual([
      'ds',
      'bs',
      'cs'
    ])
    const entry = usePlayStore
      .getState()
      .entries.find((e) => e.type === 'notice' && e.key === 'worldDuplicateSensor')
    expect(entry).toMatchObject({ params: { name: 'arm' }, level: 'warning' })
  })

  it('세계 설명이 없으면 run.sensors도 비어 있다', async () => {
    useSceneStore.setState({ objects: { bot: { ...SCENE.bot } } })
    await initPlay()
    expect(lastRequest().world).toBeNull()
    expect(usePlayStore.getState().run!.sensors).toEqual([])
  })
})

// 6c: INIT이 센서·웹캠이 t = 0에 볼 공 층을 실행 설정(경기 요소·시즌·HIVE 시작 상태)으로 만들어 자기 가림 reach와 Console 안내에 쓴다
describe('INIT의 센서·웹캠과 공 층(6c)', () => {
  const part = (
    id: string,
    position: [number, number, number],
    component: HardwareComponent
  ): SceneObject => ({
    id,
    name: id,
    kind: 'part',
    parentId: 'bot',
    transform: { position, rotation: [0, 0, 0] },
    visual: { type: 'mesh', geometryId: 'g:ballSensorBox', color: [1, 1, 1] },
    components: [component]
  })
  const sensor = (
    id: string,
    type: 'distanceSensor' | 'colorSensor',
    name: string
  ): HardwareComponent => ({
    id,
    type,
    name,
    hub: 'controlHub',
    port: 0,
    props: propertyDefaults(type)
  })
  const webcam: HardwareComponent = {
    id: 'wc',
    type: 'webcam',
    name: 'Webcam 1',
    hub: 'controlHub',
    port: 0,
    props: { ...propertyDefaults('webcam'), serialNumber: 'SN1' }
  }
  const scene = (): SceneObjects => ({
    ...SCENE,
    front: part('front', [0.2, 0, 0.1], sensor('ds', 'distanceSensor', 'frontDist')),
    floor: part('floor', [0.1, 0, 0.03], sensor('cs', 'colorSensor', 'floorColor')),
    cam: part('cam', [0, 0.1, 0.2], webcam)
  })
  // 모든 광선이 센서 앞 5 cm에서 POLLEN 공에 맞는 가짜 캐스터
  const ballCaster: RayCaster = {
    cast: () => ({
      t: 0.05,
      cosIncidence: 1,
      rgb: [0.65, 0.55, 0.08],
      nir: 0.7,
      surface: { kind: 'ball', index: 0, element: 'pollen' }
    }),
    blocked: () => false,
    panelMirrors: () => []
  }
  const entriesOf = (key: string): unknown[] =>
    usePlayStore.getState().entries.filter((entry) => entry.type === 'notice' && entry.key === key)
  const layersPassed = (): unknown[] =>
    vi.mocked(withBalls).mock.calls.map((call) => call[2] ?? null)

  beforeEach(() => {
    registerGeometry('g:ballSensorBox', new BoxGeometry(0.02, 0.02, 0.02))
    vi.mocked(sensorSelfHit).mockReset()
    vi.mocked(sensorSelfHit).mockReturnValue(null)
    vi.mocked(withBalls).mockClear()
    useSceneStore.setState({ objects: scene(), field: { season: 'biobuzz' } })
  })
  afterEach(() => {
    disposeGeometry('g:ballSensorBox')
    vi.mocked(withBalls).mockReset()
    vi.restoreAllMocks()
  })

  it('층은 실행 설정으로 만든 센서의 로봇 층이고(경기 요소 켬·시즌·HIVE 시작 상태), 자기 가림 reach는 공이 보이는 거리다', async () => {
    vi.mocked(withBalls).mockImplementation((caster, _field, balls) =>
      balls ? ballCaster : caster
    )
    usePlayStore.getState().updateSettings({ hiveState: { red: 'tipped', blue: 'start' } })
    await initPlay()
    const expected = ballLayerFor(scene(), 'bot', {
      season: 'biobuzz',
      hiveTipped: [true, false],
      gameElements: true
    })!
    const layers = layersPassed().filter((layer) => layer !== null) as NonNullable<
      typeof expected
    >[]
    expect(layers.length).toBeGreaterThan(0)
    for (const layer of layers) {
      expect(layer.count).toBe(expected.count)
      expect([...layer.centers]).toEqual([...expected.centers])
    }
    // 거리·컬러 센서의 reach(편집 자세 값의 거리): 공이 5 cm 앞에서 보인다(컬러는 REV 상한 6 in 안)
    const reaches = vi.mocked(sensorSelfHit).mock.calls.map((call) => [call[2], call[5]])
    expect(reaches).toHaveLength(2)
    for (const [, reach] of reaches) expect(reach as number).toBeCloseTo(0.05, 2)
  })

  it('안내(info): 센서가 맞는 면이 공이면 worldSensorSeesBall, 센서 경고 순서(하이어라키)를 따른다', async () => {
    vi.mocked(withBalls).mockImplementation((caster, _field, balls) =>
      balls ? ballCaster : caster
    )
    await initPlay()
    const seen = entriesOf('worldSensorSeesBall') as { params: Record<string, unknown> }[]
    // ball은 공 종류의 표시 글자다(이 시험은 i18n을 초기화하지 않아 글자는 worldSensors.test.ts가 본다)
    expect(seen.map((entry) => entry.params.name)).toEqual(['frontDist', 'floorColor'])
    for (const entry of seen) expect(Object.keys(entry.params).sort()).toEqual(['ball', 'name'])
    for (const entry of seen) expect(entry).toMatchObject({ level: 'info' })
    // 안내가 아닌 세계 경고는 그대로 경고 수준이다
    const worldNotices = usePlayStore
      .getState()
      .entries.filter((entry) => entry.type === 'notice' && entry.key.startsWith('world'))
    for (const entry of worldNotices)
      if (entry.type === 'notice' && !WORLD_INFO_NOTICES.has(entry.key as never))
        expect(entry.level).toBe('warning')
  })

  it('경기 요소를 끄면 층도 안내도 없다(공 없는 필드)', async () => {
    vi.mocked(withBalls).mockImplementation((caster, _field, balls) =>
      balls ? ballCaster : caster
    )
    usePlayStore.getState().updateSettings({ gameElements: false })
    await initPlay()
    expect(layersPassed().every((layer) => layer === null)).toBe(true)
    expect(entriesOf('worldSensorSeesBall')).toEqual([])
    expect(entriesOf('worldCameraSeesBall')).toEqual([])
    // 'none' 시즌도 같다
    useSceneStore.setState({ field: { season: 'none' } })
    usePlayStore.getState().updateSettings({ gameElements: true })
    vi.mocked(withBalls).mockClear()
    handlePlayEvent(
      event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    await initPlay()
    expect(layersPassed().every((layer) => layer === null)).toBe(true)
    expect(entriesOf('worldSensorSeesBall')).toEqual([])
  })

  it('웹캠: 공 없이는 보이고 공 때문에 가려진 태그만 worldCameraSeesBall { name, tags }(info)', async () => {
    const observation = (
      id: number,
      visible: boolean,
      rejection: TagObservation['rejection'] = null
    ): TagObservation => ({
      id,
      corners: [0, 0, 0, 0, 0, 0, 0, 0],
      shortSide: visible ? 20 : 0,
      visible,
      rejection
    })
    vi.spyOn(FieldVision.prototype, 'observe').mockImplementation(
      (_pose, _model, _w, _h, _d, _hive, balls) =>
        balls
          ? [
              observation(34, false, 'occluded'),
              observation(35, false, 'occluded'),
              observation(36, false, 'occluded')
            ]
          : [observation(34, true), observation(35, true), observation(36, false, 'occluded')]
    )
    await initPlay()
    expect(entriesOf('worldCameraSeesBall')).toMatchObject([
      { level: 'info', params: { name: 'Webcam 1', tags: '34·35' } }
    ])
    // 끄면 판정하지 않는다
    handlePlayEvent(
      event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    usePlayStore.getState().updateSettings({ gameElements: false })
    usePlayStore.setState({ entries: [] })
    await initPlay()
    expect(entriesOf('worldCameraSeesBall')).toEqual([])
  })
})

// 6c 통합 훑기: 진짜 광선(withBalls를 가로채지 않음)으로 INIT을 돌려, 임시 씬(18 in 상자 로봇과 웹캠) 꼴의 기본 장면에서 거리·컬러
// 센서가 t = 0에 읽는 값을 본다. 공 안내(worldSensorSeesBall·worldCameraSeesBall)는 센서가 맞는 면이 공일 때만 뜨고, 첫 틱 입력은 인스펙터
// 줄과 같으며, 모든 값이 유한하다(NaN·undefined 없음). 실행 설정(경기 요소 켬·끔, HIVE 시작 상태 넷)과 로봇 자세를 바꿔 가며 본다.
describe('INIT의 공 안내와 첫 틱 값: 진짜 광선 훑기(6c 통합)', () => {
  // 앱을 시작했을 때의 임시 씬(수집 시점의 스토어 초기 상태)
  const TEMP_SCENE = useSceneStore.getState().objects
  const BOX_ID = 'g:sweepBox'
  const POLLEN_R = resolveElementType(resolveSeason('biobuzz'), 'pollen')!.radius
  type Probe = {
    device: string
    kind: 'distance' | 'color'
    input: Record<string, unknown>
    inspector: SensorReadingModel
  }
  const sensorPart = (
    id: string,
    position: [number, number, number],
    type: 'distanceSensor' | 'colorSensor',
    name: string,
    props: Record<string, number> = {}
  ): SceneObject => ({
    id,
    name: id,
    kind: 'part',
    parentId: 'robot',
    transform: { position, rotation: [0, 0, 0] },
    visual: { type: 'mesh', geometryId: BOX_ID, color: [1, 1, 1] },
    components: [
      {
        id: `c-${id}`,
        type,
        name,
        hub: 'controlHub',
        port: 0,
        props: { ...propertyDefaults(type), ...props }
      }
    ]
  })
  // 임시 씬 + 로봇 하드웨어 + 자세(필드 좌표, 요 라디안)
  const withPose = (
    position: [number, number, number],
    yaw: number,
    extra: SceneObjects
  ): SceneObjects => ({
    ...TEMP_SCENE,
    robot: {
      ...TEMP_SCENE.robot,
      transform: { position, rotation: [0, 0, yaw] },
      hardware: {
        className: 'RobotHardware',
        configName: 'Bot',
        expansionHub: { enabled: false, address: 2 }
      }
    },
    ...extra
  })
  const entriesOf = (key: string): { params: Record<string, unknown>; level: string }[] =>
    usePlayStore
      .getState()
      .entries.filter((entry) => entry.type === 'notice' && entry.key === key) as never

  beforeEach(() => {
    registerGeometry(BOX_ID, new BoxGeometry(0.02, 0.02, 0.02))
    vi.mocked(sensorSelfHit).mockReset()
    vi.mocked(sensorSelfHit).mockReturnValue(null)
    useSceneStore.setState({ field: { season: 'biobuzz' } })
  })
  afterEach(() => {
    disposeGeometry(BOX_ID)
    vi.restoreAllMocks()
  })

  type Settings = { gameElements: boolean; hive: [boolean, boolean] }
  // INIT 하나: 실행 설정을 정하고 initPlay → 세계 설명을 메인처럼 읽은 시뮬레이터의 첫 틱 입력과 인스펙터 줄, Console 안내
  async function run(
    objects: SceneObjects,
    settings: Settings
  ): Promise<{
    probes: Probe[]
    seesBall: string[]
    cameraHidden: { name: string; tags: string }[]
    errors: unknown[]
  }> {
    useSceneStore.setState({ objects })
    usePlayStore.setState({ entries: [] })
    usePlayStore.getState().updateSettings({
      gameElements: settings.gameElements,
      hiveState: {
        red: settings.hive[0] ? 'tipped' : 'start',
        blue: settings.hive[1] ? 'tipped' : 'start'
      }
    })
    await initPlay()
    const parsed = parseWorldSpec(JSON.parse(JSON.stringify(lastRequest().world)))
    if (typeof parsed === 'string') throw new Error(parsed)
    const inputs = simulationWorld(parsed).step(0, {}) as Record<string, Record<string, unknown>>
    const layer = ballLayerFor(objects, 'robot', {
      season: 'biobuzz',
      hiveTipped: settings.hive,
      gameElements: settings.gameElements
    })
    const probes: Probe[] = []
    for (const object of Object.values(objects)) {
      const component = object.components?.find(
        (c) => c.type === 'distanceSensor' || c.type === 'colorSensor'
      )
      if (!component) continue
      const inspector = sensorReadingModel({
        objects,
        objectId: object.id,
        component,
        season: 'biobuzz',
        bounds: (id) => objectLocalBounds(objects, id),
        exclusion: sensorExclusions(objects, 'robot').get(component.id) ?? null,
        loading: false,
        balls: layer
      })!
      probes.push({
        device: component.name,
        kind: component.type === 'distanceSensor' ? 'distance' : 'color',
        input: inputs[component.name],
        inspector
      })
    }
    const seesBall = entriesOf('worldSensorSeesBall').map((entry) => String(entry.params.name))
    const cameraHidden = entriesOf('worldCameraSeesBall').map((entry) => ({
      name: String(entry.params.name),
      tags: String(entry.params.tags)
    }))
    const errors = usePlayStore
      .getState()
      .entries.filter((entry) => entry.type === 'notice' && entry.key === 'worldInvalid')
    handlePlayEvent(
      event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    return { probes, seesBall, cameraHidden, errors }
  }

  const surfaceOf = (probe: Probe): string | null =>
    probe.inspector.kind === 'excluded' ? null : (probe.inspector.reading.surface?.kind ?? null)

  // 첫 틱 입력 = 인스펙터 값(섀시 센서는 정확히)이고 모든 값이 유한하다(범위 밖 거리는 null)
  function expectConsistent(probes: Probe[]): void {
    for (const probe of probes) {
      expect(probe.input, probe.device).toBeDefined()
      if (probe.inspector.kind === 'distance') {
        expect(probe.input.distance, probe.device).toBe(probe.inspector.reading.distance)
        const d = probe.input.distance
        expect(d === null || (typeof d === 'number' && Number.isFinite(d)), probe.device).toBe(true)
      } else if (probe.inspector.kind === 'color') {
        for (const key of ['red', 'green', 'blue', 'proximity'] as const) {
          const value = probe.input[key]
          expect(
            typeof value === 'number' && Number.isFinite(value),
            `${probe.device}.${key}`
          ).toBe(true)
          expect(value, `${probe.device}.${key}`).toBe(probe.inspector.reading[key])
        }
      } else throw new Error(`${probe.device}가 빠졌다`)
    }
  }

  // 로봇 앞면 바닥 높이(자동 프리로드 공 높이)의 센서: 앞 거리 센서 둘(공 사이·공 가운데), 앞을 보는 컬러 센서(공 가운데), 아래를 보는 컬러
  // 센서(기본 조준), 높은 거리 센서(벽만 본다). 자동 프리로드 공은 외곽 앞 r + 3 mm 밖 바닥에 나란히 넷이다
  function autoScene(position: [number, number, number], yaw: number): SceneObjects {
    const ball = robotPreloads(withPose(position, yaw, {}), 'robot', resolveSeason('biobuzz'))
      .slots[2].inRobot
    return withPose(position, yaw, {
      distOnBall: sensorPart('distOnBall', [0.1, ball.y, POLLEN_R], 'distanceSensor', 'distOnBall'),
      distBetween: sensorPart('distBetween', [0.1, 0, POLLEN_R], 'distanceSensor', 'distBetween'),
      colorOnBall: sensorPart(
        'colorOnBall',
        [0.2, ball.y, POLLEN_R],
        'colorSensor',
        'colorOnBall',
        { aimPitch: 0 }
      ),
      colorDown: sensorPart('colorDown', [0.1, 0.1, 0.1], 'colorSensor', 'colorDown'),
      distHigh: sensorPart('distHigh', [0.2, 0.1, 0.3], 'distanceSensor', 'distHigh')
    })
  }
  const POSES: [string, [number, number, number], number][] = [
    ['임시 씬 자세(−0.9, −0.9, 요 30°)', [-0.9, -0.9, 0], (30 * Math.PI) / 180],
    ['빨강 GARDEN 앞(1.2, −1.55, 요 0°)', [1.2, -1.55, 0], 0]
  ]

  for (const [name, position, yaw] of POSES) {
    it(`${name}: 경기 요소를 켜면 자동 프리로드 공을 보는 센서만 안내가 뜨고 첫 틱 값 = 인스펙터, 끄면 안내가 없다`, async () => {
      const objects = autoScene(position, yaw)
      const on = await run(objects, { gameElements: true, hive: [false, false] })
      expect(on.errors).toEqual([])
      expectConsistent(on.probes)
      // 안내 = 맞는 면이 공인 센서(하이어라키 순서), 정확히 그 센서들
      const expected = on.probes.filter((probe) => surfaceOf(probe) === 'ball').map((p) => p.device)
      expect(on.seesBall).toEqual(expected)
      // 앞 센서 셋(공 가운데 겨눔·공 사이·앞을 보는 컬러)이 공을 본다. 아래를 보는 컬러와 높은 거리 센서는 보지 않는다
      expect(expected).toContain('distOnBall')
      expect(expected).toContain('colorOnBall')
      expect(expected).not.toContain('colorDown')
      expect(expected).not.toContain('distHigh')
      // 공을 본 센서의 안내 수준은 info다
      for (const entry of entriesOf('worldSensorSeesBall')) expect(entry.level).toBe('info')

      // 경기 요소를 끄면 공 안내가 없고, 공을 보던 값이 바뀌며 어떤 센서도 공을 맞지 않는다
      const off = await run(objects, { gameElements: false, hive: [false, false] })
      expectConsistent(off.probes)
      expect(off.seesBall).toEqual([])
      expect(off.probes.map(surfaceOf).filter((kind) => kind === 'ball')).toEqual([])
      const changed = on.probes.filter(
        (probe, i) => JSON.stringify(probe.input) !== JSON.stringify(off.probes[i].input)
      )
      expect(changed.map((p) => p.device).sort()).toEqual([...expected].sort())
    })
  }

  it('HIVE 시작 상태 넷: 자동 프리로드에는 영향이 없고 안내 집합이 같다(위로 향한 CELL의 NECTAR를 겨눈 센서만 상태에 따른다)', async () => {
    const nectar = withPose([0, 0, 0], 0, {
      nectarRed: sensorPart('nectarRed', [0, -0.4428, 1.2663], 'distanceSensor', 'nectarRed'),
      nectarBlue: sensorPart('nectarBlue', [0, 0.4428, 1.2663], 'distanceSensor', 'nectarBlue', {
        aimYaw: Math.PI
      })
    })
    const result: Record<string, string[]> = {}
    for (const hive of [
      [false, false],
      [true, false],
      [false, true],
      [true, true]
    ] as [boolean, boolean][]) {
      const out = await run(nectar, { gameElements: true, hive })
      expectConsistent(out.probes)
      result[JSON.stringify(hive)] = out.seesBall
      // 안내 = 맞는 면이 공인 센서
      expect(out.seesBall).toEqual(
        out.probes.filter((probe) => surfaceOf(probe) === 'ball').map((p) => p.device)
      )
    }
    // 빨강 HIVE가 시작이면 빨강 NECTAR를 보고 넘어갔으면 안 본다(파랑도 같다)
    expect(result['[false,false]']).toEqual(['nectarRed', 'nectarBlue'])
    expect(result['[true,false]']).toEqual(['nectarBlue'])
    expect(result['[false,true]']).toEqual(['nectarRed'])
    expect(result['[true,true]']).toEqual([])
  })

  it('웹캠: 공이 가린 태그만 worldCameraSeesBall, 공이 없으면 조용하다', async () => {
    // 임시 씬(로봇 + 웹캠 상자)에 웹캠 컴포넌트를 붙이고 빨강 관중석 벽 프리셋에 놓는다
    useSceneStore.setState({ objects: TEMP_SCENE })
    const base = cameraBaseScene()
    const withHardware = (objects: SceneObjects): SceneObjects => ({
      ...objects,
      robot: {
        ...objects.robot,
        hardware: {
          className: 'RobotHardware',
          configName: 'Bot',
          expansionHub: { enabled: false, address: 2 }
        }
      }
    })
    const read = (
      objects: SceneObjects,
      balls: ReturnType<typeof ballLayerFor>
    ): Extract<ReturnType<typeof cameraReadingModel>, { kind: 'camera' }> => {
      const model = cameraReadingModel({
        objects,
        objectId: 'webcam',
        component: BALL_TEST_WEBCAM,
        season: 'biobuzz',
        hiveTipped: [false, false],
        bounds: (id) => objectLocalBounds(objects, id),
        exclusion: cameraExclusions(objects, 'robot').get(BALL_TEST_WEBCAM.id) ?? null,
        balls
      })
      if (model?.kind !== 'camera') throw new Error('camera')
      return model
    }
    const empty = await run(withHardware(base), { gameElements: true, hive: [false, false] })
    // 공이 없으면(자동 프리로드는 바닥, 배치는 태그 앞이 아님) 가려진 태그가 없다
    expect(empty.cameraHidden).toEqual([])
    const model = read(base, null)
    const seen = model.visible.flatMap((group) => group.ids).sort((a, b) => a - b)
    expect(seen.length).toBeGreaterThan(0)
    const id = seen[Math.floor(seen.length / 2)]
    const tag = resolveSeason('biobuzz').aprilTags.tags.find((candidate) => candidate.id === id)!
    const center = tagFieldPose(resolveSeason('biobuzz'), tag, [false, false]).position
    const objects = withHardware({
      ...base,
      slot: ballSlotAt('slot', onSightLine(base, model.pose.origin, center, POLLEN_R + 0.03))
    })
    const on = await run(objects, { gameElements: true, hive: [false, false] })
    expect(on.errors).toEqual([])
    expect(on.cameraHidden).toEqual([{ name: 'Webcam 1', tags: String(id) }])
    const off = await run(objects, { gameElements: false, hive: [false, false] })
    expect(off.cameraHidden).toEqual([])
  })
})

const pick = (s: { mount: { body: number } & object }): { body: number; mount: object } => ({
  body: s.mount.body,
  mount: s.mount
})

describe('INIT 전 저장', () => {
  it('저장하지 않은 변경이 있으면 묻고, 취소하면 실행하지 않는다', async () => {
    useProjectStore.setState({ dirty: true })
    const run = initPlay()
    await settle()
    expect(useDialogStore.getState().request?.buttons.map((button) => button.id)).toEqual([
      'save',
      'cancel'
    ])
    useDialogStore.getState().answer('cancel')
    await run
    expect(saveProject).not.toHaveBeenCalled()
    expect(api.playInit).not.toHaveBeenCalled()
  })

  it('저장하고 실행: 저장이 실패하면 멈추고, 성공하면 실행한다', async () => {
    useProjectStore.setState({ dirty: true })
    vi.mocked(saveProject).mockImplementation(async () => false)
    let run = initPlay()
    await settle()
    useDialogStore.getState().answer('save')
    await run
    expect(saveProject).toHaveBeenCalledTimes(1)
    expect(api.playInit).not.toHaveBeenCalled()

    vi.mocked(saveProject).mockImplementation(async () => {
      useProjectStore.setState({ dirty: false })
      return true
    })
    run = initPlay()
    await settle()
    useDialogStore.getState().answer('save')
    await run
    expect(api.playInit).toHaveBeenCalledTimes(1)
  })
})

describe('INIT을 막는 이유', () => {
  it('프로젝트 없음, TeamCode 없음, OpMode 없음, 바쁨, 실행 중', () => {
    const play = usePlayStore.getState()
    expect(initBlock({ root: '/p', busy: false }, play)).toBeNull()
    expect(initBlock({ root: null, busy: false }, play)).toBe('noProject')
    expect(initBlock({ root: '/p', busy: true }, play)).toBe('busy')
    expect(initBlock({ root: '/q', busy: false }, play)).toBe('noOpMode')
    expect(initBlock({ root: '/p', busy: false }, { ...play, selectedClass: 'gone' })).toBe(
      'noOpMode'
    )
    expect(
      initBlock(
        { root: '/p', busy: false },
        { ...play, opModeList: { ...play.opModeList, hasTeamCode: false, opModes: [] } }
      )
    ).toBe('noTeamCode')
  })
})

describe('playInit 실패', () => {
  it('JDK가 없으면 실행을 지우고, 환경 설정 JDK 칸을 여는 버튼이 있는 알림을 띄운다', async () => {
    initResult = async () => ({ ok: false, code: 'noJdk', detail: '' })
    await initPlay()
    expect(usePlayStore.getState().run).toBeNull()
    const notice = useNoticeStore.getState().notices.at(-1)!
    expect(notice).toMatchObject({ level: 'error', key: 'playNoJdk', action: 'openJdkPreferences' })
    expect(usePlayStore.getState().entries.at(-1)).toMatchObject({
      type: 'initFailed',
      notice: 'playNoJdk'
    })
    runNoticeAction(notice.id)
    expect(usePreferencesStore.getState()).toEqual({ open: true, target: 'jdk' })
    expect(useNoticeStore.getState().notices).toEqual([])
  })

  it('Android SDK·플랫폼이 없으면 환경 설정의 Android SDK 칸을 여는 버튼이 있는 알림을 띄운다', async () => {
    for (const [code, key, detail] of [
      ['noAndroidSdk', 'playNoAndroidSdk', ''],
      ['noAndroidPlatform', 'playNoAndroidPlatform', 'android-30']
    ] as const) {
      usePreferencesStore.setState({ open: false, target: null })
      initResult = async () => ({ ok: false, code, detail })
      await initPlay()
      expect(usePlayStore.getState().run).toBeNull()
      const notice = useNoticeStore.getState().notices.at(-1)!
      expect(notice).toMatchObject({
        level: 'error',
        key,
        params: { detail },
        action: 'openAndroidSdkPreferences'
      })
      runNoticeAction(notice.id)
      expect(usePreferencesStore.getState()).toEqual({ open: true, target: 'androidSdk' })
    }
    // 라이브러리 받기를 취소한 것(받기 진행 알림을 보인 뒤)은 행동 버튼이 없는 경고다
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    handlePlayEvent(
      event({ type: 'libraryProgress', phase: 'downloading', done: 0, total: 2, bytes: 0 })
    )
    stopPlay()
    pending.resolve({ ok: false, code: 'cancelled', detail: '' })
    await settle()
    const cancelled = useNoticeStore.getState().notices.at(-1)!
    expect(cancelled).toMatchObject({ level: 'warning', key: 'playCancelled' })
    expect(cancelled.action).toBeUndefined()
  })

  it('다시 실패하면 이전 알림을 바꾸고, missing이면 목록을 다시 읽는다', async () => {
    initResult = async () => ({ ok: false, code: 'noSidecar', detail: 'no sidecar.json' })
    await initPlay()
    initResult = async () => ({ ok: false, code: 'missing', detail: 'gone' })
    api.listOpModes.mockClear()
    await initPlay()
    expect(useNoticeStore.getState().notices.map((notice) => notice.key)).toEqual(['playMissing'])
    expect(api.listOpModes).toHaveBeenCalled()
  })

  it('IPC가 던지면(메인 처리기 없음) 실행을 지우고 알린다', async () => {
    initResult = async () => {
      throw new Error("Error invoking remote method 'play:init': Error: No handler registered")
    }
    await initPlay()
    expect(usePlayStore.getState().run).toBeNull()
    expect(useNoticeStore.getState().notices.at(-1)).toMatchObject({
      key: 'playInitFailed',
      params: { detail: 'No handler registered' }
    })
  })
})

describe('일시 정지·한 단계', () => {
  it('실행 전에 켜 둔 일시 정지는 INIT을 받은 뒤 보낸다', async () => {
    togglePause()
    expect(commands).toEqual([])
    await initPlay()
    expect(commands).toEqual([{ type: 'pause', paused: true }])
  })

  it('응답 전에 메인이 보낸 처음 status(일시 정지 아님)가 켜 둔 일시 정지를 지우지 않는다', async () => {
    togglePause()
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    handlePlayEvent(
      event({
        type: 'status',
        tNanos: 0,
        paused: false,
        speed: 1,
        realtime: 0,
        startedNanos: null
      })
    )
    expect(usePlayStore.getState().paused).toBe(true)
    pending.resolve({ ok: true })
    await settle()
    expect(commands).toEqual([{ type: 'pause', paused: true }])
  })

  it('응답을 기다리는 동안 바꾼 속도는 받은 뒤 보낸다', async () => {
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    expect(lastRequest().settings.speed).toBe(1)
    setPlaySpeed(4)
    expect(commands).toEqual([])
    expect(usePlayStore.getState().run!.status.speed).toBe(4)
    pending.resolve({ ok: true })
    await settle()
    expect(commands).toEqual([{ type: 'speed', speed: 4 }])
  })

  it('한 단계는 일시 정지 중에만 보낸다', async () => {
    await initPlay()
    handlePlayEvent(event({ type: 'phase', phase: 'running' }))
    stepPlay()
    expect(commands).toEqual([])
    togglePause()
    stepPlay()
    expect(commands).toEqual([{ type: 'pause', paused: true }, { type: 'step' }])
  })
})

describe('끝난 뒤와 프로젝트 바꾸기', () => {
  it('Autonomous가 끝나면 preselectTeleOp의 TeleOp을 고른다', async () => {
    selectOpMode(AUTO.className)
    await initPlay()
    handlePlayEvent(
      event({
        type: 'finished',
        tNanos: 30_000_000_000,
        reason: 'stopped',
        detail: '',
        preselectTeleOp: 'Drive'
      })
    )
    expect(usePlayStore.getState().selectedClass).toBe(DRIVE.className)
  })

  it('다른 프로젝트를 연 뒤 끝난 Autonomous는 새 프로젝트의 TeleOp을 고르지 않는다', async () => {
    selectOpMode(AUTO.className)
    await initPlay()
    useProjectStore.setState({ root: '/other', session: useProjectStore.getState().session + 1 })
    await settle()
    expect(usePlayStore.getState().opModeList.root).toBe('/other')
    handlePlayEvent(
      event({
        type: 'finished',
        tNanos: 1,
        reason: 'stopped',
        detail: '',
        preselectTeleOp: 'Drive'
      })
    )
    expect(usePlayStore.getState().selectedClass).toBeNull()
    // 그 실행(텔레메트리·장치·시간)은 지운다
    expect(usePlayStore.getState().run).toBeNull()
  })

  it('끝난 실행은 다른 프로젝트를 열 때 지우고, Console은 남긴다', async () => {
    await initPlay()
    handlePlayEvent(
      event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    expect(usePlayStore.getState().run).not.toBeNull()
    const entries = usePlayStore.getState().entries
    useProjectStore.setState({ root: '/other', session: useProjectStore.getState().session + 1 })
    expect(usePlayStore.getState().run).toBeNull()
    expect(usePlayStore.getState().entries).toBe(entries)
  })

  it('다른 프로젝트를 열면 지금 실행에 STOP을 보내고 그 프로젝트의 목록을 읽는다', async () => {
    await initPlay()
    api.listOpModes.mockClear()
    useProjectStore.setState({ root: '/other', session: useProjectStore.getState().session + 1 })
    expect(commands).toEqual([{ type: 'stop' }])
    expect(usePlayStore.getState().selectedClass).toBeNull()
    await settle()
    expect(api.listOpModes).toHaveBeenCalledWith('/other')
  })

  it('INIT을 준비하는 중에 다른 프로젝트를 열면 그 INIT을 멈추고, 새 프로젝트에 받기 취소 경고를 띄우지 않는다', async () => {
    const pending = deferred<PlayInitResult>()
    initResult = () => pending.promise
    void initPlay()
    await settle()
    useProjectStore.setState({ root: '/other', session: useProjectStore.getState().session + 1 })
    expect(commands).toEqual([{ type: 'stop' }])
    pending.resolve({ ok: false, code: 'cancelled', detail: '' })
    await settle()
    expect(useNoticeStore.getState().notices).toEqual([])
    // 다른 프로젝트를 연 뒤 끝난 실행처럼 실행은 지우고 Console에는 끝난 줄을 남긴다
    expect(usePlayStore.getState().run).toBeNull()
    expect(usePlayStore.getState().entries.at(-1)).toMatchObject({
      type: 'finished',
      reason: 'stopped',
      level: 'info'
    })
  })

  it('창을 닫거나 새로 고치면 STOP', async () => {
    await initPlay()
    for (const listener of listeners.get('beforeunload') ?? []) listener()
    expect(commands).toEqual([{ type: 'stop' }])
  })

  it('PlayEvent 구독은 메인 이벤트를 스토어에 넣는다', async () => {
    await initPlay()
    playEventListener!(event({ type: 'phase', phase: 'compiling' }))
    expect(usePlayStore.getState().run!.phase).toBe('compiling')
  })
})

describe('OpMode 목록 읽기', () => {
  it('늦게 온 이전 결과는 버리고, 실패하면 같은 프로젝트의 이전 목록을 둔다', async () => {
    const slow = deferred<ListOpModesResult>()
    listResult = () => slow.promise
    const first = refreshOpModes()
    listResult = async () => ({ ...LIST, opModes: [DRIVE] })
    await refreshOpModes()
    slow.resolve(LIST)
    await first
    expect(usePlayStore.getState().opModeList.opModes).toEqual([DRIVE])

    listResult = async () => ({ ok: false, code: 'notAllowed', detail: 'nope' })
    await refreshOpModes()
    expect(usePlayStore.getState().opModeList).toMatchObject({
      status: 'failed',
      detail: 'nope',
      opModes: [DRIVE]
    })
  })

  it('정렬해서 두고(TeleOp 먼저), 프로젝트가 없으면 비운다', async () => {
    await refreshOpModes()
    expect(usePlayStore.getState().opModeList.opModes).toEqual([DRIVE, AUTO])
    useProjectStore.setState({ root: null })
    await refreshOpModes()
    expect(usePlayStore.getState().opModeList).toEqual(EMPTY_OPMODE_LIST)
  })

  it('실행 중에는 OpMode를 바꾸지 않는다', async () => {
    await initPlay()
    selectOpMode(AUTO.className)
    expect(usePlayStore.getState().selectedClass).toBe(DRIVE.className)
  })
})

describe('시뮬레이터 자세·잔상·키보드 게임패드', () => {
  const fire = (type: string, payload: object): void => {
    for (const listener of listeners.get(type) ?? [])
      (listener as (event: unknown) => void)({ ...payload, preventDefault: () => {} })
  }
  const keyEvent = (code: string): object => ({
    code,
    key: code,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.stubGlobal('window', {
      api,
      addEventListener: (type: string, listener: () => void) =>
        listeners.set(type, [...(listeners.get(type) ?? []), listener])
    })
    useKeyboardPadStore.setState({ focused: false })
  })

  it('자세를 받고, 끝나면 잔상으로 남고, 다음 INIT에 지운다', async () => {
    await initPlay()
    expect(usePlayStore.getState().run!.robotId).toBe('bot')
    handlePlayEvent(
      event({ type: 'pose', tNanos: 5_000_000, x: 0.4, y: -0.1, yaw: 0.2, blocked: false })
    )
    expect(usePlayStore.getState().simPose).toMatchObject({ robotId: 'bot', x: 0.4 })
    handlePlayEvent(
      event({ type: 'finished', tNanos: 6, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    expect(usePlayStore.getState().simPose).toBeNull()
    expect(usePlayStore.getState().ghostPose).toEqual({ robotId: 'bot', x: 0.4, y: -0.1, yaw: 0.2 })
    // 씬 문서는 바뀌지 않는다
    expect(useSceneStore.getState().objects).toBe(SCENE)
    await initPlay()
    expect(usePlayStore.getState().ghostPose).toBeNull()
  })

  it('프로젝트를 열면 잔상을 지운다', async () => {
    usePlayStore.setState({ ghostPose: { robotId: 'bot', x: 1, y: 1, yaw: 0 } })
    useProjectStore.setState({ session: useProjectStore.getState().session + 1 })
    expect(usePlayStore.getState().ghostPose).toBeNull()
  })

  // 6b: HIVE 잔상 각·횟수(ghostGame.hives)와 HIVE 끝 상태(lastRunElements.hives)는 공과 같은 수명이다(INIT은 잔상만, 프로젝트를
  // 열면 둘 다 지운다)
  it('HIVE 잔상은 다음 INIT에, HIVE 끝 상태는 프로젝트를 열 때 지운다', async () => {
    const ghostGame = { kinds: [], poses: [], flags: [], hives: [5236, 5236], hiveTips: [1, 0] }
    const lastRunElements = {
      runId: 'old',
      robotId: 'bot',
      tNanos: 0,
      states: [],
      hives: [{ angle: Math.PI / 6, angularVelocity: 0, asleep: true, tips: 1 }]
    }
    usePlayStore.setState({ ghostGame, lastRunElements })
    await initPlay()
    expect(usePlayStore.getState().ghostGame).toBeNull()
    expect(usePlayStore.getState().lastRunElements).toBe(lastRunElements)
    usePlayStore.setState({ ghostGame })
    useProjectStore.setState({ session: useProjectStore.getState().session + 1 })
    expect(usePlayStore.getState().ghostGame).toBeNull()
    expect(usePlayStore.getState().lastRunElements).toBeNull()
  })

  it('실행 중 같은 프로젝트를 다시 열면 그 실행을 새 씬과 떼어 놓는다(자세·잠금·잔상 없음)', async () => {
    await initPlay()
    handlePlayEvent(event({ type: 'pose', tNanos: 1, x: 0.4, y: 0, yaw: 0, blocked: false }))
    expect(usePlayStore.getState().simPose).not.toBeNull()
    useProjectStore.setState({ session: useProjectStore.getState().session + 1 })
    expect(commands).toContainEqual({ type: 'stop' })
    expect(usePlayStore.getState().run!.robotId).toBeNull()
    expect(usePlayStore.getState().simPose).toBeNull()
    // STOP 뒤 끝날 때까지 온 자세와 끝은 잔상을 남기지 않는다
    handlePlayEvent(event({ type: 'pose', tNanos: 2, x: 0.5, y: 0, yaw: 0, blocked: false }))
    expect(usePlayStore.getState().simPose).toBeNull()
    handlePlayEvent(
      event({ type: 'finished', tNanos: 3, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    expect(usePlayStore.getState().ghostPose).toBeNull()
  })

  it('START하면 씬 뷰에 포커스를 준다(Unity Play Focused)', async () => {
    const focus = vi.fn()
    await initPlay()
    handlePlayEvent(event({ type: 'phase', phase: 'init' }))
    vi.stubGlobal('document', {
      querySelector: (selector: string) => (selector === '[data-scene-view]' ? { focus } : null)
    })
    startPlay()
    expect(commands).toContainEqual({ type: 'start' })
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })

  it('씬 뷰에 포커스가 있으면 키보드가 gamepad1이 되고, 실행이 끝나면 뗀 상태를 보낸다', async () => {
    vi.useFakeTimers()
    await initPlay()
    expect(useKeyboardPadStore.getState().slot).toBe(0)
    expect(usePlayStore.getState().gamepads[0]).toMatchObject({ keyboard: true })
    // 포커스가 없으면 받지 않는다
    fire('keydown', keyEvent('KeyW'))
    vi.advanceTimersByTime(20)
    expect(gamepads).toHaveLength(1)
    useKeyboardPadStore.setState({ focused: true })
    fire('keydown', keyEvent('KeyW'))
    vi.advanceTimersByTime(20)
    expect(gamepads.at(-1)).toEqual([{ ...emptyGamepadState(), left_stick_y: -1 }, null])
    handlePlayEvent(
      event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    expect(gamepads.at(-1)).toEqual([emptyGamepadState(), null])
    expect(useKeyboardPadStore.getState().slot).toBeNull()
    expect(usePlayStore.getState().gamepads).toEqual([null, null])
  })

  it('씬 뷰에서 포커스가 나가거나 창이 포커스를 잃으면 다음 읽기를 기다리지 않고 뗀 상태를 보낸다', async () => {
    vi.useFakeTimers()
    await initPlay()
    const sceneView = { hasAttribute: (name: string) => name === SCENE_VIEW_ATTRIBUTE }
    const pressW = (): void => {
      fire('focusin', { target: sceneView })
      fire('keydown', keyEvent('KeyW'))
      vi.advanceTimersByTime(20)
      expect(gamepads.at(-1)).toEqual([{ ...emptyGamepadState(), left_stick_y: -1 }, null])
    }
    // 창을 내리면 interval이 1초에 한 번으로 늦어진다: 타이머를 진행하지 않아도 보내야 한다
    pressW()
    fire('focusout', { target: sceneView })
    expect(gamepads.at(-1)).toEqual([emptyGamepadState(), null])
    pressW()
    fire('blur', {})
    expect(gamepads.at(-1)).toEqual([emptyGamepadState(), null])
    const sent = gamepads.length
    // 뗄 키가 없으면 보내지 않는다
    fire('blur', {})
    expect(gamepads).toHaveLength(sent)
  })

  it('게임패드 back(Backspace)을 누른 채 실행이 끝나도 반복 입력이 편집기의 Delete가 되지 않는다', async () => {
    await initPlay()
    useKeyboardPadStore.setState({ focused: true })
    const backspace = keyEvent('Backspace') as Parameters<typeof shortcutCommand>[0]
    const repeat = { ...backspace, repeat: true }
    fire('keydown', backspace)
    handlePlayEvent(
      event({ type: 'finished', tNanos: 1, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    // EditorLayout의 단축키 리스너와 같은 판단
    const shortcut = (): ReturnType<typeof shortcutCommand> =>
      shortcutCommand(repeat, {
        blocked: false,
        handlesOwnKeys: false,
        pendingTextEdit: false,
        dragging: false,
        keyboardGamepad: isKeyboardPadInput(repeat)
      })
    expect(isKeyboardPadInput(repeat)).toBe(true)
    expect(shortcut().command).toBeNull()
    // 떼면 다시 편집기의 키다(Delete를 누르고 있으면 반복해 지운다)
    fire('keyup', backspace)
    expect(isKeyboardPadInput(repeat)).toBe(false)
    expect(shortcut().command).toBe('delete')
  })
})

describe('등록기(@OpModeRegistrar) OpMode', () => {
  const TUNING = 'org.firstinspires.ftc.teamcode.tuning.TuningOpModes'
  const TUNING_PATH = `${P}tuning/TuningOpModes.java`
  const registered = (name: string, flavor: OpModeInfo['flavor'] = 'TeleOp'): OpModeInfo => ({
    className: `com.acmerobotics.roadrunner.ftc.${name.replace(/\s/g, '')}`,
    path: TUNING_PATH,
    line: 40,
    flavor,
    name,
    group: 'tuning',
    preselectTeleOp: '',
    registered: { registrar: TUNING }
  })
  const RAMP = registered('ForwardRampLogger')
  const WITH_REGISTRARS: ListOpModesResult = {
    ...LIST,
    registrars: [{ className: TUNING, path: TUNING_PATH, line: 39 }]
  }

  beforeEach(() => {
    listResult = async () => WITH_REGISTRARS
    registeredResult = async () => ({
      ok: true,
      opModes: [RAMP],
      replaced: [],
      diagnostics: [],
      errors: []
    })
  })

  it('등록기가 있을 때만 읽고, 등록 OpMode를 같은 목록에 넣는다', async () => {
    listResult = async () => LIST
    await refreshOpModes()
    expect(api.listRegisteredOpModes).not.toHaveBeenCalled()

    listResult = async () => WITH_REGISTRARS
    await refreshOpModes()
    expect(api.listRegisteredOpModes).toHaveBeenCalledWith('/p')
    const list = usePlayStore.getState().opModeList
    expect(list.registered).toEqual({
      status: 'ready',
      opModes: [RAMP],
      replaced: [],
      problem: null,
      needsConsent: false
    })
    expect(listedOpModes(list)).toEqual([DRIVE, RAMP, AUTO])
  })

  it('고르는 키는 registered:이름이고, INIT은 등록기 클래스·소스와 DS 이름을 보낸다', async () => {
    await refreshOpModes()
    selectOpMode(opModeKey(RAMP))
    expect(usePlayStore.getState().selectedClass).toBe('registered:ForwardRampLogger')
    expect(initBlock({ root: '/p', busy: false }, usePlayStore.getState())).toBeNull()
    await initPlay()
    expect(lastRequest().opMode).toEqual({
      className: TUNING,
      path: TUNING_PATH,
      flavor: 'TeleOp',
      registeredName: 'ForwardRampLogger'
    })
    expect(usePlayStore.getState().run!.opMode).toBe(RAMP)
  })

  it('예전에 기억한 클래스 이름은 annotated OpMode에 그대로 맞는다', async () => {
    await refreshOpModes()
    selectOpMode(DRIVE.className)
    await initPlay()
    expect(lastRequest().opMode).toEqual({
      className: DRIVE.className,
      path: DRIVE.path,
      flavor: 'TeleOp'
    })
  })

  it('읽는 동안 다시 부르면 하나만 돌고, 끝난 뒤 한 번 더 읽는다', async () => {
    const slow = deferred<ListRegisteredResult>()
    registeredResult = () => slow.promise
    const first = refreshRegisteredOpModes('/p')
    usePlayStore.setState({
      opModeList: { ...usePlayStore.getState().opModeList, registrars: WITH_REGISTRARS.registrars }
    })
    const second = refreshRegisteredOpModes('/p')
    const third = refreshRegisteredOpModes('/p')
    expect(second).toBe(first)
    expect(third).toBe(first)
    expect(api.listRegisteredOpModes).toHaveBeenCalledTimes(1)
    registeredResult = async () => ({
      ok: true,
      opModes: [RAMP],
      replaced: [],
      diagnostics: [],
      errors: []
    })
    slow.resolve({ ok: true, opModes: [], replaced: [], diagnostics: [], errors: [] })
    await first
    expect(api.listRegisteredOpModes).toHaveBeenCalledTimes(2)
    expect(usePlayStore.getState().opModeList.registered.opModes).toEqual([RAMP])
  })

  it('읽지 못하면 이전 등록 OpMode를 두고 한 줄로 알리며, Console에는 같은 문제를 한 번만 남긴다', async () => {
    await refreshOpModes()
    registeredResult = async () => ({ ok: false, code: 'noJdk', detail: 'no java' })
    await refreshOpModes()
    await refreshOpModes()
    const list = usePlayStore.getState().opModeList
    expect(list.registered).toEqual({
      status: 'failed',
      opModes: [RAMP],
      replaced: [],
      problem: { kind: 'failed', code: 'noJdk', detail: 'no java' },
      needsConsent: false
    })
    const notices = usePlayStore
      .getState()
      .entries.filter((entry) => entry.type === 'registeredFailed')
    expect(notices).toHaveLength(1)
    // 이유는 번역하지 않은 코드로 두고 그릴 때 번역한다(언어를 바꾸면 따라 바뀜)
    expect(notices[0]).toMatchObject({ level: 'error', code: 'noJdk', detail: 'no java' })
  })

  it('컴파일 오류·던진 등록기는 목록 아래 한 줄과 Console(진단은 그 줄을 연다)로 알린다', async () => {
    registeredResult = async () => ({
      ok: true,
      opModes: [],
      replaced: [],
      diagnostics: [
        {
          kind: 'error',
          file: 'TuningOpModes.java',
          path: TUNING_PATH,
          line: 12,
          column: 3,
          message: 'cannot find symbol',
          code: 'compiler.err.cant.resolve',
          hint: null
        }
      ],
      errors: []
    })
    await refreshOpModes()
    expect(usePlayStore.getState().opModeList.registered.problem).toEqual({
      kind: 'compile',
      errors: 1
    })
    const entries = usePlayStore.getState().entries
    expect(entries.map((entry) => entry.type)).toEqual(['notice', 'diagnostic'])
    expect(entries[1].root).toBe('/p')

    registeredResult = async () => ({
      ok: true,
      opModes: [RAMP],
      replaced: [],
      diagnostics: [],
      errors: [{ registrar: TUNING, message: 'java.lang.IllegalStateException: boom' }]
    })
    await refreshOpModes()
    expect(usePlayStore.getState().opModeList.registered.problem).toEqual({
      kind: 'registrar',
      registrars: [TUNING]
    })
    expect(usePlayStore.getState().entries.at(-1)).toMatchObject({
      type: 'error',
      kind: 'registrar',
      message: `${TUNING}: java.lang.IllegalStateException: boom`
    })
  })

  describe('코드 실행 동의(needsConsent)', () => {
    const NEEDS_CONSENT: ListRegisteredResult = { ok: false, code: 'needsConsent', detail: '' }
    const answerDialog = async (id: string): Promise<void> => {
      await settle()
      const request = useDialogStore.getState().request
      expect(request).not.toBeNull()
      useDialogStore.getState().answer(id)
      await settle()
    }

    beforeEach(() => {
      registeredResult = async () => NEEDS_CONSENT
      useProjectStore.setState({ name: 'FtcRobotController' })
    })

    it('믿기 전에는 오류·Console 없이 읽기 줄만 보이고, 다시 읽어도 읽는 중으로 깜박이지 않는다', async () => {
      await refreshOpModes()
      let list = usePlayStore.getState().opModeList
      expect(list.registered).toEqual({
        status: 'ready',
        opModes: [],
        replaced: [],
        problem: null,
        needsConsent: true
      })
      expect(showsRegisteredConsent(list)).toBe(true)
      expect(usePlayStore.getState().entries).toEqual([])
      // annotated OpMode는 그대로 고를 수 있다
      expect(listedOpModes(list)).toEqual([DRIVE, AUTO])

      const slow = deferred<ListRegisteredResult>()
      registeredResult = () => slow.promise
      const again = refreshOpModes()
      await settle()
      list = usePlayStore.getState().opModeList
      expect(list.registered.status).toBe('ready')
      expect(showsRegisteredConsent(list)).toBe(true)
      slow.resolve(NEEDS_CONSENT)
      await again
      expect(showsRegisteredConsent(usePlayStore.getState().opModeList)).toBe(true)
      expect(api.grantCodeTrust).not.toHaveBeenCalled()
      expect(useDialogStore.getState().request).toBeNull()
    })

    it('읽기 줄을 고르면 앱 안 대화상자로 묻고, [실행하고 기억]이면 메인에 기억시킨 뒤 다시 읽는다', async () => {
      await refreshOpModes()
      api.listRegisteredOpModes.mockClear()
      const t = vi.spyOn(i18n, 't')
      const done = confirmRegisteredConsent()
      await settle()
      const request = useDialogStore.getState().request!
      // 문구(번역)에 프로젝트 이름을 넣고, [실행하고 기억]이 주 버튼, Esc는 취소
      expect(t).toHaveBeenCalledWith('play.codeTrust.message', { project: 'FtcRobotController' })
      expect(t).toHaveBeenCalledWith('play.codeTrust.confirm')
      t.mockRestore()
      expect(request.buttons.map((button) => [button.id, button.primary === true])).toEqual([
        ['run', true],
        ['cancel', false]
      ])
      expect(request.cancelId).toBe('cancel')
      expect(api.grantCodeTrust).not.toHaveBeenCalled()

      registeredResult = async () => ({
        ok: true,
        opModes: [RAMP],
        replaced: [],
        diagnostics: [],
        errors: []
      })
      await answerDialog('run')
      await done
      expect(api.grantCodeTrust).toHaveBeenCalledWith('/p')
      expect(api.listRegisteredOpModes).toHaveBeenCalledTimes(1)
      const list = usePlayStore.getState().opModeList
      expect(list.registered).toMatchObject({ status: 'ready', needsConsent: false })
      expect(listedOpModes(list)).toEqual([DRIVE, RAMP, AUTO])
      expect(showsRegisteredConsent(list)).toBe(false)
    })

    it('[취소]면 기억하지도 읽지도 않고 줄을 둔다', async () => {
      await refreshOpModes()
      api.listRegisteredOpModes.mockClear()
      const done = confirmRegisteredConsent()
      await answerDialog('cancel')
      await done
      expect(api.grantCodeTrust).not.toHaveBeenCalled()
      expect(api.listRegisteredOpModes).not.toHaveBeenCalled()
      expect(showsRegisteredConsent(usePlayStore.getState().opModeList)).toBe(true)
    })

    it('묻는 사이 다른 프로젝트를 열었으면 기억하지 않는다', async () => {
      await refreshOpModes()
      const done = confirmRegisteredConsent()
      await settle()
      useProjectStore.setState({ session: useProjectStore.getState().session + 1 })
      await answerDialog('run')
      await done
      expect(api.grantCodeTrust).not.toHaveBeenCalled()
    })

    it('기억하지 못하면 줄을 두고 이유를 목록 아래와 Console에 알린다', async () => {
      await refreshOpModes()
      grantResult = async () => ({ ok: false, code: 'failed', detail: 'gone' })
      const done = confirmRegisteredConsent()
      await answerDialog('run')
      await done
      const list = usePlayStore.getState().opModeList
      expect(list.registered).toMatchObject({
        status: 'failed',
        needsConsent: true,
        problem: { kind: 'failed', code: 'failed', detail: 'gone' }
      })
      expect(showsRegisteredConsent(list)).toBe(true)
      expect(usePlayStore.getState().entries.at(-1)).toMatchObject({
        type: 'registeredFailed',
        code: 'failed',
        detail: 'gone'
      })
    })

    it('기다리는 줄이 없으면(믿은 프로젝트·등록기 없음) 묻지 않는다', async () => {
      registeredResult = async () => ({
        ok: true,
        opModes: [RAMP],
        replaced: [],
        diagnostics: [],
        errors: []
      })
      await refreshOpModes()
      await confirmRegisteredConsent()
      expect(useDialogStore.getState().request).toBeNull()
      expect(api.grantCodeTrust).not.toHaveBeenCalled()
    })

    it('INIT을 받으면(메인이 그 프로젝트를 믿는다) 기다리던 등록기 목록을 다시 읽는다', async () => {
      await refreshOpModes()
      selectOpMode(DRIVE.className)
      api.listRegisteredOpModes.mockClear()
      registeredResult = async () => ({
        ok: true,
        opModes: [RAMP],
        replaced: [],
        diagnostics: [],
        errors: []
      })
      await initPlay()
      await settle()
      expect(api.grantCodeTrust).not.toHaveBeenCalled()
      expect(api.listRegisteredOpModes).toHaveBeenCalledTimes(1)
      expect(listedOpModes(usePlayStore.getState().opModeList)).toEqual([DRIVE, RAMP, AUTO])
    })
  })

  it('같은 프로젝트를 다시 연 뒤 온 이전 결과는 버리고 새로 읽는다', async () => {
    const slow = deferred<ListRegisteredResult>()
    registeredResult = () => slow.promise
    const done = refreshOpModes()
    await settle()
    // 다시 열면 목록을 다시 읽는다(읽는 중인 등록기 목록은 끝난 뒤 한 번 더)
    registeredResult = async () => ({
      ok: true,
      opModes: [],
      replaced: [],
      diagnostics: [],
      errors: []
    })
    useProjectStore.setState({ session: useProjectStore.getState().session + 1 })
    slow.resolve({ ok: true, opModes: [RAMP], replaced: [], diagnostics: [], errors: [] })
    await done
    await settle()
    expect(api.listRegisteredOpModes).toHaveBeenCalledTimes(2)
    expect(usePlayStore.getState().opModeList.registered).toMatchObject({
      status: 'ready',
      opModes: []
    })
  })
})

describe('FTC Dashboard 상태', () => {
  const TREE: DashConfigNode = {
    kind: 'custom',
    children: [
      {
        name: 'Lift',
        node: {
          kind: 'custom',
          children: [
            {
              name: 'kP',
              node: {
                kind: 'value',
                type: 'double',
                value: '0.5',
                enumValues: [],
                source: { declaringClass: 'org.firstinspires.ftc.teamcode.Lift', field: 'kP' }
              }
            }
          ]
        }
      }
    ]
  }
  const OPS = [{ type: 'circle' as const, x: 0, y: 0, radius: 9, stroke: true }]

  it('Config 탭 값은 INIT·실행 중에만 보내고, 새 트리를 받을 때까지 보낸 값을 둔다', async () => {
    await initPlay()
    handlePlayEvent(event({ type: 'phase', phase: 'init' }))
    handlePlayEvent(event({ type: 'dashConfig', tNanos: 0, root: TREE }))
    sendDashConfig(['Lift', 'kP'], '0.75')
    expect(commands).toContainEqual({ type: 'config', path: ['Lift', 'kP'], value: '0.75' })
    expect(usePlayStore.getState().dashConfig!.pending).toEqual({ '["Lift","kP"]': '0.75' })
    handlePlayEvent(event({ type: 'dashConfig', tNanos: 5, root: TREE }))
    expect(usePlayStore.getState().dashConfig!.pending).toEqual({})

    // 메인이 버릴 명령(너무 긴 글자)은 보내지 않고 보낸 값으로도 두지 않는다
    commands.length = 0
    sendDashConfig(['Lift', 'kP'], 'x'.repeat(MAX_DASH_TEXT + 1))
    expect(commands).toEqual([])
    expect(usePlayStore.getState().dashConfig!.pending).toEqual({})

    stopPlay()
    commands.length = 0
    sendDashConfig(['Lift', 'kP'], '0.9')
    expect(commands).toEqual([])
  })

  it('INIT은 이전 실행의 Dashboard 텔레메트리·오버레이·설정을 지운다', async () => {
    await initPlay()
    handlePlayEvent(
      event({ type: 'dash', tNanos: 1, cleared: false, data: [['x', '1']], log: null, ops: OPS })
    )
    handlePlayEvent(event({ type: 'dashConfig', tNanos: 1, root: TREE }))
    handlePlayEvent(
      event({ type: 'finished', tNanos: 2, reason: 'stopped', detail: '', preselectTeleOp: '' })
    )
    // 끝나도 다음 INIT까지 남는다
    expect(usePlayStore.getState().dashOverlay).not.toBeNull()
    expect(usePlayStore.getState().dashConfig).not.toBeNull()
    await initPlay()
    expect(usePlayStore.getState()).toMatchObject({
      dash: null,
      dashOverlay: null,
      dashConfig: null
    })
  })

  it('프로젝트를 열면 오버레이·설정을 지우고, 아직 도는 실행의 것은 더 받지 않는다', async () => {
    await initPlay()
    handlePlayEvent(
      event({ type: 'dash', tNanos: 1, cleared: false, data: [], log: null, ops: OPS })
    )
    useProjectStore.setState({ session: useProjectStore.getState().session + 1 })
    expect(usePlayStore.getState().dashOverlay).toBeNull()
    expect(usePlayStore.getState().run!.detached).toBe(true)
    handlePlayEvent(
      event({ type: 'dash', tNanos: 2, cleared: false, data: [['y', '2']], log: null, ops: OPS })
    )
    handlePlayEvent(event({ type: 'dashConfig', tNanos: 2, root: TREE }))
    expect(usePlayStore.getState().dashOverlay).toBeNull()
    expect(usePlayStore.getState().dashConfig).toBeNull()
  })
})

// 6d-1(spec-6d1 §6): INIT이 경기 관측기 설정을 요청에 싣고, 경기 조각을 새 실행의 빈 조각으로 바꾼다
describe('INIT의 경기 관측기(6d-1)', () => {
  afterEach(() => {
    vi.mocked(seasonHasScoring).mockReset()
  })

  const scoringSeason = (): void => {
    useSceneStore.setState({ objects: SCENE, field: { season: 'biobuzz' } })
    vi.mocked(seasonHasScoring).mockReturnValue(true)
  }

  it('득점표가 있는 시즌에서 로봇이 있으면 기본 설정(빨강·점수 켬·자동 정지 끔)을 요청에 싣는다', async () => {
    scoringSeason()
    await initPlay()
    expect(lastRequest().world).not.toBeNull()
    expect(lastRequest().match).toEqual({
      alliance: 'red',
      scoring: true,
      stopTeleopAtEnd: false
    })
    expect(vi.mocked(seasonHasScoring)).toHaveBeenCalledWith('biobuzz')
  })

  it('개인 설정(얼라이언스·점수·자동 정지)을 그대로 싣고, 그 실행의 조각이 같은 값을 기억한다', async () => {
    scoringSeason()
    usePlayStore
      .getState()
      .updateSettings({ alliance: 'blue', matchScore: false, autoStopTeleop: true })
    await initPlay()
    const expected = { alliance: 'blue', scoring: false, stopTeleopAtEnd: true } as const
    expect(lastRequest().match).toEqual(expected)
    const state = usePlayStore.getState()
    expect(state.match).toEqual(
      initialMatch({
        runId: state.run!.runId,
        season: 'biobuzz',
        request: expected,
        flavor: 'TeleOp'
      })
    )
  })

  it("득점표가 없는 시즌('none')이면 키 자체가 없다(예전 요청과 같은 바이트)", async () => {
    useSceneStore.setState({ objects: SCENE, field: { season: 'none' } })
    vi.mocked(seasonHasScoring).mockReturnValue(false)
    await initPlay()
    expect(lastRequest().world).not.toBeNull()
    expect('match' in lastRequest()).toBe(false)
    expect(usePlayStore.getState().match).toMatchObject({
      runId: usePlayStore.getState().run!.runId,
      season: 'none',
      request: null
    })
  })

  it('하드웨어가 있는 로봇이 없어 세계 설명이 없으면 득점표가 있는 시즌에서도 키가 없다', async () => {
    scoringSeason()
    useSceneStore.setState({ objects: { bot: { ...SCENE.bot } } })
    await initPlay()
    expect(lastRequest().world).toBeNull()
    expect('match' in lastRequest()).toBe(false)
    expect(usePlayStore.getState().match.request).toBeNull()
  })

  it('실제 시즌 데이터: BIOBUZZ에 득점표가 있을 때만 키가 있다', async () => {
    useSceneStore.setState({ objects: SCENE, field: { season: 'biobuzz' } })
    await initPlay()
    expect('match' in lastRequest()).toBe(resolveSeason('biobuzz').scoring != null)
  })

  it('경기 설정은 공유 다섯 키 settings로 가지 않는다', async () => {
    scoringSeason()
    usePlayStore.getState().updateSettings({ alliance: 'blue', autoStopTeleop: true })
    await initPlay()
    const settings = lastRequest().settings as Record<string, unknown>
    expect(Object.keys(settings).sort()).toEqual(
      Object.keys(runSettings(usePlayStore.getState().settings)).sort()
    )
    for (const key of ['alliance', 'matchScore', 'autoStopTeleop'])
      expect(settings).not.toHaveProperty(key)
  })

  it('경기 요소(공) 설정은 요청의 경기 설정과 관계없다', async () => {
    scoringSeason()
    usePlayStore.getState().updateSettings({ gameElements: false })
    await initPlay()
    expect(lastRequest().match).toMatchObject({ scoring: true })
  })

  it('Autonomous OpMode면 조각이 flavor를 기억한다', async () => {
    scoringSeason()
    selectOpMode(AUTO.className)
    await initPlay()
    expect(usePlayStore.getState().match.flavor).toBe('Autonomous')
  })

  it('이전 실행의 점수·사건은 다음 INIT에 새 실행의 빈 조각으로 바뀐다', async () => {
    scoringSeason()
    usePlayStore.setState({
      match: {
        ...initialMatch({ runId: 'old', season: 'biobuzz', request: null, flavor: 'TeleOp' }),
        clock: clockAt('ended', 150),
        score: scoreOf({ total: 40 }),
        events: [tipEvent()],
        final: true
      }
    })
    await initPlay()
    const state = usePlayStore.getState()
    expect(state.match.runId).toBe(state.run!.runId)
    expect(state.match.runId).not.toBe('old')
    expect(state.match).toMatchObject({ clock: null, score: null, events: [], final: false })
  })

  it('끝난 실행의 경기 조각은 같은 프로젝트에서 다음 INIT까지 남는다', async () => {
    scoringSeason()
    await initPlay()
    const runId = usePlayStore.getState().run!.runId
    handlePlayEvent(
      event({
        type: 'match',
        tNanos: 100_000_000_000,
        clock: clockAt('ended', 150),
        score: scoreOf({ total: 40 }),
        events: [tipEvent()],
        final: true
      })
    )
    handlePlayEvent(
      event({
        type: 'finished',
        tNanos: 150_000_000_000,
        reason: 'stopped',
        detail: '',
        preselectTeleOp: ''
      })
    )
    const state = usePlayStore.getState()
    expect(state.run!.runId).toBe(runId)
    expect(state.match.final).toBe(true)
    expect(state.match.score!.red.total).toBe(40)
    // Console에도 사건이 남았다(번역하지 않은 본문)
    expect(state.entries.some((entry) => entry.type === 'matchTip')).toBe(true)
  })

  it('프로젝트를 열면(새 세션) 경기 조각을 지우고, 떼어 놓은 실행의 늦은 이벤트로는 채우지 않는다', async () => {
    scoringSeason()
    await initPlay()
    handlePlayEvent(
      event({
        type: 'match',
        tNanos: 1,
        clock: clockAt('teleop', 5),
        score: scoreOf({ total: 9 }),
        events: [tipEvent()]
      })
    )
    expect(usePlayStore.getState().match.score).not.toBeNull()
    useProjectStore.setState({ session: useProjectStore.getState().session + 1 })
    expect(usePlayStore.getState().match).toBe(EMPTY_MATCH)
    handlePlayEvent(
      event({
        type: 'match',
        tNanos: 2,
        clock: clockAt('teleop', 6),
        score: scoreOf({ total: 10 }),
        events: [tipEvent()]
      })
    )
    expect(usePlayStore.getState().match).toBe(EMPTY_MATCH)
  })

  it('playInit이 실패한 실행의 경기 조각은 비운다', async () => {
    scoringSeason()
    initResult = async () => ({ ok: false, code: 'noJdk', detail: '' })
    await initPlay()
    expect(usePlayStore.getState().match).toBe(EMPTY_MATCH)
  })
})
