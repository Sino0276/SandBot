import { describe, expect, it } from 'vitest'
import type { JdkInfo, JdkState } from '../../../shared/play'
import { jdkChoice, jdkOptions, jdkValue } from './jdkOptions'
import {
  autonomousRemainingNanos,
  formatDeviceValue,
  formatVirtualTime,
  htmlToText,
  isRunningSlow,
  telemetryLines,
  toolbarClock
} from './playFormat'
import {
  clampBatteryVoltage,
  CONSOLE_PREFS_KEY,
  DEFAULT_CONSOLE_PREFS,
  DEFAULT_PLAY_SETTINGS,
  DOCK_TAB_KEY,
  DOCK_TABS,
  loadConsolePrefs,
  loadDockTab,
  loadLastOpMode,
  loadPlaySettings,
  parsePlaySettings,
  PLAY_SETTINGS_KEY,
  runSettings,
  saveConsolePrefs,
  saveDockTab,
  saveLastOpMode,
  savePlaySettings,
  type RendererPlaySettings
} from './playSettings'

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key)
  }
}

// 접근이 막힌 저장소(개인 정보 보호 설정 등): 읽기·쓰기가 모두 던진다
const throwing: Storage = {
  length: 0,
  clear: () => {},
  key: () => null,
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
  removeItem: () => {}
}

