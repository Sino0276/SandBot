import {
  DEFAULT_BATTERY_VOLTAGE,
  MAX_BATTERY_VOLTAGE,
  MIN_BATTERY_VOLTAGE,
  PLAY_SPEEDS,
  type PlaySettings,
  type PlaySpeed
} from '../../../shared/play'
import {
  DEFAULT_HUMAN_PLAYER_DELAY,
  MAX_HUMAN_PLAYER_DELAY
} from '../../../shared/sim/match/humanPlayer'
import type { Alliance } from '../../../shared/sim/seasons/fieldSpec'

// 실행(Play)의 개인 설정. 모두 렌더러 localStorage에 둔다(프로젝트 파일·생성 코드와 관계없다).
// localStorage는 테스트(Node)에 없거나 막혀 있을 수 있으므로 읽기·쓰기는 모두 try/catch로 감싼다.

export const PLAY_SETTINGS_KEY = 'sandbot:playSettings'
// 프로젝트 루트 → 마지막으로 고른 OpMode 클래스(바이너리 이름)
export const LAST_OPMODE_KEY = 'sandbot:lastOpMode'
// Console의 실행할 때 지우기·개수 토글(Unity Console처럼 기억한다)
export const CONSOLE_PREFS_KEY = 'sandbot:console'
// 아래 패널의 고른 탭
export const DOCK_TAB_KEY = 'sandbot:playDock'

// HIVE 시작 상태(spec-4ab §1.5·§2.3, 6b spec-6b §8): 실행을 시작할 때 빨강·파랑 HIVE가 넘어가지 않은 자세인지 넘어간
// 자세인지. 경기 조건이라 배터리 전압처럼 개인 실행 설정이고 프로젝트 파일·실행 취소에는 넣지 않는다. 다음 INIT부터 적용되고,
// 6b부터 경기 요소(공)가 있는 실행에서는 CELL의 공이 HIVE를 넘길 수 있으며(넘어간 채 시작하면 NECTAR는 그때 위를 보는 CELL에
// 생긴다), 경기 요소를 끄면 HIVE는 이 상태로 고정이다. 렌더러 전용이다: 메인·사이드카는 쓰지 않고 시뮬레이터는 세계 설명
// field.hiveTipped로만 받는다(공유 PlaySettings·PlayInitRequest는 그대로).
export type HiveSide = 'start' | 'tipped'
export type HiveState = { red: HiveSide; blue: HiveSide }
// sensorNoise(spec-4c §1.6): 거리 센서 잡음을 켬(세계 설명 noise, 시드는 Hub 타이밍과 같은 seed 칸). 렌더러 전용이고 메인에는
// 세계 설명으로만 간다.
// gameElements(6a, 사용자 결정 11/13): 움직이는 경기 요소(공)를 켬(기본 켬). 렌더러 전용이고 메인에는 세계 설명 elements로만
// 간다(끄면 elements 칸을 보내지 않는다). 환경 설정 › 시뮬레이션과 Field 인스펙터에서 바꾼다.
// alliance·matchScore·autoStopTeleop(6d-1, 사용자 결정 2026-12-06: 로봇의 얼라이언스는 개인 실행 설정): 경기 관측기(점수·경기
// 시계·규칙 알림)에 쓰는 로봇의 얼라이언스(기본 빨강), 점수·경기 시계 켜기(기본 켬), TeleOp를 경기 끝(2:00)에 자동 STOP(기본
// 끔, 예전 동작 그대로). 모두 렌더러 전용이고 메인에는 INIT의 PlayInitRequest.match로만 간다(runSettings는 다섯 키 그대로).
// 환경 설정 › 시뮬레이션(얼라이언스·점수·자동 정지)과 Field 인스펙터(얼라이언스)에서 바꾼다.
// humanPlayer·humanPlayerDelay(6d-2, 사용자 결정 2026-12-31): 사람 선수의 NECTAR 자동 투입(기본 켬)과 공 하나를 넣는 데 걸리는
// 시간(초, 기본 3). 렌더러 전용이고 메인에는 세계 설명 묶음 humanPlayer와 PlayInitRequest.humanPlayer로만 간다. 점수를 꺼도
// 동작하고, 경기 요소(공)를 끄면 쓰지 않는다.
export type RendererPlaySettings = PlaySettings & {
  hiveState: HiveState
  sensorNoise: boolean
  gameElements: boolean
  alliance: Alliance
  matchScore: boolean
  autoStopTeleop: boolean
  humanPlayer: boolean
  humanPlayerDelay: number
}

