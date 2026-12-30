import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import { driveMatchRun, validRequest } from '../../../main/sidecar/matchSessionKit'
import { createSessionMatch } from '../../../main/sidecar/match'
import type { PlayEvent, PlayMatchOptions } from '../../../shared/play'
import type { DeviceValues } from '../../../shared/sidecarProtocol'
import { motorType, rotationSign } from '../../../shared/sim/motorTypes'
import type { Alliance, MatchScore } from '../../../shared/sim/match/types'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import { snapRobotToStart } from '../../../shared/sim/seasons/startPose'
import { PhysicsWorld } from '../../../shared/sim/world'
import { parseWorldSpec, type WorldSpec } from '../../../shared/sim/worldSpec'
import { cadRootTransform } from '../cad/alignment'
import { createComponent } from '../hardware/components'
import type { HardwareComponent, SceneObject, SceneObjects } from '../scene/model'
import { defaultWheel } from '../scene/wheel'
import { matchRequestFor, seasonHasScoring } from './matchOptions'
import { DEFAULT_PLAY_SETTINGS, type HiveState } from './playSettings'
import { withElements } from './worldElements'
import { buildWorldSpec, robotFootprint, runFieldOf, withRunField } from './worldSpec'

// 6d-1 통합 I1(spec-6d1 §8.7): 렌더러 빌더(buildWorldSpec + withRunField + withElements, INIT의 playActions.worldFor와 같은 순서)
// → JSON 왕복 → 메인과 같은 parseWorldSpec → PhysicsWorld + createSessionMatch가 만든 진짜 MatchObserver를 진짜 세션으로 돌린다.
// 관측기가 읽는 로봇 외곽·시작 배치 공의 자리·얼라이언스·시즌이 렌더러가 만든 세계 설명과 어긋나지 않는지 본다.

const SETTINGS = { batteryVoltage: 12.5 }
const keyT = ((key: string) => key) as unknown as TFunction
const START: HiveState = { red: 'start', blue: 'start' }
const BIOBUZZ = resolveSeason('biobuzz')
const INNER_HALF = BIOBUZZ.perimeter.innerHalf

// CAD 경계 상자(Y-up, 앞 = +Z): 로봇 X = CAD Z(−0.15…0.17), 로봇 Y = CAD X(−0.2…0.2) → 외곽 x ±0.16, y ±0.2 (18 in 정사각형이 아니다)
const BOUNDS = { min: [-0.2, 0, -0.15], max: [0.2, 0.3, 0.17] } as {
  min: [number, number, number]
  max: [number, number, number]
}

function motor(name: string, port: number): HardwareComponent {
  const base = createComponent('motor', [], () => `motor-${name}`)
  return { ...base, name, port }
}

function part(
  id: string,
  position: [number, number, number],
  extra: Partial<SceneObject>
): SceneObject {
  return {
    id,
    name: id,
    kind: 'part',
    parentId: 'R',
    transform: { position, rotation: [0, 0, 0] },
    visual: { type: 'mesh', geometryId: `g-${id}`, color: [1, 1, 1] },
    ...extra
  }
}

type Pose = { x: number; y: number; yaw: number }

// 바퀴 넷(모터 fl·fr·bl·br) + CAD 루트(경계 상자만, 형상 없음) 로봇. cadShiftX: CAD 루트를 로봇 +X로 옮김(정렬 직접 편집 = 비대칭 외곽)
function robotScene(pose: Pose, options: { cad?: boolean; cadShiftX?: number } = {}): SceneObjects {
  const objects: SceneObjects = {
    R: {
      id: 'R',
      name: 'Robot',
      kind: 'robot',
      parentId: null,
      transform: { position: [pose.x, pose.y, 0], rotation: [0, 0, pose.yaw] },
      hardware: {
        className: 'RobotHardware',
        configName: 'Robot',
        expansionHub: { enabled: false, address: 2 }
      }
    },
    drive: part('drive', [0, 0, 0.05], {
      components: [motor('fl', 0), motor('fr', 1), motor('bl', 2), motor('br', 3)]
    })
  }
  const corners: [string, number, number][] = [
    ['fl', 0.1, 0.1],
    ['fr', 0.1, -0.1],
    ['bl', -0.1, 0.1],
    ['br', -0.1, -0.1]
  ]
  for (const [name, wx, wy] of corners)
    objects[`W${name}`] = part(`W${name}`, [wx, wy, 0.05], {
      wheel: { ...defaultWheel('traction'), motor: `motor-${name}` }
    })
  if (options.cad !== false) {
    const transform = cadRootTransform(BOUNDS, { upAxis: '+Y', forwardAxis: '+Z' })
    const [px, py, pz] = transform.position
    objects.cad = {
      id: 'cad',
      name: 'robot.step',
      kind: 'assembly',
      parentId: 'R',
      transform: { ...transform, position: [px + (options.cadShiftX ?? 0), py, pz] },
      cad: {
        fileName: 'robot.step',
        absolutePath: '/cad/robot.step',
        upAxis: '+Y',
        forwardAxis: '+Z',
        bounds: BOUNDS,
        meshCount: 0,
        meshIndexing: 'source'
      }
    }
  }
  return objects
}

