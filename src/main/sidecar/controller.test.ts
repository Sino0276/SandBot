import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { LibraryProgress } from '../../shared/libraries'
import type { JdkInfo, PlayEvent, PlayInitRequest } from '../../shared/play'
import { SIDECAR_PROTOCOL_VERSION, type HostMessage } from '../../shared/sidecarProtocol'
import { WORLD_SPEC_VERSION, type WorldSpec } from '../../shared/sim/worldSpec'
import { clearTrustedRoots, trustRoot } from '../projectRoots'
import { parseCommand, PlayController, sanitizeGamepad, type ControllerDeps } from './controller'
import { dashboardJarPath, javaArgs, type SidecarFiles } from './launch'
import { spawnSidecar, type SidecarProcess, type SpawnSidecar } from './process'
import { FAKE_SIDECAR_SCRIPT, FakeClock } from './testkit'
import {
  TEST_ROBOT_HEIGHT,
  testChassis,
  testMotorParams,
  worldV4Defaults
} from '../../shared/sim/testkit'
import { emptyMatchScore } from '../../shared/sim/match/types'
import { simulationWorld, type SimWorld } from './world'

// 진짜 프로세스(node로 돌리는 가짜 사이드카)와 파이프로 호스트 전체(확인 → spawn → 세션 → 이벤트)를 시험한다.

const PKG = 'src/main/java/org/firstinspires/ftc/teamcode'
const JDK: JdkInfo = { home: '/fake/jdk', version: '21.0.4', major: 21, source: 'path' }
const FILES: SidecarFiles = {
  dir: '/fake/sidecar',
  runtimeJar: '/fake/sidecar/sandbot-runtime.jar',
  sdkJar: '/fake/sidecar/sandbot-sdk.jar',
  dashboardJar: '/fake/sidecar/sandbot-dashboard.jar'
}

type Recorded = { sent: HostMessage[]; ticksSeen: number }

async function waitFor(check: () => boolean, ms = 8000): Promise<void> {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > ms) throw new Error('timed out')
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

