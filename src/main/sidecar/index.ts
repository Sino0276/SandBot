import { app, ipcMain, shell, type WebContents } from 'electron'
import { mkdir, mkdtemp, readdir, rm, stat } from 'fs/promises'
import { join } from 'path'
import { IPC } from '../../shared/ipc'
import type { PlayEvent } from '../../shared/play'
import { resolveAndroidPlatform } from '../androidSdk'
import { defaultCodeTrustStore, registerCodeTrustIpc } from '../codeTrust'
import { readProjectGradle } from '../gradleSource'
import { resolveActiveJdk } from '../jdk'
import { electronHttpGet } from '../libraries/electronHttp'
import { gradleUserHome } from '../libraries/gradleCache'
import { createLibraryResolver } from '../libraries'
import { scanOpModes } from '../opModes'
import { RegisteredOpModes, setRegisteredOpModes } from '../registeredOpModes'
import { PlayController, type ControllerDeps, type PlayOwner } from './controller'
import { dashboardJarPath, readSidecarFiles, SIM_FILES_DIR, simFirstFolder } from './launch'
import { createSessionHumanPlayer } from './humanPlayer'
import { createSessionMatch } from './match'
import { spawnSidecar } from './process'
import { revealSimFile } from './simFiles'
import { simulationWorld } from './world'

// 실행(Play) IPC: playInit·playCommand·playGamepads와 렌더러로 가는 playEvent. 사이드카 빌드 결과는 배포 앱이면
// resources/sidecar(electron-builder의 extraResources), 개발 중이면 저장소의 resources/sidecar(pnpm build:sidecar가
// 쓴다)이고, SANDBOT_SIDECAR_DIR로 다른 빌드를 가리킬 수 있다(stepConverter.ts와 같은 방식). 등록기 OpMode 목록
// (registeredOpModes.ts, IPC는 opModes.ts)도 같은 준비(사이드카·JDK·Gradle·플랫폼·라이브러리)와 모의 저장소를 쓰고, 코드 실행
// 동의(codeTrust.ts, IPC grantCodeTrust)를 함께 본다.

export function sidecarDir(): string {
  if (app.isPackaged) return join(process.resourcesPath, 'sidecar')
  if (process.env.SANDBOT_SIDECAR_DIR) return process.env.SANDBOT_SIDECAR_DIR
  return join(app.getAppPath(), 'resources', 'sidecar')
}

// 사이드카의 작업 폴더(팀 코드가 상대 경로로 파일을 쓰면 여기에 남는다). 실행마다 빈 폴더를 만들고 끝나면 지운다.
const RUN_DIR = 'sidecar-run'
// 비정상 종료로 남은 폴더는 하루가 지나면 지운다(다른 SandBot 창이 실행 중일 수 있다)
const STALE_RUN_MS = 24 * 60 * 60 * 1000

async function sweepRunDirs(root: string): Promise<void> {
  const names = await readdir(root).catch(() => [] as string[])
  const now = Date.now()
  for (const name of names.filter((n) => n.startsWith('run-'))) {
    const path = join(root, name)
    const info = await stat(path).catch(() => null)
    if (info && now - info.mtimeMs > STALE_RUN_MS)
      await rm(path, { recursive: true, force: true }).catch(() => undefined)
  }
}

// 앱을 끝낼 때 사이드카를 정리하는 데 기다리는 최대 시간
const QUIT_WAIT_MS = 3000