describe('실행 설정(localStorage)', () => {
  it('저장하고 다시 읽는다', () => {
    const storage = memoryStorage()
    expect(loadPlaySettings(storage)).toEqual(DEFAULT_PLAY_SETTINGS)
    const settings = {
      speed: 'max' as const,
      jitter: 0.1,
      seed: 42,
      autoStopAutonomous: false,
      batteryVoltage: 13,
      hiveState: { red: 'tipped' as const, blue: 'start' as const },
      sensorNoise: true,
      gameElements: false,
      alliance: 'blue' as const,
      matchScore: false,
      autoStopTeleop: true,
      humanPlayer: false,
      humanPlayerDelay: 7.5
    }
    savePlaySettings(settings, storage)
    expect(loadPlaySettings(storage)).toEqual(settings)
  })

  // 6d-2: 사람 선수의 NECTAR 자동 투입(사용자 결정 2026-12-31: 기본 켬·3초)
  it('사람 선수: 기본은 켬·3초, 거짓일 때만 끔, 지연은 0–30초로 자르고 틀린 값은 기본값', () => {
    expect(parsePlaySettings({})).toMatchObject({ humanPlayer: true, humanPlayerDelay: 3 })
    expect(parsePlaySettings({ humanPlayer: false }).humanPlayer).toBe(false)
    for (const wrong of ['false', 0, null, {}])
      expect(parsePlaySettings({ humanPlayer: wrong }).humanPlayer).toBe(true)
    const delay = (humanPlayerDelay: unknown): number =>
      parsePlaySettings({ humanPlayerDelay }).humanPlayerDelay
    expect([0, 0.5, 30, 31, -1].map(delay)).toEqual([0, 0.5, 30, 30, 0])
    for (const wrong of ['3', null, {}, NaN, Infinity]) expect(delay(wrong)).toBe(3)
    // 실행 요청의 공유 설정에는 넣지 않는다(PlayInitRequest.humanPlayer로 따로 간다)
    expect(runSettings(DEFAULT_PLAY_SETTINGS)).not.toHaveProperty('humanPlayer')
    expect(runSettings(DEFAULT_PLAY_SETTINGS)).not.toHaveProperty('humanPlayerDelay')
  })

  // 6d-1: 경기 관측기 설정은 렌더러 전용 개인 설정이다(INIT의 PlayInitRequest.match로만 간다)
  describe('경기 설정(6d-1)', () => {
    it('기본은 빨강·점수 켬·TeleOp 자동 정지 끔', () => {
      expect(DEFAULT_PLAY_SETTINGS.alliance).toBe('red')
      expect(DEFAULT_PLAY_SETTINGS.matchScore).toBe(true)
      expect(DEFAULT_PLAY_SETTINGS.autoStopTeleop).toBe(false)
      const parsed = parsePlaySettings({})
      expect(parsed.alliance).toBe('red')
      expect(parsed.matchScore).toBe(true)
      expect(parsed.autoStopTeleop).toBe(false)
      expect(parsePlaySettings(null)).toEqual(DEFAULT_PLAY_SETTINGS)
    })

    it('파랑일 때만 파랑, 거짓일 때만 점수 끔, 참일 때만 자동 정지 켬(틀린 값은 기본값)', () => {
      expect(parsePlaySettings({ alliance: 'blue' }).alliance).toBe('blue')
      expect(parsePlaySettings({ matchScore: false }).matchScore).toBe(false)
      expect(parsePlaySettings({ autoStopTeleop: true }).autoStopTeleop).toBe(true)
      for (const wrong of ['Blue', 'purple', 1, null, {}, []])
        expect(parsePlaySettings({ alliance: wrong }).alliance).toBe('red')
      for (const wrong of ['false', 0, null, {}, []])
        expect(parsePlaySettings({ matchScore: wrong }).matchScore).toBe(true)
      for (const wrong of ['true', 1, null, {}, []])
        expect(parsePlaySettings({ autoStopTeleop: wrong }).autoStopTeleop).toBe(false)
    })

    // 이 키들이 없던 예전 저장 객체는 기본값으로 읽고(마이그레이션 없음), 다른 항목은 그대로 읽는다. 다시 저장하면 새 키가 든다
    it('경기 키가 없는 예전 저장값은 기본값으로 읽고 다른 항목은 지킨다', () => {
      const storage = memoryStorage()
      storage.setItem(
        PLAY_SETTINGS_KEY,
        JSON.stringify({
          speed: 2,
          jitter: 0.05,
          seed: 7,
          autoStopAutonomous: false,
          batteryVoltage: 13,
          hiveState: { red: 'tipped', blue: 'start' },
          sensorNoise: true,
          gameElements: false
        })
      )
      const loaded = loadPlaySettings(storage)
      expect(loaded).toEqual({
        speed: 2,
        jitter: 0.05,
        seed: 7,
        autoStopAutonomous: false,
        batteryVoltage: 13,
        hiveState: { red: 'tipped', blue: 'start' },
        sensorNoise: true,
        gameElements: false,
        alliance: 'red',
        matchScore: true,
        autoStopTeleop: false,
        humanPlayer: true,
        humanPlayerDelay: 3
      })
      savePlaySettings({ ...loaded, alliance: 'blue' }, storage)
      expect(JSON.parse(storage.getItem(PLAY_SETTINGS_KEY)!)).toMatchObject({
        alliance: 'blue',
        matchScore: true,
        autoStopTeleop: false,
        seed: 7
      })
    })

    it('실행 요청 설정(runSettings)에는 넣지 않는다', () => {
      const settings: RendererPlaySettings = {
        ...DEFAULT_PLAY_SETTINGS,
        alliance: 'blue',
        matchScore: false,
        autoStopTeleop: true
      }
      const sent = runSettings(settings)
      expect(Object.keys(sent).sort()).toEqual(
        ['autoStopAutonomous', 'batteryVoltage', 'jitter', 'seed', 'speed'].sort()
      )
    })

    it('경기 탭은 아래 패널의 다섯째 탭이고 저장한 탭 이름을 읽는다', () => {
      expect(DOCK_TABS).toEqual(['console', 'telemetry', 'devices', 'config', 'match'])
      const storage = memoryStorage()
      saveDockTab('match', storage)
      expect(loadDockTab(storage)).toBe('match')
      storage.setItem(DOCK_TAB_KEY, JSON.stringify('nonexistent'))
      expect(loadDockTab(storage)).toBe('console')
    })
  })

  it('깨진 값·맞지 않는 항목은 기본값으로(항목마다)', () => {
    const storage = memoryStorage()
    storage.setItem(PLAY_SETTINGS_KEY, '{not json')
    expect(loadPlaySettings(storage)).toEqual(DEFAULT_PLAY_SETTINGS)
    expect(
      parsePlaySettings({ speed: 3, jitter: 9, seed: 1.7, autoStopAutonomous: 'yes' })
    ).toEqual({ ...DEFAULT_PLAY_SETTINGS, jitter: 0.5, seed: 1 })
    expect(parsePlaySettings({ jitter: -1, seed: 2 ** 40 })).toEqual({
      ...DEFAULT_PLAY_SETTINGS,
      jitter: 0,
      seed: 2 ** 31 - 1
    })
    expect(parsePlaySettings(null)).toEqual(DEFAULT_PLAY_SETTINGS)
  })

  // K12(spec-4ab §2.3): HIVE 상태는 렌더러 전용 설정이고 실행 요청에는 공유 다섯 키만 간다
  it('HIVE 상태를 채우고 실행 요청 설정은 공유 다섯 키만 낸다', () => {
    expect(DEFAULT_PLAY_SETTINGS.hiveState).toEqual({ red: 'start', blue: 'start' })
    expect(parsePlaySettings({}).hiveState).toEqual({ red: 'start', blue: 'start' })
    expect(parsePlaySettings({ hiveState: { red: 'tipped', blue: 'x' } }).hiveState).toEqual({
      red: 'tipped',
      blue: 'start'
    })
    expect(parsePlaySettings({ hiveState: 'tipped' }).hiveState).toEqual({
      red: 'start',
      blue: 'start'
    })
    // 기본값 객체를 공유하지 않는다
    const parsed = parsePlaySettings(null)
    expect(parsed.hiveState).not.toBe(DEFAULT_PLAY_SETTINGS.hiveState)
    parsed.hiveState.red = 'tipped'
    expect(DEFAULT_PLAY_SETTINGS.hiveState.red).toBe('start')
    const sent = runSettings({ ...DEFAULT_PLAY_SETTINGS, speed: 2 })
    expect(Object.keys(sent).sort()).toEqual(
      ['autoStopAutonomous', 'batteryVoltage', 'jitter', 'seed', 'speed'].sort()
    )
    expect(sent).toEqual({
      speed: 2,
      jitter: 0,
      seed: 1,
      autoStopAutonomous: true,
      batteryVoltage: 12.5
    })
  })

  // 6a 계약: 경기 요소는 렌더러 전용 설정(기본 켬)이고 실행 요청 설정에는 넣지 않는다(세계 설명 elements로만 간다)
  it('경기 요소는 기본 켬, 거짓일 때만 끔, 실행 요청 설정에는 없다', () => {
    expect(DEFAULT_PLAY_SETTINGS.gameElements).toBe(true)
    expect(parsePlaySettings({}).gameElements).toBe(true)
    expect(parsePlaySettings(null).gameElements).toBe(true)
    expect(parsePlaySettings({ gameElements: false }).gameElements).toBe(false)
    for (const wrong of ['false', 0, null, {}, []])
      expect(parsePlaySettings({ gameElements: wrong }).gameElements).toBe(true)
    const off = { ...DEFAULT_PLAY_SETTINGS, gameElements: false }
    expect(runSettings(off)).not.toHaveProperty('gameElements')
  })

  // B7(spec-4c §2): 센서 잡음은 렌더러 전용 설정(기본 끔)이고 실행 요청 설정에는 넣지 않는다(세계 설명 noise로만 간다)
  it('B7: 센서 잡음은 기본 끔, 참일 때만 켬, 실행 요청 설정에는 없다', () => {
    expect(DEFAULT_PLAY_SETTINGS.sensorNoise).toBe(false)
    expect(parsePlaySettings({}).sensorNoise).toBe(false)
    expect(parsePlaySettings({ sensorNoise: true }).sensorNoise).toBe(true)
    for (const wrong of ['true', 1, null, {}, []])
      expect(parsePlaySettings({ sensorNoise: wrong }).sensorNoise).toBe(false)
    // 다른 항목은 그대로 읽는다
    expect(parsePlaySettings({ sensorNoise: true, seed: -42 })).toEqual({
      ...DEFAULT_PLAY_SETTINGS,
      seed: -42,
      sensorNoise: true
    })
    // 기본값 객체를 공유하지 않는다(hiveState도 새 객체)
    const parsed = parsePlaySettings(null)
    expect(parsed).not.toBe(DEFAULT_PLAY_SETTINGS)
    expect(parsed.hiveState).not.toBe(DEFAULT_PLAY_SETTINGS.hiveState)
    const noisy = { ...DEFAULT_PLAY_SETTINGS, sensorNoise: true }
    const sent = runSettings(noisy)
    expect(Object.keys(sent).sort()).toEqual(
      ['autoStopAutonomous', 'batteryVoltage', 'jitter', 'seed', 'speed'].sort()
    )
  })

  it('배터리 전압은 설정 범위 안으로(기본 12.5 V)', () => {
    expect(DEFAULT_PLAY_SETTINGS.batteryVoltage).toBe(12.5)
    expect(clampBatteryVoltage(13.2)).toBe(13.2)
    expect(clampBatteryVoltage(20)).toBe(14.5)
    expect(clampBatteryVoltage(3)).toBe(9)
    expect(clampBatteryVoltage(NaN)).toBe(12.5)
    expect(parsePlaySettings({ batteryVoltage: 15 }).batteryVoltage).toBe(12.5)
    expect(parsePlaySettings({ batteryVoltage: 11 }).batteryVoltage).toBe(11)
  })

  it('저장소가 없거나 막혀 있어도 던지지 않는다', () => {
    expect(loadPlaySettings(null)).toEqual(DEFAULT_PLAY_SETTINGS)
    expect(loadPlaySettings(throwing)).toEqual(DEFAULT_PLAY_SETTINGS)
    expect(() => savePlaySettings(DEFAULT_PLAY_SETTINGS, throwing)).not.toThrow()
    expect(() => saveLastOpMode('/p', 'a.B', throwing)).not.toThrow()
    expect(loadLastOpMode('/p', throwing)).toBeNull()
    expect(loadConsolePrefs(throwing)).toEqual(DEFAULT_CONSOLE_PREFS)
    expect(loadDockTab(throwing)).toBe('console')
  })

  it('마지막 OpMode는 프로젝트 루트마다 따로', () => {
    const storage = memoryStorage()
    saveLastOpMode('C:\\team\\a', 'org.a.Drive', storage)
    saveLastOpMode('/home/b', 'org.b.Auto', storage)
    expect(loadLastOpMode('C:\\team\\a', storage)).toBe('org.a.Drive')
    expect(loadLastOpMode('/home/b', storage)).toBe('org.b.Auto')
    saveLastOpMode('/home/b', null, storage)
    expect(loadLastOpMode('/home/b', storage)).toBeNull()
    expect(loadLastOpMode('C:\\team\\a', storage)).toBe('org.a.Drive')
  })

  it('Console 토글과 아래 패널 탭', () => {
    const storage = memoryStorage()
    expect(loadConsolePrefs(storage).clearOnPlay).toBe(true)
    saveConsolePrefs(
      { clearOnPlay: false, show: { info: false, warning: true, error: true } },
      storage
    )
    expect(loadConsolePrefs(storage)).toEqual({
      clearOnPlay: false,
      show: { info: false, warning: true, error: true }
    })
    storage.setItem(CONSOLE_PREFS_KEY, JSON.stringify({ show: { error: 'no' } }))
    expect(loadConsolePrefs(storage)).toEqual(DEFAULT_CONSOLE_PREFS)
    saveDockTab('devices', storage)
    expect(loadDockTab(storage)).toBe('devices')
  })
})