describe('PlayController + 가짜 사이드카', () => {
  let dir: string
  let root: string
  let script: string
  let events: PlayEvent[]
  let spawned: { command: string; args: string[]; cwd: string }[]
  let recorded: Recorded[]
  let controller: PlayController
  const owner = { send: (event: PlayEvent): void => void events.push(event) }

  const of = <T extends PlayEvent['type']>(
    type: T,
    runId?: string
  ): Extract<PlayEvent, { type: T }>[] =>
    events.filter(
      (event): event is Extract<PlayEvent, { type: T }> =>
        event.type === type && (runId === undefined || event.runId === runId)
    )

  const finished = (runId: string): Extract<PlayEvent, { type: 'finished' }> | undefined =>
    of('finished', runId)[0]

  const make = (overrides: Partial<ControllerDeps> = {}): PlayController => {
    // 진짜 spawn 앞에 node와 가짜 스크립트를 붙이고, 보낸 메시지와 받은 틱을 센다
    const spawn: SpawnSidecar = async (command, args, options) => {
      spawned.push({ command, args, cwd: options.cwd })
      const process = await spawnSidecar(globalThis.process.execPath, [script, ...args], options)
      const record: Recorded = { sent: [], ticksSeen: 0 }
      recorded.push(record)
      const wrapped: SidecarProcess = {
        send: (message) => {
          record.sent.push(message)
          process.send(message)
        },
        kill: () => process.kill(),
        onStdout: (listener) =>
          process.onStdout((chunk) => {
            record.ticksSeen += chunk.split('"type":"tick"').length - 1
            listener(chunk)
          }),
        onStderr: (listener) => process.onStderr(listener),
        onExit: (listener) => process.onExit(listener)
      }
      return wrapped
    }
    return new PlayController({
      resolveJdk: async () => JDK,
      locateSidecar: async () => FILES,
      spawn,
      makeRunDir: () => mkdtemp(join(dir, 'run-')),
      removeRunDir: (path) => rm(path, { recursive: true, force: true }),
      platform: 'linux',
      env: { ...process.env },
      timeouts: { stopKillMs: 300, shutdownGraceMs: 300 },
      epochMillis: () => 1000,
      ...overrides
    })
  }

  const opModeRequest = (
    name: string,
    overrides: Partial<PlayInitRequest> = {}
  ): PlayInitRequest => ({
    runId: `run-${name}-${Math.random().toString(36).slice(2, 8)}`,
    root,
    opMode: {
      className: `org.firstinspires.ftc.teamcode.${name}`,
      path: `${PKG}/${name}.java`,
      flavor: 'TeleOp'
    },
    configPath: null,
    configHash: null,
    settings: { speed: 1, jitter: 0, seed: 7, autoStopAutonomous: true, batteryVoltage: 12.5 },
    world: null,
    ...overrides
  })

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sandbot-controller-'))
    script = join(dir, 'fake-sidecar.cjs')
    await writeFile(script, FAKE_SIDECAR_SCRIPT)
    root = join(dir, 'project')
    for (const name of [
      'Normal',
      'SlowLoop',
      'Crash',
      'Stall',
      'NeverStop',
      'Garbage',
      'Truncated',
      'CompileError',
      'Returns',
      'Errors',
      'IgnoreShutdown'
    ]) {
      const file = join(root, 'TeamCode', PKG, `${name}.java`)
      await mkdir(dirname(file), { recursive: true })
      await writeFile(
        file,
        [
          'package org.firstinspires.ftc.teamcode;',
          'import com.qualcomm.robotcore.eventloop.opmode.*;',
          name === 'Returns' ? '@Autonomous(preselectTeleOp = "Normal")' : '@TeleOp',
          `public class ${name} extends LinearOpMode {}`,
          ''
        ].join('\n')
      )
    }
    const config = join(root, 'TeamCode', 'src/main/res/xml/sandbot_robot.xml')
    await mkdir(dirname(config), { recursive: true })
    await writeFile(config, '<Robot/>')
  })

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  beforeEach(() => {
    clearTrustedRoots()
    trustRoot(root)
    events = []
    spawned = []
    recorded = []
    controller = make()
  })

  afterEach(async () => {
    await controller.disposeAll()
  })

  it('디스크 구성이 지금 씬의 구성 해시와 다르면 결과에 configStale(실행은 한다)', async () => {
    // 디스크의 sandbot_robot.xml은 생성 표식이 없는 '<Robot/>'라 어떤 해시와도 다르다
    const request = opModeRequest('Normal', {
      configPath: 'src/main/res/xml/sandbot_robot.xml',
      configHash: '0123456789abcd'
    })
    expect(await controller.init(request, owner)).toEqual({ ok: true, configStale: true })
    await waitFor(() => of('phase').some((event) => event.phase === 'init'))
  })

  it('INIT → START → STOP: 단계·텔레메트리·장치·로그, RunRequest와 JVM 명령, 모든 이벤트에 runId', async () => {
    const request = opModeRequest('Normal', { configPath: 'src/main/res/xml/sandbot_robot.xml' })
    expect(await controller.init(request, owner)).toEqual({ ok: true })
    await waitFor(() => of('telemetry').length > 0 && of('devices').length > 0)
    expect(of('phase').map((event) => event.phase)).toEqual(['preparing', 'compiling', 'init'])
    expect(spawned[0].command).toBe('/fake/jdk/bin/java')
    expect(spawned[0].args).toEqual(javaArgs(FILES, 'linux'))
    expect(spawned[0].cwd.startsWith(join(dir, 'run-'))).toBe(true)

    await waitFor(() => of('log').length > 0)
    const robotLog = of('log')
      .flatMap((event) => event.entries)
      .filter((entry) => entry.stream === 'robotLog')
      .map((entry) => entry.text)
    const run = JSON.parse(robotLog.find((text) => text.startsWith('request '))!.slice(8))
    expect(run).toMatchObject({
      type: 'run',
      protocol: SIDECAR_PROTOCOL_VERSION,
      clock: 'virtual',
      opModeClass: 'org.firstinspires.ftc.teamcode.Normal',
      registeredName: null,
      registrars: [],
      opModeSource: join(root, 'TeamCode', PKG, 'Normal.java'),
      sourceRoots: [join(root, 'TeamCode', 'src', 'main', 'java')],
      bootClasspath: [],
      compileClasspath: [FILES.sdkJar],
      libraryClasspath: [],
      configXml: join(root, 'TeamCode', 'src', 'main', 'res', 'xml', 'sandbot_robot.xml'),
      seed: 7,
      startEpochMillis: 1000
    })

    controller.command({ type: 'start' }, owner)
    await waitFor(() => of('phase').some((event) => event.phase === 'running'))
    await waitFor(() => of('devices').some((event) => event.outputs.motor?.power === 0.5))
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => finished(request.runId) !== undefined)
    expect(finished(request.runId)).toMatchObject({ reason: 'stopped', detail: '' })
    expect(of('phase').map((event) => event.phase)).toEqual([
      'preparing',
      'compiling',
      'init',
      'running',
      'stopping',
      'finished'
    ])
    expect(events.every((event) => event.runId === request.runId)).toBe(true)
    const telemetry = of('telemetry')
    expect(telemetry.at(-1)?.frame.lines[0]).toMatch(/^tick : \d+$/)
    // 1×라 틱(5 ms)마다 보내는 텔레메트리를 다 보내지 않는다(30 Hz 이하)
    expect(telemetry.length).toBeLessThan(recorded[0].ticksSeen)
  })

  it('실행 중에는 busy, 끝난 뒤에는 새 실행을 받는다', async () => {
    const first = opModeRequest('Normal')
    expect(await controller.init(first, owner)).toEqual({ ok: true })
    expect(await controller.init(opModeRequest('Normal'), owner)).toMatchObject({
      ok: false,
      code: 'busy'
    })
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => finished(first.runId) !== undefined)
    const second = opModeRequest('Normal')
    expect(await controller.init(second, owner)).toEqual({ ok: true })
    await waitFor(() => of('phase', second.runId).some((event) => event.phase === 'init'))
  })

  it('다른 창의 명령·게임패드는 무시한다', async () => {
    const request = opModeRequest('Normal')
    await controller.init(request, owner)
    await waitFor(() => of('phase').some((event) => event.phase === 'init'))
    const stranger = { send: (): void => undefined }
    controller.command({ type: 'start' }, stranger)
    controller.gamepads([{ a: true }, null], stranger)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(of('phase').some((event) => event.phase === 'running')).toBe(false)
    controller.gamepads([{ a: true, left_stick_y: -2 }, null], owner)
    await waitFor(() =>
      recorded[0].sent.some(
        (message) => message.type === 'tickReply' && message.gamepads[0]?.a === true
      )
    )
    const reply = recorded[0].sent.find(
      (message) => message.type === 'tickReply' && message.gamepads[0]?.a === true
    )
    expect(reply?.type === 'tickReply' && reply.gamepads[0]?.left_stick_y).toBe(-1)
  })

  it('finished 없이 끝나면 crashed(stderr, JVM 안내 줄은 뺀다)', async () => {
    const request = opModeRequest('Crash')
    await controller.init(request, owner)
    await waitFor(() => finished(request.runId) !== undefined)
    const event = finished(request.runId)!
    expect(event.reason).toBe('crashed')
    expect(event.detail).toBe(
      'exit code 1\nException in thread "main" java.lang.OutOfMemoryError: Java heap space'
    )
  })

  it('JSON이 아닌 출력과 잘린 줄은 crashed', async () => {
    const garbage = opModeRequest('Garbage')
    await controller.init(garbage, owner)
    await waitFor(() => finished(garbage.runId) !== undefined)
    expect(finished(garbage.runId)).toMatchObject({ reason: 'crashed' })
    expect(finished(garbage.runId)!.detail).toMatch(/^protocol error: invalid JSON/)

    const truncated = opModeRequest('Truncated')
    await controller.init(truncated, owner)
    await waitFor(() => finished(truncated.runId) !== undefined)
    expect(finished(truncated.runId)).toMatchObject({
      reason: 'crashed',
      detail: 'exit code 0; truncated output'
    })
  })

  it('STOP 뒤 끝나지 않으면 kill(killed stopTimeout)', async () => {
    const request = opModeRequest('NeverStop')
    await controller.init(request, owner)
    await waitFor(() => of('phase').some((event) => event.phase === 'init'))
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => of('phase').some((event) => event.phase === 'stopping'))
    await waitFor(() => finished(request.runId) !== undefined)
    expect(finished(request.runId)).toMatchObject({ reason: 'killed', detail: 'stopTimeout' })
  })

  it('stall을 받은 뒤 STOP이면 바로 kill(killed stalled)', async () => {
    const request = opModeRequest('Stall')
    await controller.init(request, owner)
    await waitFor(() => of('phase').some((event) => event.phase === 'init'))
    controller.command({ type: 'start' }, owner)
    await waitFor(() => of('error').some((event) => event.kind === 'stall'))
    const before = Date.now()
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => finished(request.runId) !== undefined)
    expect(Date.now() - before).toBeLessThan(250)
    expect(finished(request.runId)).toMatchObject({ reason: 'killed', detail: 'stalled' })
  })

  it('컴파일 오류의 진단 경로는 TeamCode 기준이다', async () => {
    const request = opModeRequest('CompileError')
    await controller.init(request, owner)
    await waitFor(() => finished(request.runId) !== undefined)
    expect(of('compiled')).toMatchObject([
      {
        ok: false,
        diagnostics: [
          {
            kind: 'error',
            path: `${PKG}/CompileError.java`,
            file: `${PKG}/CompileError.java`,
            line: 3,
            column: 9
          }
        ]
      }
    ])
    expect(finished(request.runId)).toMatchObject({ reason: 'compileFailed' })
  })

  it('오류 스택의 팀 코드 줄은 TeamCode 기준 경로를 갖는다', async () => {
    const request = opModeRequest('Errors', {
      settings: { speed: 'max', jitter: 0, seed: 0, autoStopAutonomous: true, batteryVoltage: 12.5 }
    })
    await controller.init(request, owner)
    await waitFor(() => finished(request.runId) !== undefined)
    expect(of('error')[0].stack.map((frame) => frame.path)).toEqual([`${PKG}/Errors.java`, null])
    expect(finished(request.runId)).toMatchObject({ reason: 'exception' })
  })

  it('스스로 끝난 Autonomous는 preselectTeleOp를 준다', async () => {
    const request = opModeRequest('Returns', {
      opMode: {
        className: 'org.firstinspires.ftc.teamcode.Returns',
        path: `${PKG}/Returns.java`,
        flavor: 'Autonomous'
      },
      settings: { speed: 'max', jitter: 0, seed: 0, autoStopAutonomous: true, batteryVoltage: 12.5 }
    })
    await controller.init(request, owner)
    await waitFor(() => finished(request.runId) !== undefined)
    expect(finished(request.runId)).toMatchObject({ reason: 'returned', preselectTeleOp: 'Normal' })
  })

  it('등록기와 모의 저장소를 실행마다 보내고, 등록기 OpMode는 이름으로·preselectTeleOp은 등록 결과에서', async () => {
    const first = join(dir, 'sim', 'FIRST')
    const registrars = [
      {
        className: 'org.firstinspires.ftc.teamcode.TuningOpModes',
        source: join(root, 'TeamCode', PKG, 'TuningOpModes.java')
      }
    ]
    const asked: string[] = []
    controller = make({
      registrars: async (projectRoot) => {
        asked.push(projectRoot)
        return registrars
      },
      makeFirstFolder: async (projectRoot) => {
        asked.push(`first ${projectRoot}`)
        return first
      },
      registeredPreselect: (_projectRoot, name) => (name === 'Returns' ? 'Normal' : '?')
    })
    const runRequest = (): Record<string, unknown> => {
      const text = of('log')
        .flatMap((event) => event.entries)
        .map((entry) => entry.text)
        .filter((line) => line.startsWith('request '))
        .at(-1)!
      return JSON.parse(text.slice(8))
    }

    const annotated = opModeRequest('Returns', {
      opMode: {
        className: 'org.firstinspires.ftc.teamcode.Returns',
        path: `${PKG}/Returns.java`,
        flavor: 'TeleOp'
      },
      settings: { speed: 'max', jitter: 0, seed: 0, autoStopAutonomous: true, batteryVoltage: 12.5 }
    })
    expect(await controller.init(annotated, owner)).toEqual({ ok: true })
    await waitFor(() => finished(annotated.runId) !== undefined)
    expect(runRequest()).toMatchObject({
      opModeClass: 'org.firstinspires.ftc.teamcode.Returns',
      registeredName: null,
      registrars,
      firstFolder: first
    })
    expect(asked).toEqual([root, `first ${root}`])

    // 등록기 OpMode: className·path는 등록기, 실행할 것은 이름(가짜 사이드카는 이름으로 동작을 고른다)
    const registered = opModeRequest('Returns', {
      opMode: {
        className: 'org.firstinspires.ftc.teamcode.Returns',
        path: `${PKG}/Returns.java`,
        flavor: 'Autonomous',
        registeredName: 'Returns'
      },
      settings: { speed: 'max', jitter: 0, seed: 0, autoStopAutonomous: true, batteryVoltage: 12.5 }
    })
    expect(await controller.init(registered, owner)).toEqual({ ok: true })
    await waitFor(() => finished(registered.runId) !== undefined)
    expect(runRequest()).toMatchObject({
      opModeClass: null,
      registeredName: 'Returns',
      opModeSource: join(root, 'TeamCode', PKG, 'Returns.java'),
      registrars,
      firstFolder: first
    })
    expect(finished(registered.runId)).toMatchObject({
      reason: 'returned',
      preselectTeleOp: 'Normal'
    })
  })

  it('모의 저장소를 만들지 못하면 JVM을 띄우지 않고 failed', async () => {
    controller = make({
      makeFirstFolder: async () => {
        throw new Error('EACCES')
      }
    })
    expect(await controller.init(opModeRequest('Normal'), owner)).toEqual({
      ok: false,
      code: 'failed',
      detail: 'sim files: EACCES'
    })
    expect(spawned).toHaveLength(0)
  })

  it('창을 닫으면 shutdown, 답하지 않으면 kill', async () => {
    const polite = opModeRequest('Normal')
    await controller.init(polite, owner)
    await waitFor(() => of('phase').some((event) => event.phase === 'init'))
    await controller.disposeOwner(owner)
    expect(finished(polite.runId)).toMatchObject({ reason: 'shutdown' })
    expect(controller.hasProcess).toBe(false)

    const rude = opModeRequest('IgnoreShutdown')
    await controller.init(rude, owner)
    await waitFor(() => of('phase', rude.runId).some((event) => event.phase === 'init'))
    await controller.disposeOwner(owner)
    expect(finished(rude.runId)).toMatchObject({ reason: 'killed', detail: 'shutdownTimeout' })
  })

  it('준비 중(JVM을 띄우기 전)에 창이 닫히면 띄운 실행을 바로 정리하고 다른 창의 실행을 막지 않는다', async () => {
    let releaseJdk: () => void = () => undefined
    const jdkGate = new Promise<void>((resolve) => (releaseJdk = resolve))
    controller = make({ resolveJdk: () => jdkGate.then(() => JDK) })
    const closing = opModeRequest('Normal')
    const pending = controller.init(closing, owner)
    await new Promise((resolve) => setTimeout(resolve, 20))
    await controller.disposeOwner(owner)
    releaseJdk()
    expect(await pending).toMatchObject({ ok: false, code: 'failed' })
    await waitFor(() => !controller.hasProcess)

    const other = { send: (event: PlayEvent): void => void events.push(event) }
    const next = opModeRequest('Normal')
    expect(await controller.init(next, other)).toEqual({ ok: true })
    await waitFor(() => of('phase', next.runId).some((event) => event.phase === 'init'))
  })

  it('확인 실패: 열지 않은 루트, TeamCode 밖 경로, 잘못된 구성 경로, 없는 파일, JDK·사이드카 없음, 실행 실패', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'sandbot-controller-outside-'))
    try {
      expect(
        await controller.init(opModeRequest('Normal', { root: outside }), owner)
      ).toMatchObject({ ok: false, code: 'notAllowed' })
      expect(
        await controller.init(
          opModeRequest('Normal', {
            opMode: { className: 'x.Evil', path: 'src/main/java/../../Evil.java', flavor: 'TeleOp' }
          }),
          owner
        )
      ).toMatchObject({ ok: false, code: 'notAllowed' })
      expect(
        await controller.init(
          opModeRequest('Normal', { configPath: 'src/main/res/xml/robot.xml' }),
          owner
        )
      ).toMatchObject({ ok: false, code: 'notAllowed' })
      expect(await controller.init(opModeRequest('Missing'), owner)).toMatchObject({
        ok: false,
        code: 'missing'
      })
      const noJdk = make({ resolveJdk: async () => null })
      expect(await noJdk.init(opModeRequest('Normal'), owner)).toMatchObject({
        ok: false,
        code: 'noJdk'
      })
      const noSidecar = make({
        locateSidecar: async () => ({ ok: false, code: 'noSidecar', detail: 'not built' })
      })
      expect(await noSidecar.init(opModeRequest('Normal'), owner)).toEqual({
        ok: false,
        code: 'noSidecar',
        detail: 'not built'
      })
      const cannotSpawn = make({
        spawn: (_command, args, options) => spawnSidecar(join(dir, 'no-such-java'), args, options)
      })
      expect(await cannotSpawn.init(opModeRequest('Normal'), owner)).toMatchObject({
        ok: false,
        code: 'failed'
      })
      // JVM을 띄우기 전의 라이브러리 보고(빈 보고)만 왔다
      expect(events.map((event) => event.type)).toEqual(['libraryReport'])
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  })

  it('INIT은 확인을 지난 프로젝트의 코드 실행을 믿는다고 기억한다(등록기 목록이 본다), 확인 실패면 기억하지 않는다', async () => {
    const granted: string[] = []
    const trusting = make({
      grantCodeTrust: async (projectRoot) => void granted.push(projectRoot)
    })
    try {
      const outside = await mkdtemp(join(tmpdir(), 'sandbot-controller-outside-'))
      try {
        expect(
          await trusting.init(opModeRequest('Normal', { root: outside }), owner)
        ).toMatchObject({ ok: false, code: 'notAllowed' })
      } finally {
        await rm(outside, { recursive: true, force: true })
      }
      expect(await trusting.init({ runId: 'bad' }, owner)).toMatchObject({ code: 'notAllowed' })
      expect(await trusting.init(opModeRequest('Missing'), owner)).toMatchObject({
        code: 'missing'
      })
      expect(granted).toEqual([])

      // JDK가 없어 실행하지 못해도 사용자는 INIT으로 이 프로젝트의 코드를 실행하기로 했다
      const noJdk = make({
        resolveJdk: async () => null,
        grantCodeTrust: async (projectRoot) => void granted.push(projectRoot)
      })
      expect(await noJdk.init(opModeRequest('Normal', { root: `${root}/` }), owner)).toMatchObject({
        code: 'noJdk'
      })
      expect(granted).toEqual([root])

      // 기억하지 못해도(던짐) 실행은 한다
      const failing = make({
        grantCodeTrust: async () => {
          throw new Error('read-only userData')
        }
      })
      const request = opModeRequest('Normal')
      expect(await failing.init(request, owner)).toEqual({ ok: true })
      failing.command({ type: 'stop' }, owner)
      await waitFor(() => finished(request.runId) !== undefined)
      await failing.disposeAll()
    } finally {
      await trusting.disposeAll()
    }
  })

  it('컴파일 기준·라이브러리를 RunRequest에 싣고, 받는 중 STOP이면 cancelled', async () => {
    const report = { entries: [], gradle: [], compileSdk: 36, compileSdkMinor: 1, platform: null }
    const seen: string[] = []
    const platforms: unknown[] = []
    const ok = make({
      readGradle: async (projectRoot) => {
        seen.push(projectRoot)
        return {
          dependencies: [],
          repositories: [],
          compileSdk: 36,
          compileSdkMinor: 1,
          diagnostics: [],
          files: []
        }
      },
      // Gradle의 compileSdk와 부 버전(minorApiLevel)을 그대로 넘긴다
      resolvePlatform: async (projectRoot, compileSdk, compileSdkMinor) => {
        platforms.push([projectRoot, compileSdk, compileSdkMinor])
        return {
          ok: true,
          bootClasspath: [`/platform/android-${compileSdk}.${compileSdkMinor}.jar`],
          api: compileSdk,
          minor: compileSdkMinor,
          guessed: false
        }
      },
      resolveLibraries: async (request) => {
        request.progress({ phase: 'downloading', done: 1, total: 2, bytes: 10 })
        return {
          ok: true,
          report,
          compileClasspath: ['/cache/lib.jar'],
          libraryClasspath: ['/cache/lib.jar'],
          jarCoordinates: { '/cache/lib.jar': 'g:a:1' },
          diagnosticHint: () => null
        }
      }
    })
    const request = opModeRequest('Normal')
    expect(await ok.init(request, owner)).toEqual({ ok: true })
    expect(seen).toEqual([root])
    expect(platforms).toEqual([[root, 36, 1]])
    expect(of('libraryProgress', request.runId)).toMatchObject([
      { phase: 'downloading', done: 1, total: 2, bytes: 10 }
    ])
    expect(of('libraryReport', request.runId)).toMatchObject([
      { report: { ...report, platform: { api: 36, minor: 1, guessed: false } } }
    ])
    await waitFor(() => recorded.at(-1)!.sent.length > 0)
    expect(recorded.at(-1)!.sent[0]).toMatchObject({
      type: 'run',
      bootClasspath: ['/platform/android-36.1.jar'],
      compileClasspath: [FILES.sdkJar, '/cache/lib.jar'],
      libraryClasspath: ['/cache/lib.jar']
    })
    ok.command({ type: 'stop' }, owner)
    await waitFor(() => finished(request.runId) !== undefined)

    const noPlatform = make({
      resolvePlatform: async () => ({ ok: false, code: 'noAndroidSdk', detail: '' })
    })
    expect(await noPlatform.init(opModeRequest('Normal'), owner)).toEqual({
      ok: false,
      code: 'noAndroidSdk',
      detail: ''
    })

    let started!: () => void
    const waiting = new Promise<void>((resolve) => (started = resolve))
    const cancellable = make({
      resolveLibraries: (request) =>
        new Promise((resolve) => {
          started()
          request.signal.addEventListener('abort', () =>
            resolve({ ok: false, code: 'cancelled', detail: '' })
          )
        })
    })
    const pending = cancellable.init(opModeRequest('Normal'), owner)
    await waiting
    // 다른 창의 STOP은 무시한다
    cancellable.command({ type: 'stop' }, { send: () => undefined })
    cancellable.command({ type: 'stop' }, owner)
    expect(await pending).toEqual({ ok: false, code: 'cancelled', detail: '' })
  })

  it('Gradle 읽기·플랫폼 jar 중의 STOP·창 닫기도 INIT을 취소한다(라이브러리를 받거나 JVM을 띄우지 않는다)', async () => {
    let librariesCalled = 0
    // 고른 단계에서 멈춰 있는 컨트롤러(그 단계에 들어가면 reached, release로 계속)
    type Stage = 'gradle' | 'platform'
    const heldAt = (
      stage: Stage
    ): { controller: PlayController; reached: Promise<void>; release: () => void } => {
      let entered!: () => void
      const reached = new Promise<void>((resolve) => (entered = resolve))
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      const hold = async (at: Stage): Promise<void> => {
        if (at !== stage) return
        entered()
        await held
      }
      const controller = make({
        readGradle: async () => {
          await hold('gradle')
          return {
            dependencies: [],
            repositories: [],
            compileSdk: 30,
            compileSdkMinor: null,
            diagnostics: [],
            files: []
          }
        },
        resolvePlatform: async () => {
          await hold('platform')
          return {
            ok: true,
            bootClasspath: ['/platform/android-30.jar'],
            api: 30,
            minor: null,
            guessed: false
          }
        },
        resolveLibraries: async () => {
          librariesCalled++
          return {
            ok: true,
            report: {
              entries: [],
              gradle: [],
              compileSdk: 30,
              compileSdkMinor: null,
              platform: null
            },
            compileClasspath: [],
            libraryClasspath: [],
            jarCoordinates: {},
            diagnosticHint: () => null
          }
        }
      })
      return { controller, reached, release }
    }
    for (const stage of ['gradle', 'platform'] as const) {
      const { controller: held, reached, release } = heldAt(stage)
      const pending = held.init(opModeRequest('Normal'), owner)
      await reached
      // 다른 창의 STOP은 무시하고, 그 창의 STOP은 다음 단계로 가지 않게 한다
      held.command({ type: 'stop' }, { send: () => undefined })
      held.command({ type: 'stop' }, owner)
      release()
      expect(await pending).toEqual({ ok: false, code: 'cancelled', detail: '' })
    }
    // 창이 닫혀도(새로고침) 같다. 그 뒤 다른 창의 INIT은 busy가 아니다.
    const { controller: closing, reached, release } = heldAt('platform')
    const pending = closing.init(opModeRequest('Normal'), owner)
    await reached
    void closing.disposeOwner(owner)
    release()
    expect(await pending).toMatchObject({ ok: false })
    expect(librariesCalled).toBe(0)
    expect(spawned).toEqual([])
    expect(events.filter((event) => event.type === 'libraryReport')).toEqual([])
    const other = { send: (): void => undefined }
    const next = opModeRequest('Normal')
    expect(await closing.init(next, other)).toEqual({ ok: true })
    expect(librariesCalled).toBe(1)
    closing.command({ type: 'stop' }, other)
    await waitFor(() => !closing.hasProcess)
  })

  it('FTC Dashboard 대체를 쓰는데 사이드카 빌드에 그 jar가 없으면 noSidecar(JVM을 띄우지 않는다)', async () => {
    const resolved =
      (libraryClasspath: string[]): ControllerDeps['resolveLibraries'] =>
      async () => ({
        ok: true,
        report: {
          entries: [],
          gradle: [],
          compileSdk: null,
          compileSdkMinor: null,
          platform: null
        },
        compileClasspath: ['/cache/dashboard.jar'],
        libraryClasspath,
        jarCoordinates: {},
        diagnosticHint: () => null
      })
    const withoutJar = { ...FILES, dashboardJar: null }
    const missing = make({
      locateSidecar: async () => withoutJar,
      resolveLibraries: resolved(['/cache/rr.jar', dashboardJarPath(FILES.dir)])
    })
    const before = spawned.length
    const request = opModeRequest('Normal')
    expect(await missing.init(request, owner)).toEqual({
      ok: false,
      code: 'noSidecar',
      detail: 'sandbot-dashboard.jar not found'
    })
    expect(spawned.length).toBe(before)
    expect(of('libraryReport', request.runId)).toEqual([])

    // Dashboard를 쓰지 않는 실행은 그 jar 없이도 돈다
    const unused = make({
      locateSidecar: async () => withoutJar,
      resolveLibraries: resolved(['/cache/rr.jar'])
    })
    const other = opModeRequest('Normal')
    expect(await unused.init(other, owner)).toEqual({ ok: true })
    unused.command({ type: 'stop' }, owner)
    await waitFor(() => finished(other.runId) !== undefined)
  })

  it('라이브러리 해석이 끝난 뒤에 온 진행(쓰지 않게 된 버전의 미리 받기)은 보내지 않는다', async () => {
    let late: ((progress: LibraryProgress) => void) | null = null
    const lingering = make({
      resolveLibraries: async (request) => {
        request.progress({ phase: 'downloading', done: 1, total: 3, bytes: 10 })
        late = request.progress
        // 해석이 끝난 뒤(보고 뒤, JVM을 띄우는 동안) 늦게 끝난 미리 받기
        setTimeout(() => request.progress({ phase: 'downloading', done: 2, total: 3, bytes: 20 }))
        return {
          ok: true,
          report: {
            entries: [],
            gradle: [],
            compileSdk: null,
            compileSdkMinor: null,
            platform: null
          },
          compileClasspath: [],
          libraryClasspath: [],
          jarCoordinates: {},
          diagnosticHint: () => null
        }
      }
    })
    const request = opModeRequest('Normal')
    expect(await lingering.init(request, owner)).toEqual({ ok: true })
    late!({ phase: 'downloading', done: 3, total: 3, bytes: 30 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    const types = events
      .filter((event) => event.runId === request.runId)
      .map((event) => event.type)
      .filter((type) => type === 'libraryProgress' || type === 'libraryReport')
    expect(types).toEqual(['libraryProgress', 'libraryReport'])
    lingering.command({ type: 'stop' }, owner)
    await waitFor(() => finished(request.runId) !== undefined)
  })

  it('진짜 파이프에서도 가짜 시계로 페이스·일시 정지·Step이 맞다', async () => {
    const clock = new FakeClock()
    controller = make({ clock })
    const request = opModeRequest('SlowLoop')
    await controller.init(request, owner)
    const record = (): Recorded => recorded[0]
    const replies = (): number[] =>
      record()
        .sent.filter((message) => message.type === 'tickReply')
        .map((message) => (message.type === 'tickReply' ? message.tick : -1))
    // 틱 0은 바로(기준점), 틱 1은 가상 5 ms = 실제 5 ms 뒤
    await waitFor(() => replies().length === 1)
    await waitFor(() => record().ticksSeen === 2)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(replies()).toEqual([0])
    clock.advance(5)
    expect(replies()).toEqual([0, 1])
    // 일시 정지: 틱 2를 둔다
    controller.command({ type: 'pause', paused: true }, owner)
    await waitFor(() => record().ticksSeen === 3)
    clock.advance(1000)
    expect(replies()).toEqual([0, 1])
    // Step: SlowLoop는 4틱마다 loops가 는다(틱 0·4·8…). 틱 2부터 틱 4(loops 증가)까지 진행하고 멈춘다.
    controller.command({ type: 'step' }, owner)
    await waitFor(() => record().ticksSeen === 5)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(replies()).toEqual([0, 1, 2, 3])
    // START는 일시 정지를 풀고 다음 답에 실린다
    controller.command({ type: 'start' }, owner)
    clock.advance(5)
    const last = record()
      .sent.filter((message) => message.type === 'tickReply')
      .at(-1)
    expect(last).toMatchObject({ tick: 4, events: ['start'] })
    controller.command({ type: 'stop' }, owner)
    for (let i = 0; i < 400 && finished(request.runId) === undefined; i++) {
      clock.advance(5)
      await new Promise((resolve) => setTimeout(resolve, 2))
    }
    expect(finished(request.runId)).toMatchObject({ reason: 'stopped' })
  })

  it('요청의 세계 설명으로 실행마다 시뮬레이터를 만든다(없으면 빈 세계)', async () => {
    controller = make({ world: simulationWorld })
    const world: WorldSpec = {
      version: WORLD_SPEC_VERSION,
      // 'none' 시즌: 메인 경로 시험은 필드와 관계없다
      ...worldV4Defaults(),
      robot: {
        start: { x: 0.25, y: -0.5, yaw: 0.5 },
        footprint: [
          { x: 0.2, y: 0.2 },
          { x: -0.2, y: 0.2 },
          { x: -0.2, y: -0.2 }
        ],
        height: TEST_ROBOT_HEIGHT,
        body: testChassis()
      },
      batteryVoltage: 11.5,
      hubs: ['Control Hub'],
      motors: [
        {
          device: 'motor',
          modelTag: 'TetrixMotor',
          gearbox: 52,
          directionSign: 1,
          params: testMotorParams('TetrixMotor', 'default')
        }
      ],
      wheels: [],
      deadWheels: [],
      pinpoints: [],
      otos: [],
      imus: [],
      joints: []
    }
    const request = opModeRequest('Normal', { world })
    expect(await controller.init(request, owner)).toEqual({ ok: true })
    await waitFor(() => of('pose', request.runId).length > 0)
    expect(of('pose', request.runId)[0]).toMatchObject({
      x: 0.25,
      y: -0.5,
      yaw: 0.5,
      blocked: false
    })
    await waitFor(() => of('devices', request.runId).length > 0)
    // 모든 모터가 동역학 기어모터라 단자 전류도 보낸다(3c)
    expect(of('devices', request.runId)[0].inputs).toEqual({
      'Control Hub': { voltage: 11.5 },
      motor: { position: 0, velocity: 0, current: 0 }
    })
    const firstReply = recorded[0].sent.find((message) => message.type === 'tickReply')
    expect(firstReply).toMatchObject({
      inputs: {
        'Control Hub': { voltage: 11.5 },
        motor: { position: 0, velocity: 0, current: 0 }
      }
    })
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => finished(request.runId) !== undefined)

    // 세계 설명이 없으면 자세·입력이 없다
    const empty = opModeRequest('Normal')
    expect(await controller.init(empty, owner)).toEqual({ ok: true })
    await waitFor(() => of('devices', empty.runId).length > 0)
    expect(of('devices', empty.runId)[0].inputs).toEqual({})
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => finished(empty.runId) !== undefined)
    expect(of('pose', empty.runId)).toEqual([])
  })

  it('경기 관측기(6d-1): 요청의 match와 deps.match가 세션에 닿고, 요청에 없으면 match 이벤트가 없다', async () => {
    const calls: string[] = []
    const made: { request: unknown; world: unknown }[] = []
    const observer = {
      observe: (): void => void calls.push('observe'),
      stop: (): void => void calls.push('stop'),
      finish: (): void => void calls.push('finish'),
      clock: () => ({
        phase: 'teleop' as const,
        seconds: 0,
        periodRemaining: null,
        finalMinute: false
      }),
      score: () => emptyMatchScore(),
      drainEvents: () => []
    }
    const world: SimWorld = {
      step: () => ({}),
      pose: () => null,
      drainNotices: () => [],
      matchView: () => ({ pose: null, balls: null, hives: [], robotTouching: 0 }),
      atRest: () => true
    }
    controller = make({
      world: () => world,
      match: (request, madeWorld) => {
        made.push({ request: request.match, world: madeWorld })
        return request.match?.scoring
          ? { observer, stopTeleopAtEnd: request.match.stopTeleopAtEnd, teleopSeconds: 120 }
          : null
      }
    })
    const match = { alliance: 'blue', scoring: true, stopTeleopAtEnd: false } as const
    const request = opModeRequest('Normal', { match })
    expect(await controller.init(request, owner)).toEqual({ ok: true })
    await waitFor(() => of('devices', request.runId).length > 0)
    controller.command({ type: 'start' }, owner)
    await waitFor(() => of('phase').some((event) => event.phase === 'running'))
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => finished(request.runId) !== undefined)
    expect(made).toEqual([{ request: match, world }])
    const events = of('match', request.runId)
    expect(events.length).toBeGreaterThan(0)
    expect(events.at(-1)).toMatchObject({ final: true, runId: request.runId })
    expect(events.slice(0, -1).some((event) => event.final)).toBe(false)
    expect(calls.filter((call) => call === 'stop')).toEqual(['stop'])
    expect(calls.filter((call) => call === 'finish')).toEqual(['finish'])
    expect(calls.length).toBeGreaterThan(3)

    // match가 없는 요청: 팩토리가 관측기를 만들지 않아 match 이벤트가 없다
    const plain = opModeRequest('Normal')
    expect(await controller.init(plain, owner)).toEqual({ ok: true })
    await waitFor(() => of('devices', plain.runId).length > 0)
    controller.command({ type: 'stop' }, owner)
    await waitFor(() => finished(plain.runId) !== undefined)
    expect(of('match', plain.runId)).toEqual([])
    expect(made).toHaveLength(2)
    expect(made[1].request).toBeUndefined()
  })

  it('틀린 경기 관측기 설정은 실행 전에 거부한다', async () => {
    const request = opModeRequest('Normal', {
      match: { alliance: 'red', scoring: true, stopTeleopAtEnd: false, extra: 1 } as never
    })
    expect(await controller.init(request, owner)).toMatchObject({
      ok: false,
      code: 'notAllowed',
      detail: 'invalid request: match'
    })
    expect(spawned).toEqual([])
  })

  it('틀린 세계 설명은 실행 전에 거부한다', async () => {
    const request = opModeRequest('Normal', {
      world: { version: WORLD_SPEC_VERSION } as unknown as WorldSpec
    })
    expect(await controller.init(request, owner)).toMatchObject({
      ok: false,
      code: 'notAllowed',
      detail: 'invalid request: world: robot'
    })
    expect(spawned).toEqual([])
  })
})

describe('렌더러 입력 확인', () => {
  it('명령 모양', () => {
    expect(parseCommand({ type: 'start' })).toEqual({ type: 'start' })
    expect(parseCommand({ type: 'pause', paused: true })).toEqual({ type: 'pause', paused: true })
    expect(parseCommand({ type: 'pause' })).toBeNull()
    expect(parseCommand({ type: 'speed', speed: 'max' })).toEqual({ type: 'speed', speed: 'max' })
    expect(parseCommand({ type: 'speed', speed: -1 })).toBeNull()
    expect(parseCommand({ type: 'speed', speed: Number.NaN })).toBeNull()
    expect(parseCommand({ type: 'reboot' })).toBeNull()
    expect(parseCommand(null)).toBeNull()
  })

  it('게임패드는 정해진 필드만, 범위 안으로', () => {
    expect(sanitizeGamepad(null)).toBeNull()
    const pad = sanitizeGamepad({ a: true, b: 'yes', left_stick_x: 3, right_trigger: -1, evil: 1 })
    expect(pad).toMatchObject({ a: true, b: false, left_stick_x: 1, right_trigger: 0 })
    expect(pad && 'evil' in pad).toBe(false)
    expect(Object.keys(pad!).length).toBe(22)
  })
})