export const DEFAULT_PLAY_SETTINGS: RendererPlaySettings = {
  speed: 1,
  jitter: 0,
  seed: 1,
  autoStopAutonomous: true,
  batteryVoltage: DEFAULT_BATTERY_VOLTAGE,
  // 기본은 시작 상태(EFG:533)
  hiveState: Object.freeze({ red: 'start', blue: 'start' }),
  // 기본은 끔: 끄면 같은 입력에 같은 값(잡음 경로를 부르지 않는다)
  sensorNoise: false,
  // 기본은 켬(사용자 결정 11/13)
  gameElements: true,
  // 기본은 빨강·켬·끔(6d-1)
  alliance: 'red',
  matchScore: true,
  autoStopTeleop: false,
  // 기본은 켬·3초(6d-2)
  humanPlayer: true,
  humanPlayerDelay: DEFAULT_HUMAN_PLAYER_DELAY
}

// Hub 타이밍 오차의 상한(±50%). 이보다 크면 결과가 실제 허브와 너무 달라진다.
export const MAX_JITTER = 0.5
// 환경 설정의 Hub 타이밍 오차 선택지(±%). 0은 끔(같은 코드 → 같은 루프 시간). 켜면 seed가 같을 때 같은 결과다.
export const JITTER_CHOICES: readonly number[] = [0, 0.02, 0.05, 0.1, 0.2]
// 시드는 Java long이지만 JSON 숫자로 정확히 보낼 수 있는 범위로 둔다
const MAX_SEED = 2 ** 31 - 1

type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>

// 브라우저 localStorage. 없거나 접근이 막혔으면 null.
export function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function readJson(storage: ReadStorage | null, key: string): unknown {
  if (!storage) return null
  try {
    return JSON.parse(storage.getItem(key) ?? 'null')
  } catch {
    // 깨진 값은 없는 것으로 본다
    return null
  }
}

function writeJson(storage: WriteStorage | null, key: string, value: unknown): void {
  if (!storage) return
  try {
    storage.setItem(key, JSON.stringify(value))
  } catch {
    // 저장소가 가득 찼거나 막혀 있으면 이번 실행 동안만 기억한다
  }
}

export function isPlaySpeed(value: unknown): value is PlaySpeed {
  return PLAY_SPEEDS.includes(value as PlaySpeed)
}

export function clampJitter(value: number): number {
  return Number.isFinite(value) ? Math.min(MAX_JITTER, Math.max(0, value)) : 0
}

// 배터리 전압(V)을 설정 범위로. 수가 아니면 기본값.
export function clampBatteryVoltage(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BATTERY_VOLTAGE
  return Math.min(MAX_BATTERY_VOLTAGE, Math.max(MIN_BATTERY_VOLTAGE, value))
}

// 사람 선수 투입 지연(초)을 설정 범위로. 수가 아니면 기본값.
export function clampHumanPlayerDelay(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_HUMAN_PLAYER_DELAY
  return Math.min(MAX_HUMAN_PLAYER_DELAY, Math.max(0, value))
}

export function clampSeed(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PLAY_SETTINGS.seed
  return Math.min(MAX_SEED, Math.max(-MAX_SEED, Math.trunc(value)))
}

const hiveSide = (value: unknown): HiveSide => (value === 'tipped' ? 'tipped' : 'start')

// 저장된 값을 확인해 읽는다. 맞지 않는 항목만 기본값으로 바꾼다. hiveState는 늘 새 객체다(기본값 객체를 공유하지 않는다).
export function parsePlaySettings(value: unknown): RendererPlaySettings {
  const saved =
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const hive =
    saved.hiveState !== null && typeof saved.hiveState === 'object'
      ? (saved.hiveState as Record<string, unknown>)
      : {}
  return {
    speed: isPlaySpeed(saved.speed) ? saved.speed : DEFAULT_PLAY_SETTINGS.speed,
    jitter: typeof saved.jitter === 'number' ? clampJitter(saved.jitter) : 0,
    seed: typeof saved.seed === 'number' ? clampSeed(saved.seed) : DEFAULT_PLAY_SETTINGS.seed,
    autoStopAutonomous:
      typeof saved.autoStopAutonomous === 'boolean'
        ? saved.autoStopAutonomous
        : DEFAULT_PLAY_SETTINGS.autoStopAutonomous,
    batteryVoltage:
      typeof saved.batteryVoltage === 'number' &&
      saved.batteryVoltage >= MIN_BATTERY_VOLTAGE &&
      saved.batteryVoltage <= MAX_BATTERY_VOLTAGE
        ? saved.batteryVoltage
        : DEFAULT_BATTERY_VOLTAGE,
    hiveState: { red: hiveSide(hive.red), blue: hiveSide(hive.blue) },
    // 참일 때만 켬(틀린 값은 끔)
    sensorNoise: saved.sensorNoise === true,
    // 거짓일 때만 끔(없거나 틀린 값은 기본 켬)
    gameElements: saved.gameElements !== false,
    // 6d-1: 이 키가 없던 예전 저장값은 기본값으로 읽는다(마이그레이션 없음). 파랑일 때만 파랑, 점수는 거짓일 때만 끔, 자동 정지는
    // 참일 때만 켬
    alliance: saved.alliance === 'blue' ? 'blue' : 'red',
    matchScore: saved.matchScore !== false,
    autoStopTeleop: saved.autoStopTeleop === true,
    // 6d-2: 거짓일 때만 끔, 지연은 범위로 자른다(없으면 기본값)
    humanPlayer: saved.humanPlayer !== false,
    humanPlayerDelay:
      typeof saved.humanPlayerDelay === 'number'
        ? clampHumanPlayerDelay(saved.humanPlayerDelay)
        : DEFAULT_HUMAN_PLAYER_DELAY
  }
}