describe('실행 화면의 값 글자', () => {
  it('가상 시간 mm:ss.mmm', () => {
    expect(formatVirtualTime(0)).toBe('00:00.000')
    expect(formatVirtualTime(1_234_567_890)).toBe('00:01.234')
    expect(formatVirtualTime(61_005_000_000)).toBe('01:01.005')
    expect(formatVirtualTime(-5)).toBe('00:00.000')
    expect(formatVirtualTime(3_600_000_000_000)).toBe('60:00.000')
  })

  it('Autonomous는 START 뒤 30초에서 거꾸로(START 전에는 30초)', () => {
    expect(autonomousRemainingNanos(null)).toBe(30_000_000_000)
    expect(autonomousRemainingNanos(12_500_000_000)).toBe(17_500_000_000)
    expect(autonomousRemainingNanos(31_000_000_000)).toBe(0)
    expect(toolbarClock('Autonomous', 99_000_000_000, 2_000_000_000)).toEqual({
      text: '00:28.000',
      countdown: true
    })
    expect(toolbarClock('TeleOp', 2_000_000_000, 1_000_000_000)).toEqual({
      text: '00:02.000',
      countdown: false
    })
  })

  it('실제 속도가 설정의 80% 아래면 느림(일시 정지·최대·모름은 아님)', () => {
    expect(isRunningSlow(1, 0.7, false)).toBe(true)
    expect(isRunningSlow(1, 0.85, false)).toBe(false)
    expect(isRunningSlow(4, 2, false)).toBe(true)
    expect(isRunningSlow(1, 0.1, true)).toBe(false)
    expect(isRunningSlow('max', 0.1, false)).toBe(false)
    expect(isRunningSlow(1, 0, false)).toBe(false)
  })

  it('장치 값', () => {
    expect(formatDeviceValue(null)).toBe('—')
    expect(formatDeviceValue(true)).toBe('true')
    expect(formatDeviceValue(-1)).toBe('-1')
    expect(formatDeviceValue(0.123456)).toBe('0.1235')
    expect(formatDeviceValue(0.5)).toBe('0.5')
    expect(formatDeviceValue('RUN_TO_POSITION')).toBe('RUN_TO_POSITION')
    // 모터 PIDF 계수(허브 고정소수점: 0.05는 3277/65536)
    expect(formatDeviceValue([10, 0.0500030517578125, 0, 0])).toBe('[10, 0.05, 0, 0]')
    expect(formatDeviceValue([])).toBe('[]')
  })

  it('HTML 텔레메트리는 태그를 빼고 글자로(그리지 않는다)', () => {
    expect(htmlToText('<b>Arm</b>: 5<br/>next &amp; &lt;x&gt; &#65;&#x42;')).toBe(
      'Arm: 5\nnext & <x> AB'
    )
    expect(htmlToText('<script>alert(1)</script>ok')).toBe('alert(1)ok')
    expect(htmlToText('&unknown; &#0;')).toBe('&unknown; &#0;')
    // 브라우저처럼 글자로 시작하는 것(과 </…, <!…, <?…)만 태그다: 비교식은 그대로 남는다
    expect(htmlToText('x < 5 && y > 3, 1 <= 2')).toBe('x < 5 && y > 3, 1 <= 2')
    expect(htmlToText('a <!-- note --> b <?x?> c </b> d')).toBe('a  b  c  d')
    const frame = { lines: ['<i>a</i>'], log: ['<b>b</b>'], format: 'html' as const }
    expect(telemetryLines(frame)).toEqual({ lines: ['a'], log: ['b'] })
    const classic = { ...frame, format: 'classic' as const }
    expect(telemetryLines(classic)).toEqual({ lines: ['<i>a</i>'], log: ['<b>b</b>'] })
  })
})

