import { describe, expect, it } from 'vitest'
import type { PlayMatchOptions } from '../../shared/play'
import { MatchObserver } from '../../shared/sim/match/matchObserver'
import type { FieldScoring, FieldSpec } from '../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../shared/sim/seasons/seasons'
import { ballWorldSpec } from '../../shared/sim/elements/elementTestkit'
import { PhysicsWorld } from '../../shared/sim/world'
import type { WorldSpec } from '../../shared/sim/worldSpec'
import type { ValidRequest } from './launch'
import { createSessionMatch } from './match'
import { EMPTY_WORLD, simulationWorld } from './world'

// 경기 관측기 만들기(6d-1, spec-6d1 §5.1): 개인 설정이 점수를 켰고, 세계가 matchView를 알고, 시즌에 득점표가 있을 때만.

// 시험용 득점표(값은 시즌 데이터와 같은 공식 값. 모양만 쓴다)
const SCORING: FieldScoring = {
  periods: { auto: 30, transition: 8, teleop: 120 },
  finalSeconds: 60,
  points: {
    leave: 3,
    parkAuto: 5,
    parkTeleop: 5,
    tipAuto: 20,
    tipTeleop: 20,
    cell: 2,
    flower: 2,
    bottomNectar: 5,
    garden: 1
  },
  fouls: { minor: 5, major: 20 },
  flowerVolume: { zLow: 0.133452, zHigh: 0.514452, radius: 0.0507 },
  cellCavity: {
    xBack: 0.239725,
    xMouth: 0.544982,
    yHalf: 0.256007,
    zFloor: -0.037287,
    zApex: 0.327137,
    roofSlope: 0.6389
  },
  leaveClearance: 0.001
}

// 득점표가 있는 시즌(지금 시즌 데이터에 득점표가 있어도 없어도 이 시험이 같은 조건을 만든다)
const withScoring = (season: FieldSpec['season']): FieldSpec => ({
  ...resolveSeason(season),
  scoring: SCORING
})
const withoutScoring = (season: FieldSpec['season']): FieldSpec => ({
  ...resolveSeason(season),
  scoring: null
})

const PKG = 'src/main/java/org/firstinspires/ftc/teamcode'

function request(
  match: PlayMatchOptions | undefined,
  options: { world?: WorldSpec | null; flavor?: 'TeleOp' | 'Autonomous' } = {}
): ValidRequest {
  const world = options.world === undefined ? ballWorldSpec() : options.world
  return {
    runId: 'run-1',
    root: '/proj',
    opMode: {
      className: 'org.firstinspires.ftc.teamcode.Drive',
      path: `${PKG}/Drive.java`,
      flavor: options.flavor ?? 'TeleOp',
      registeredName: null
    },
    configPath: null,
    configHash: null,
    settings: { speed: 1, jitter: 0, seed: 0, autoStopAutonomous: true, batteryVoltage: 12.5 },
    ...(match === undefined ? {} : { match }),
    world
  }
}

const ON: PlayMatchOptions = { alliance: 'red', scoring: true, stopTeleopAtEnd: false }