type Built = {
  spec: WorldSpec
  // 렌더러가 INIT에 보내는 match 설정(없으면 키 없음)
  match: PlayMatchOptions | undefined
  season: string
}

// INIT의 worldFor와 같은 조립 순서(센서 경고·잡음은 이 시험이 보는 것과 관계없다)
function build(
  objects: SceneObjects,
  options: {
    season?: string
    hive?: HiveState
    gameElements?: boolean
    alliance?: Alliance
    matchScore?: boolean
    autoStopTeleop?: boolean
  } = {}
): Built {
  const doc = { season: options.season ?? 'biobuzz' }
  const settings = {
    ...DEFAULT_PLAY_SETTINGS,
    alliance: options.alliance ?? 'red',
    matchScore: options.matchScore ?? true,
    autoStopTeleop: options.autoStopTeleop ?? false
  }
  const runField = runFieldOf(doc, options.hive ?? START, options.gameElements ?? true)
  const built = buildWorldSpec(objects, 'R', SETTINGS)
  const withField = withRunField(built, doc, runField, keyT)
  const result = withElements(withField, objects, 'R', runField, keyT)
  const parsed = parseWorldSpec(JSON.parse(JSON.stringify(result.spec)))
  if (typeof parsed === 'string') throw new Error(parsed)
  return {
    spec: parsed,
    match: matchRequestFor(settings, {
      hasWorld: true,
      seasonHasScoring: seasonHasScoring(runField.season)
    }),
    season: runField.season
  }
}

// 모든 모터가 같은 power로 "앞으로 구르는" 출력(허브 power = 굴림 × 형식 회전 부호 × 인스펙터 방향 부호)
function driveAll(spec: WorldSpec, rolling: number): Record<string, DeviceValues> {
  const out: Record<string, DeviceValues> = {}
  for (const m of spec.motors)
    out[m.device] = {
      mode: 'RUN_WITHOUT_ENCODER',
      power: rolling * rotationSign(motorType(m.modelTag)) * m.directionSign,
      velocity: null,
      enabled: true,
      zeroPower: 'BRAKE',
      targetPosition: null,
      encoderOffset: 0
    }
  return out
}

type MatchEventOf = Extract<PlayEvent, { type: 'match' }>
const lastMatch = (events: readonly PlayEvent[]): MatchEventOf => {
  const matches = events.filter((e): e is MatchEventOf => e.type === 'match')
  expect(matches.length).toBeGreaterThan(0)
  return matches[matches.length - 1]
}

function run(
  built: Built,
  options: {
    flavor?: 'TeleOp' | 'Autonomous'
    runTicks?: number
    outputs?: (k: number) => Record<string, DeviceValues>
  } = {}
): ReturnType<typeof driveMatchRun> {
  return driveMatchRun({
    world: new PhysicsWorld(built.spec),
    spec: built.spec,
    flavor: options.flavor ?? 'TeleOp',
    ...(built.match ? { match: built.match } : {}),
    runTicks: options.runTicks ?? 200,
    ...(options.outputs ? { outputs: options.outputs } : {})
  })
}

const score = (events: readonly PlayEvent[]): MatchScore => lastMatch(events).score