export function registerPlayIpc(): void {
  const runRoot = join(app.getPath('userData'), RUN_DIR)
  void sweepRunDirs(runRoot)

  // 프로젝트마다의 모의 저장소(AppUtil.ROOT_FOLDER): 실행과 등록기 목록이 같은 폴더를 본다
  const simRoot = join(app.getPath('userData'), SIM_FILES_DIR)
  const makeFirstFolder = (projectRoot: string): Promise<string> =>
    simFirstFolder(simRoot, projectRoot)
  const deps: ControllerDeps = {
    resolveJdk: () => resolveActiveJdk(),
    locateSidecar: () => readSidecarFiles(sidecarDir()),
    spawn: spawnSidecar,
    makeRunDir: async () => {
      await mkdir(runRoot, { recursive: true })
      return mkdtemp(join(runRoot, 'run-'))
    },
    removeRunDir: (dir) => rm(dir, { recursive: true, force: true }),
    platform: process.platform,
    env: process.env,
    readGradle: (projectRoot) => readProjectGradle(projectRoot),
    resolvePlatform: (projectRoot, compileSdk, compileSdkMinor) =>
      resolveAndroidPlatform(projectRoot, compileSdk, compileSdkMinor),
    // 팀 Gradle의 라이브러리: SandBot 라이브러리 캐시 → Android Studio의 Gradle 캐시 → 허용 저장소(src/main/libraries).
    // FTC Dashboard는 실행 때 사이드카 폴더의 SandBot 구현으로 바꾼다.
    resolveLibraries: createLibraryResolver({
      cacheDir: join(app.getPath('userData'), 'library-cache'),
      gradleHome: gradleUserHome(process.env),
      http: electronHttpGet,
      dashboardJar: dashboardJarPath(sidecarDir())
    })
  }
  // 프로젝트 코드 실행 동의: 등록기 목록은 믿은 프로젝트만 읽고, INIT(같은 코드를 실행한다)은 그 프로젝트를 믿는다고 기억한다
  const codeTrust = defaultCodeTrustStore()
  registerCodeTrustIpc(codeTrust)
  const registered = new RegisteredOpModes({
    ...deps,
    scan: scanOpModes,
    makeFirstFolder,
    isCodeTrusted: (projectRoot) => codeTrust.isTrusted(projectRoot)
  })
  setRegisteredOpModes(registered)
  const controller = new PlayController({
    ...deps,
    world: simulationWorld,
    // 경기 관측기(6d-1): 개인 설정이 켰고 시즌에 득점표가 있을 때만(match.ts)
    match: createSessionMatch,
    // 사람 선수 NECTAR(6d-2): 개인 설정이 켰고 세계 설명에 묶음 humanPlayer가 있을 때만(humanPlayer.ts)
    humanPlayer: createSessionHumanPlayer,
    makeFirstFolder,
    registrars: (root) => registered.registrarsFor(root),
    registeredPreselect: (root, name) => registered.preselectTeleOp(root, name),
    grantCodeTrust: async (projectRoot) => void (await codeTrust.grant(projectRoot))
  })

  // 창마다 같은 owner 객체(명령이 실행을 시작한 창의 것인지 본다)
  const owners = new WeakMap<WebContents, PlayOwner>()
  const ownerOf = (contents: WebContents): PlayOwner => {
    const known = owners.get(contents)
    if (known) return known
    const owner: PlayOwner = {
      send: (event: PlayEvent) => {
        if (!contents.isDestroyed()) contents.send(IPC.playEvent, event)
      }
    }
    owners.set(contents, owner)
    // 창이 닫히거나 렌더러가 죽거나 새로고침되면 그 창의 실행을 정리한다
    const dispose = (): void => void controller.disposeOwner(owner)
    contents.once('destroyed', dispose)
    contents.on('render-process-gone', dispose)
    contents.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) dispose()
    })
    return owner
  }

  ipcMain.handle(IPC.playInit, (event, request: unknown) =>
    controller.init(request, ownerOf(event.sender))
  )
  ipcMain.on(IPC.playCommand, (event, command: unknown) =>
    controller.command(command, ownerOf(event.sender))
  )
  ipcMain.on(IPC.playGamepads, (event, gamepads: unknown) =>
    controller.gamepads(gamepads, ownerOf(event.sender))
  )
  // Console의 Road Runner 튜닝 결과 줄: 그 프로젝트의 모의 저장소 안 파일만 파일 관리자에서 보인다
  ipcMain.handle(IPC.revealSimFile, (_event, root: unknown, file: unknown) =>
    revealSimFile(simRoot, root, file, (path) => shell.showItemInFolder(path))
  )

  // 앱을 끝내기 전에 사이드카를 정리한다(shutdown → 잠깐 기다림 → kill). 남은 JVM이 없으면 바로 끝난다.
  let quitting = false
  app.on('will-quit', (event) => {
    if (quitting || !controller.hasProcess) return
    quitting = true
    event.preventDefault()
    const wait = new Promise<void>((resolve) => setTimeout(resolve, QUIT_WAIT_MS))
    void Promise.race([controller.disposeAll(), wait]).finally(() => app.quit())
  })
}