describe('createSessionMatch', () => {
  it('점수를 켰고 세계가 matchView를 알고 시즌에 득점표가 있으면 관측기와 TELEOP 길이를 준다', () => {
    const spec = ballWorldSpec()
    const match = createSessionMatch(
      request(ON, { world: spec }),
      new PhysicsWorld(spec),
      withScoring
    )
    expect(match).not.toBeNull()
    expect(match!.observer).toBeInstanceOf(MatchObserver)
    expect(match!.teleopSeconds).toBe(120)
    expect(match!.stopTeleopAtEnd).toBe(false)
    // 관측기는 실행의 얼라이언스·OpMode 종류로 만든다
    const observer = match!.observer as MatchObserver
    expect(observer.options).toEqual({ alliance: 'red', flavor: 'teleop', stopAtEnd: false })
    expect(observer.spec).toBe(spec)
    expect(observer.field.season).toBe('biobuzz')
  })

  it('얼라이언스·OpMode 종류·TeleOp 2:00 자동 정지가 관측기와 세션 옵션에 간다', () => {
    const spec = ballWorldSpec()
    const world = new PhysicsWorld(spec)
    const blueAuto = createSessionMatch(
      request({ alliance: 'blue', scoring: true, stopTeleopAtEnd: true }, { flavor: 'Autonomous' }),
      world,
      withScoring
    )!
    // Autonomous는 TeleOp 자동 정지가 뜻이 없다(30초 자동 정지가 따로 있다)
    expect((blueAuto.observer as MatchObserver).options).toEqual({
      alliance: 'blue',
      flavor: 'autonomous',
      stopAtEnd: false
    })
    expect(blueAuto.stopTeleopAtEnd).toBe(false)
    const teleop = createSessionMatch(
      request({ alliance: 'blue', scoring: true, stopTeleopAtEnd: true }),
      world,
      withScoring
    )!
    expect((teleop.observer as MatchObserver).options).toEqual({
      alliance: 'blue',
      flavor: 'teleop',
      stopAtEnd: true
    })
    expect(teleop.stopTeleopAtEnd).toBe(true)
  })

  it('요청에 match가 없거나 점수가 꺼져 있으면 관측기가 없다', () => {
    const spec = ballWorldSpec()
    const world = new PhysicsWorld(spec)
    expect(createSessionMatch(request(undefined), world, withScoring)).toBeNull()
    expect(
      createSessionMatch(
        request({ alliance: 'red', scoring: false, stopTeleopAtEnd: true }),
        world,
        withScoring
      )
    ).toBeNull()
  })

  it('시즌에 득점표가 없으면(`none`·득점표 null·모르는 시즌) 관측기가 없다', () => {
    const none = ballWorldSpec({ field: { season: 'none', hiveTipped: [false, false] } })
    expect(createSessionMatch(request(ON, { world: none }), new PhysicsWorld(none))).toBeNull()
    const spec = ballWorldSpec()
    expect(createSessionMatch(request(ON), new PhysicsWorld(spec), withoutScoring)).toBeNull()
    // 시즌 데이터가 득점표 키를 아예 두지 않아도 같다(계약의 optional)
    const bare = (season: FieldSpec['season']): FieldSpec => {
      const field = { ...resolveSeason(season) }
      delete field.scoring
      return field
    }
    expect(createSessionMatch(request(ON), new PhysicsWorld(spec), bare)).toBeNull()
  })

  it('세계가 없거나 matchView를 모르면 관측기가 없다(빈 세계, 세계 설명 없음)', () => {
    expect(createSessionMatch(request(ON, { world: null }), EMPTY_WORLD, withScoring)).toBeNull()
    expect(createSessionMatch(request(ON), EMPTY_WORLD, withScoring)).toBeNull()
    const spec = ballWorldSpec()
    const noView = { ...new PhysicsWorld(spec) } as never
    expect(createSessionMatch(request(ON), noView, withScoring)).toBeNull()
  })

  it('앱의 세계 팩토리(simulationWorld)가 만든 세계를 그대로 받는다', () => {
    const spec = ballWorldSpec()
    const match = createSessionMatch(
      request(ON, { world: spec }),
      simulationWorld(spec),
      withScoring
    )
    expect(match).not.toBeNull()
    expect(createSessionMatch(request(ON, { world: null }), simulationWorld(null))).toBeNull()
  })

  it('시즌 푸는 함수를 주지 않으면 시즌 데이터(resolveSeason)를 쓴다', () => {
    // 득점표가 시즌 데이터에 있으면 만들고, 없으면(계약 단계) 만들지 않는다 — 어느 쪽이든 시즌 데이터의 것
    const spec = ballWorldSpec()
    const match = createSessionMatch(request(ON, { world: spec }), new PhysicsWorld(spec))
    expect(match !== null).toBe(!!resolveSeason('biobuzz').scoring)
    if (match) expect(match.teleopSeconds).toBe(resolveSeason('biobuzz').scoring!.periods.teleop)
  })
})