describe('I1: 빌더 → parseWorldSpec → 관측기 (로봇 외곽)', () => {
  it('세계 설명의 외곽이 빌더의 CAD 외곽이고(JSON 왕복 뒤에도), 관측기가 만들어진다', () => {
    const objects = robotScene({ x: 0, y: 0, yaw: 0 })
    const built = build(objects)
    expect(built.match).toEqual({ alliance: 'red', scoring: true, stopTeleopAtEnd: false })
    const footprint = robotFootprint(objects, 'R')
    expect(built.spec.robot.footprint).toEqual(footprint)
    // 18 in 정사각형이 아니다
    expect(footprint[0].x).toBeCloseTo(0.16, 9)
    expect(footprint[0].y).toBeCloseTo(-0.2, 9)
    const session = createSessionMatch(validRequest(built.spec, 'TeleOp', built.match), {
      matchView: () => null
    } as never)
    expect(session).not.toBeNull()
  })

  // PARK: 외곽이 자기 LOADING ZONE(빨강 [−1.1939, −0.59695] × [−1.79286, −1.51346])과 넓이가 있게 겹침. 외곽이 18 in 정사각형이면
  // 아래 모든 경우가 겹친다(그러니 관측기가 CAD 외곽을 읽어야만 구분된다)
  const PARK_CASES: {
    name: string
    options: { cadShiftX?: number }
    yaw: number
    miss: number
    hit: number
  }[] = [
    { name: 'x ±0.16 × y ±0.2, 요 0', options: {}, yaw: 0, miss: -0.43, hit: -0.45 },
    {
      name: 'CAD 루트를 +X로 0.05 옮긴 비대칭 외곽(x −0.11…0.21), 요 0',
      options: { cadShiftX: 0.05 },
      yaw: 0,
      miss: -0.48,
      hit: -0.49
    },
    { name: '요 90°(외곽이 돌아 x ±0.2)', options: {}, yaw: Math.PI / 2, miss: -0.39, hit: -0.4 }
  ]
  for (const item of PARK_CASES) {
    it(`PARK는 세계 설명의 외곽으로 센다: ${item.name}`, () => {
      const parked = (x: number, cad = true): number => {
        const built = build(robotScene({ x, y: -1.55, yaw: item.yaw }, { ...item.options, cad }))
        const result = run(built, { runTicks: 60 })
        return score(result.events).red.park
      }
      expect(parked(item.hit)).toBe(5)
      expect(parked(item.miss)).toBe(0)
      // 대조: CAD가 없는 18 in 정사각형 로봇은 같은 자리에서 구역에 걸친다(그러니 위 0은 관측기가 CAD 외곽을 읽었다는 뜻이다)
      expect(parked(item.miss, false)).toBe(5)
    }, 60_000)
  }

  it('얼라이언스 설정이 자기 LOADING ZONE을 고른다: 빨강 구역의 로봇은 빨강 설정이면 PARK, 파랑 설정이면 아니다(그 반대도)', () => {
    const inRed = robotScene({ x: -0.9, y: -1.6, yaw: 0 })
    const inBlue = robotScene({ x: 0.9, y: 1.6, yaw: Math.PI })
    const park = (objects: SceneObjects, alliance: Alliance): { red: number; blue: number } => {
      const result = run(build(objects, { alliance }), { runTicks: 60 })
      const final = lastMatch(result.events)
      expect(final.final).toBe(true)
      return { red: final.score.red.park, blue: final.score.blue.park }
    }
    expect(park(inRed, 'red')).toEqual({ red: 5, blue: 0 })
    expect(park(inRed, 'blue')).toEqual({ red: 0, blue: 0 })
    expect(park(inBlue, 'blue')).toEqual({ red: 0, blue: 5 })
    expect(park(inBlue, 'red')).toEqual({ red: 0, blue: 0 })
  }, 120_000)
})