describe('JDK 선택 상자', () => {
  const jdk = (home: string, major: number, source: JdkInfo['source']): JdkInfo => ({
    home,
    version: `${major}.0.1`,
    major,
    source
  })
  const studio = jdk('C:/Program Files/Android/Android Studio/jbr', 21, 'androidStudio')
  const old = jdk('C:/Java/jdk1.8.0_301', 8, 'javaHome')
  const auto: JdkState = {
    choice: { kind: 'auto' },
    active: studio,
    detected: [studio, old, studio]
  }

  it('자동, 찾은 JDK(17 미만은 고를 수 없음, 겹치면 한 번), 찾아보기', () => {
    expect(jdkValue(auto)).toBe('auto')
    expect(
      jdkOptions(auto).map((option) => [option.kind, option.kind === 'jdk' ? option.usable : null])
    ).toEqual([
      ['auto', null],
      ['jdk', true],
      ['jdk', false],
      ['browse', null]
    ])
  })

  it('직접 고른 폴더가 목록에 없으면 따로 보이고, 같은 값을 다시 고르면 바꾸지 않는다', () => {
    const custom: JdkState = {
      choice: { kind: 'custom', home: 'D:/jdk-17' },
      active: null,
      detected: [studio]
    }
    const options = jdkOptions(custom)
    expect(options.at(-2)).toEqual({ value: 'home:D:/jdk-17', kind: 'custom', home: 'D:/jdk-17' })
    expect(jdkChoice('home:D:/jdk-17', custom, 'title')).toBeNull()
    expect(jdkChoice('auto', custom, 'title')).toEqual({ kind: 'auto' })
    expect(jdkChoice(`home:${studio.home}`, custom, 'title')).toEqual({
      kind: 'detected',
      home: studio.home
    })
    expect(jdkChoice('browse', custom, 'Choose')).toEqual({ kind: 'browse', title: 'Choose' })
    expect(jdkChoice('auto', auto, 'title')).toBeNull()
  })
})