// 실행 요청(PlayInitRequest.settings)에 싣는 공유 설정 다섯 키(렌더러 전용 hiveState·sensorNoise·gameElements·alliance·
// matchScore·autoStopTeleop·humanPlayer·humanPlayerDelay는 빼고)
export function runSettings(settings: PlaySettings): PlaySettings {
  return {
    speed: settings.speed,
    jitter: settings.jitter,
    seed: settings.seed,
    autoStopAutonomous: settings.autoStopAutonomous,
    batteryVoltage: settings.batteryVoltage
  }
}

export function loadPlaySettings(
  storage: ReadStorage | null = browserStorage()
): RendererPlaySettings {
  return parsePlaySettings(readJson(storage, PLAY_SETTINGS_KEY))
}

export function savePlaySettings(
  settings: RendererPlaySettings,
  storage: WriteStorage | null = browserStorage()
): void {
  writeJson(storage, PLAY_SETTINGS_KEY, settings)
}

function lastOpModes(storage: ReadStorage | null): Record<string, string> {
  const saved = readJson(storage, LAST_OPMODE_KEY)
  if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) return {}
  return Object.fromEntries(
    Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
  )
}

// 이 프로젝트에서 마지막으로 고른 OpMode(DS처럼 다음에 열어도 그대로)
export function loadLastOpMode(
  root: string,
  storage: ReadStorage | null = browserStorage()
): string | null {
  return lastOpModes(storage)[root] ?? null
}

export function saveLastOpMode(
  root: string,
  className: string | null,
  storage: Storage | null = browserStorage()
): void {
  const all = lastOpModes(storage)
  if (className === null) delete all[root]
  else all[root] = className
  writeJson(storage, LAST_OPMODE_KEY, all)
}

export type ConsoleLevel = 'info' | 'warning' | 'error'

export type ConsolePrefs = {
  // 실행(INIT)할 때 지우기. Unity의 Clear on Play처럼 기본은 켬.
  clearOnPlay: boolean
  // 머리줄의 로그·경고·오류 토글(켠 수준만 보인다)
  show: Record<ConsoleLevel, boolean>
}

export const DEFAULT_CONSOLE_PREFS: ConsolePrefs = {
  clearOnPlay: true,
  show: { info: true, warning: true, error: true }
}

export function parseConsolePrefs(value: unknown): ConsolePrefs {
  const saved =
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const show =
    saved.show !== null && typeof saved.show === 'object'
      ? (saved.show as Record<string, unknown>)
      : {}
  const flag = (raw: unknown, fallback: boolean): boolean =>
    typeof raw === 'boolean' ? raw : fallback
  return {
    clearOnPlay: flag(saved.clearOnPlay, DEFAULT_CONSOLE_PREFS.clearOnPlay),
    show: {
      info: flag(show.info, true),
      warning: flag(show.warning, true),
      error: flag(show.error, true)
    }
  }
}

export function loadConsolePrefs(storage: ReadStorage | null = browserStorage()): ConsolePrefs {
  return parseConsolePrefs(readJson(storage, CONSOLE_PREFS_KEY))
}

export function saveConsolePrefs(
  prefs: ConsolePrefs,
  storage: WriteStorage | null = browserStorage()
): void {
  writeJson(storage, CONSOLE_PREFS_KEY, prefs)
}

// 경기 탭(6d-1)은 다섯째다. 저장한 탭 이름이 이 목록에 없으면 콘솔로 읽는다
export const DOCK_TABS = ['console', 'telemetry', 'devices', 'config', 'match'] as const
export type DockTab = (typeof DOCK_TABS)[number]

export function loadDockTab(storage: ReadStorage | null = browserStorage()): DockTab {
  const saved = readJson(storage, DOCK_TAB_KEY)
  return DOCK_TABS.includes(saved as DockTab) ? (saved as DockTab) : 'console'
}

export function saveDockTab(tab: DockTab, storage: WriteStorage | null = browserStorage()): void {
  writeJson(storage, DOCK_TAB_KEY, tab)
}