describe('I1: G304 시작 프리셋 + LEAVE(Autonomous)', () => {
  const footprint = robotFootprint(robotScene({ x: 0, y: 0, yaw: 0 }), 'R')
  const preset = BIOBUZZ.startPresets.find((p) => p.key === 'redWallCenter')!
  const snapped = snapRobotToStart(footprint, preset, INNER_HALF)
  if (!snapped.ok) throw new Error('snap')
  const atWall = snapped.pose
  // 프리셋은 벽을 보는 면이 default(외곽 +X 앞 = 필드 +Y, 벽에서 멀어지는 쪽)라 앞으로 가면 벽을 떠난다

  it('스냅한 로봇은 START에서 벽에 닿는다(관측기의 간격 판정 ≤ 1 mm, 세계 설명의 외곽으로)', () => {
    expect(atWall.yaw).toBeCloseTo(Math.PI / 2, 12)
    // 요 90°로 외곽 x ±0.16 → 벽 쪽 꼭짓점이 벽 면
    expect(Math.abs(atWall.y)).toBeCloseTo(INNER_HALF - 0.16, 9)
  })

  const auto = (
    alliance: Alliance,
    pose: Pose,
    rolling: number,
    flavor: 'Autonomous' | 'TeleOp'
  ): ReturnType<typeof driveMatchRun> => {
    const built = build(robotScene(pose), { alliance })
    const outputs = (k: number): Record<string, DeviceValues> =>
      k >= 2 ? driveAll(built.spec, rolling) : {}
    return run(built, { flavor, runTicks: 140, outputs })
  }

  it('벽에 붙여 시작해 앞으로 떠나면 STOP에서 LEAVE 3점(자기 얼라이언스만)', () => {
    const result = auto('red', atWall, 0.6, 'Autonomous')
    const final = lastMatch(result.events)
    expect(final.final).toBe(true)
    expect(final.score.red.leave).toBe(3)
    expect(final.score.blue.leave).toBe(0)
    expect(final.score.red.total).toBeGreaterThanOrEqual(3)
    // 실제로 벽에서 떨어졌다(관측기가 틀린 외곽을 읽은 것이 아니다)
    const pose = result.world.pose()!
    expect(pose.y - atWall.y).toBeGreaterThan(0.05)
  }, 60_000)

  it('얼라이언스 설정이 파랑이면 같은 주행의 LEAVE 3점이 파랑 쪽에 붙는다', () => {
    const result = auto('blue', atWall, 0.6, 'Autonomous')
    const final = lastMatch(result.events)
    expect(final.score.red.leave).toBe(0)
    expect(final.score.blue.leave).toBe(3)
  }, 60_000)

  it('떠나지 않으면(START 때 벽에 닿은 채 그대로) LEAVE가 없다', () => {
    const result = auto('red', atWall, 0, 'Autonomous')
    expect(score(result.events).red.leave).toBe(0)
  }, 60_000)

  it('처음부터 벽에서 떨어져 시작하면 떠나도 LEAVE가 없다', () => {
    const away = { ...atWall, y: atWall.y + 0.05 }
    const result = auto('red', away, 0.6, 'Autonomous')
    expect(score(result.events).red.leave).toBe(0)
  }, 60_000)

  it('TeleOp 실행은 같은 주행이어도 LEAVE를 세지 않는다', () => {
    const result = auto('red', atWall, 0.6, 'TeleOp')
    expect(score(result.events).red.leave).toBe(0)
  }, 60_000)
})

describe('I1: 시작 배치 공은 놓인 자리에서 센다', () => {
  // 로봇은 빨강 벽 가운데에 서 있고(프리로드는 자동 배치) TeleOp 1 s 뒤 STOP
  const robotAt = robotScene({ x: -0.04, y: -1.63, yaw: Math.PI / 2 })

  it('GARDEN: 빨강·파랑 각 POLLEN 4개(TeleOp 열 4점, Autonomous 열 0점)', () => {
    const built = build(robotAt)
    const teleop = score(run(built, { runTicks: 200 }).events)
    expect(teleop.red).toMatchObject({ gardenCount: 4, gardenPoints: 4 })
    expect(teleop.blue).toMatchObject({ gardenCount: 4, gardenPoints: 4 })
    const auto = score(run(built, { flavor: 'Autonomous', runTicks: 200 }).events)
    expect(auto.red).toMatchObject({ gardenCount: 4, gardenPoints: 0 })
    expect(auto.blue).toMatchObject({ gardenCount: 4, gardenPoints: 0 })
  }, 120_000)

  it('FLOWER 기둥의 POLLEN만으로는 소유자가 없고 0점이다(NECTAR가 꼭대기에 있어야 얼라이언스가 가진다)', () => {
    const built = build(robotAt)
    const { red, blue } = score(run(built, { runTicks: 200 }).events)
    for (const side of [red, blue]) {
      expect(side.flowersOwned).toBe(0)
      expect(side.flowerPoints).toBe(0)
      expect(side.bottomNectar).toBe(0)
    }
  }, 60_000)

  // hiveCell: 위로 향한 CELL마다 NECTAR 셋(HIVE 시작 상태에 따라 CELL이 바뀌어도 셋씩)
  const STATES: [string, HiveState][] = [
    ['둘 다 넘어가지 않음', { red: 'start', blue: 'start' }],
    ['빨강만 넘어감', { red: 'tipped', blue: 'start' }],
    ['파랑만 넘어감', { red: 'start', blue: 'tipped' }],
    ['둘 다 넘어감', { red: 'tipped', blue: 'tipped' }]
  ]
  for (const [name, hive] of STATES) {
    it(`CELL: HIVE 시작 상태(${name})에서 위로 향한 CELL의 NECTAR 3개씩 = 얼라이언스마다 CELL 6점, TIP은 세지 않는다`, () => {
      const built = build(robotAt, { hive })
      const { red, blue } = score(run(built, { runTicks: 200 }).events)
      expect(red).toMatchObject({ cellCount: 3, cellPoints: 6, tipsTeleop: 0, tipPoints: 0 })
      expect(blue).toMatchObject({ cellCount: 3, cellPoints: 6, tipsTeleop: 0, tipPoints: 0 })
    }, 60_000)
  }

  it('경기 요소를 끄면(gameElements false) 공이 없어 공 항목이 모두 0이다(관측기는 있다)', () => {
    const built = build(robotAt, { gameElements: false })
    expect(built.spec.elements).toBeUndefined()
    expect(built.match).toMatchObject({ scoring: true })
    const result = run(built, { runTicks: 120 })
    expect(result.observer).not.toBeNull()
    const { red, blue } = score(result.events)
    for (const side of [red, blue]) {
      expect(side.gardenCount).toBe(0)
      expect(side.cellCount).toBe(0)
      expect(side.flowerPoints).toBe(0)
      expect(side.total).toBe(0)
    }
  }, 60_000)
})

describe('I1: 시즌·설정 변화', () => {
  const robotAt = robotScene({ x: -0.04, y: -1.63, yaw: Math.PI / 2 })

  it("시즌 'none'(득점표 없음)이면 렌더러가 match를 보내지 않고, 보내도 호스트가 관측기를 만들지 않는다", () => {
    const built = build(robotAt, { season: 'none' })
    expect(built.season).toBe('none')
    expect(built.match).toBeUndefined()
    const forced = { alliance: 'red', scoring: true, stopTeleopAtEnd: false } as const
    const result = driveMatchRun({
      world: new PhysicsWorld(built.spec),
      spec: built.spec,
      match: forced,
      runTicks: 100
    })
    expect(result.observer).toBeNull()
    expect(result.events.some((e) => e.type === 'match')).toBe(false)
  }, 60_000)

  it('모르는 시즌 문자열은 none처럼 처리한다(관측기 없음)', () => {
    const built = build(robotAt, { season: 'decode2027' })
    expect(built.season).toBe('none')
    expect(built.match).toBeUndefined()
  })

  it('점수 켜기를 끄면 scoring false를 보내고 관측기도 match 이벤트도 없다', () => {
    const built = build(robotAt, { matchScore: false })
    expect(built.match).toEqual({ alliance: 'red', scoring: false, stopTeleopAtEnd: false })
    const result = run(built, { runTicks: 100 })
    expect(result.observer).toBeNull()
    expect(result.events.some((e) => e.type === 'match')).toBe(false)
  }, 60_000)

  it('TeleOp 자동 정지 설정은 그대로 전달되고 Autonomous 실행에서는 꺼진다', () => {
    const built = build(robotAt, { autoStopTeleop: true })
    expect(built.match).toEqual({ alliance: 'red', scoring: true, stopTeleopAtEnd: true })
    const teleop = createSessionMatch(validRequest(built.spec, 'TeleOp', built.match), {
      matchView: () => null
    } as never)
    expect(teleop?.stopTeleopAtEnd).toBe(true)
    expect(teleop?.teleopSeconds).toBe(120)
    const auto = createSessionMatch(validRequest(built.spec, 'Autonomous', built.match), {
      matchView: () => null
    } as never)
    expect(auto?.stopTeleopAtEnd).toBe(false)
  })
})
