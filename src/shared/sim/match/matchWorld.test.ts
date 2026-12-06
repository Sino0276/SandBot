import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { HALF, mecanum, outputs, robotSpec, ZERO } from '../driveTestkit'
import { ball, ballWorldSpec } from '../elements/elementTestkit'
import { loadStates } from '../elements/hiveTestkit'
import { elementSpawns, restBodyFrames } from '../elements/spawn'
import { resolveSeason } from '../seasons/seasons'
import { PhysicsWorld, type PhysicsWorldOptions } from '../world'
import type { SimCollider, SimJointSpec, WorldSpec } from '../worldSpec'
import { MatchObserver } from './matchObserver'
import { BIOBUZZ, FLOWER_AXES, TICK } from './matchTestkit'
import type { AllianceScore, MatchFlavor, MatchView } from './types'

// 6d-1 실제 PhysicsWorld가 내는 MatchView·atRest()와 그것을 먹는 경기 관측기(spec-6d1 §2·§8.4): 접근자가 읽기만 하는지(차분),
// 실제 공·HIVE에서 점수·사건이 나오는지. 가짜 MatchView 시험은 matchObserver.test.ts

const sumOf = (s: AllianceScore): number =>
  s.leave +
  s.park +
  s.tipPoints +
  s.cellPoints +
  s.flowerPoints +
  s.bottomNectarPoints +
  s.gardenPoints +
  s.foulPoints

const biobuzzField: WorldSpec['field'] = { season: 'biobuzz', hiveTipped: [false, false] }

// 로봇 섀시 3D 충돌체(상자 18 in × 높이 0.2 m): 공이 로봇에 닿으려면 충돌체가 있어야 한다
const chassisBox: SimCollider = {
  kind: 'box',
  center: { x: 0, y: 0, z: 0.1 },
  rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  half: { x: HALF, y: HALF, z: 0.1 },
  friction: 0.4
}

// 바퀴 로봇(메카넘 넷) + 섀시 충돌체 + 경기 요소 묶음
function wheeledSpec(
  start: { x: number; y: number; yaw: number },
  groups: ('garden' | 'flower' | 'hiveCell')[]
): WorldSpec {
  const base = robotSpec({ start }, { field: biobuzzField })
  return {
    ...base,
    robot: { ...base.robot, start, colliders: [chassisBox] },
    elements: { groups, preloads: [] }
  }
}

const hiveTipSetup = (): { spec: WorldSpec; options: PhysicsWorldOptions } => ({
  spec: ballWorldSpec({ elements: { groups: [], preloads: [] } }),
  options: {
    elements: { initial: loadStates(BIOBUZZ, { nectar: 3, pollen: 3 }, { toss: true }) }
  }
})

describe('PhysicsWorld.matchView()', () => {
  it('경기 요소가 없는 세계: 공 층 null, HIVE 없음, 로봇에 닿은 공 0. pose()와 같은 자세, 같은 객체를 다시 채운다', () => {
    const world = new PhysicsWorld(robotSpec({ start: { x: -1.2, y: 0.3, yaw: 0.4 } }))
    world.step(0, {})
    const view = world.matchView()
    expect(view.balls).toBeNull()
    expect(view.hives).toEqual([])
    expect(view.robotTouching).toBe(0)
    const pose = world.pose()
    expect(view.pose).toEqual(pose)
    expect(view.pose).toMatchObject({ x: -1.2, y: 0.3, yaw: 0.4, blocked: false })
    for (let k = 1; k <= 20; k++) world.step(k * TICK, outputs(mecanum(0.3, 0, 0)))
    const again = world.matchView()
    expect(again).toBe(view)
    expect(again.pose).toEqual(world.pose())
    expect(again.pose!.x).toBeGreaterThan(-1.2)
  })

  it('BIOBUZZ 모든 묶음: HIVE는 FieldSpec 순서(빨강 → 파랑)·시작 각·잠듦, 공 층은 시작 배치와 같다', () => {
    const world = new PhysicsWorld(
      ballWorldSpec({ elements: { groups: ['garden', 'flower', 'hiveCell'], preloads: [] } })
    )
    world.step(0, {})
    const view = world.matchView()
    expect(view.hives.map((h) => h.key)).toEqual(['hiveRed', 'hiveBlue'])
    expect(view.hives.map((h) => h.angle)).toEqual([
      BIOBUZZ.hives[0].startAngle,
      BIOBUZZ.hives[1].startAngle
    ])
    expect(view.hives.every((h) => h.tips === 0 && h.asleep)).toBe(true)
    const spawns = elementSpawns(
      BIOBUZZ,
      { groups: ['garden', 'flower', 'hiveCell'], preloads: [] },
      { x: -1.5, y: 1.5, yaw: 0 },
      restBodyFrames([]),
      [false, false]
    )
    const balls = view.balls!
    expect(balls.count).toBe(spawns.length)
    expect(spawns).toHaveLength(8 + 16 + 6)
    expect([...balls.kinds]).toEqual(spawns.map((s) => s.kind))
    spawns.forEach((s, i) => {
      expect(balls.centers[3 * i]).toBe(s.position.x)
      expect(balls.centers[3 * i + 2]).toBe(s.position.z)
    })
    // 시작 배치는 모두 잠든 채다(비트 1), 필드 밖(비트 2)은 없다
    expect([...balls.flags].every((f) => f === 1)).toBe(true)
  })

  it('경기 요소가 있어도 공이 하나도 없으면 공 층은 null이다', () => {
    const world = new PhysicsWorld(ballWorldSpec({ elements: { groups: [], preloads: [] } }))
    world.step(0, {})
    expect(world.matchView().balls).toBeNull()
  })

  it('robotTouching: 바퀴 로봇 옆면에 닿은 공만 센다(멀리 있는 공·같은 공의 여러 접촉은 하나)', () => {
    const r = 0.03555
    const spec = wheeledSpec({ x: 0, y: 0, yaw: 0 }, [])
    const touching = ball('pollen', { x: HALF + r - 0.0005, y: 0, z: r })
    const far = ball('pollen', { x: 0.9, y: 0.9, z: r })
    const world = new PhysicsWorld(spec, { elements: { initial: [touching, far] } })
    let seen = 0
    for (let k = 0; k < 40; k++) {
      world.step(k * TICK, outputs({}))
      seen = Math.max(seen, world.matchView().robotTouching)
    }
    expect(seen).toBe(1)
    const none = new PhysicsWorld(spec, { elements: { initial: [far] } })
    none.step(0, outputs({}))
    expect(none.matchView().robotTouching).toBe(0)
  })

  it('robotTouching: 고정 기저(바퀴 없음) 로봇은 움직이는 몸체가 아니라 세지 않는다', () => {
    const r = 0.03555
    const spec = ballWorldSpec({
      elements: { groups: [], preloads: [] },
      robot: {
        ...ballWorldSpec().robot,
        start: { x: 0, y: 0, yaw: 0 },
        colliders: [chassisBox]
      }
    })
    const world = new PhysicsWorld(spec, {
      elements: { initial: [ball('pollen', { x: HALF + r - 0.0005, y: 0, z: r })] }
    })
    for (let k = 0; k < 40; k++) world.step(k * TICK, {})
    expect(world.matchView().robotTouching).toBe(0)
  })
})

describe('PhysicsWorld.atRest()', () => {
  it('서 있는 로봇은 쉬고, 달리는 동안은 쉬지 않고, 멈추고 나면 다시 쉰다', () => {
    const world = new PhysicsWorld(robotSpec())
    world.step(0, outputs({}))
    expect(world.atRest()).toBe(true)
    let k = 1
    for (; k <= 60; k++) world.step(k * TICK, outputs(mecanum(0.4, 0, 0)))
    expect(world.atRest()).toBe(false)
    // 요 회전만 해도 쉬지 않는다
    for (; k <= 120; k++) world.step(k * TICK, outputs(mecanum(0, 0, 0.4)))
    expect(world.atRest()).toBe(false)
    for (; k <= 600; k++) world.step(k * TICK, outputs({}))
    expect(world.atRest()).toBe(true)
  })

  it('공: 떨어지는 동안은 쉬지 않고 FLOWER 기둥 위에 얹혀 자리를 잡으면(모양을 되찾는 중이어도) 쉰다', () => {
    const f = resolveSeason('biobuzz')
    const spawns = elementSpawns(
      f,
      { groups: ['flower'], preloads: [] },
      { x: 0, y: 0, yaw: 0 },
      restBodyFrames([]),
      [false, false]
    )
    const axis = FLOWER_AXES[9]
    const world = new PhysicsWorld(
      ballWorldSpec({ elements: { groups: ['flower'], preloads: [] } }),
      { elements: { initial: [...spawns, ball('nectarRed', { x: axis.x, y: axis.y, z: 0.7 })] } }
    )
    world.step(0, {})
    // 처음에는 위에서 떨어질 NECTAR 하나가 깨어 있다
    expect(world.atRest()).toBe(false)
    let restedAt = -1
    for (let k = 1; k <= 800 && restedAt < 0; k++) {
      world.step(k * TICK, {})
      if (world.atRest()) restedAt = k
    }
    // 0.17 s에 안으로 들어오고 곧 얹힌다: 쉬는 것은 0.5 s 느린 뒤라 1 s 안팎이다
    expect(restedAt).toBeGreaterThan(100)
    expect(restedAt).toBeLessThan(500)
    // 쉬었다고 했으면 그 뒤로도 쉰다
    for (let k = restedAt + 1; k < restedAt + 100; k++) {
      world.step(k * TICK, {})
      expect(world.atRest()).toBe(true)
    }
  })

  it('HIVE: 넘어가는 동안은 쉬지 않고, 반대 멈춤에 닿아 잠들면 쉰다', () => {
    const { spec, options } = hiveTipSetup()
    const world = new PhysicsWorld(spec, options)
    let wasMoving = false
    let rested = -1
    for (let k = 0; k < 1200; k++) {
      world.step(k * TICK, {})
      const moving = (world.hiveSnapshot() ?? []).some((h) => !h.asleep)
      if (moving) {
        wasMoving = true
        // 움직이는 HIVE가 있으면 쉬는 것이 아니다
        expect(world.atRest()).toBe(false)
      }
      if (wasMoving && rested < 0 && world.atRest()) rested = k
    }
    expect(wasMoving).toBe(true)
    expect(rested).toBeGreaterThan(0)
    expect(world.hiveSnapshot()![0]).toMatchObject({ tips: 1, asleep: true })
  })

  it('관절이 움직이는 동안은 쉬지 않고 한계에 박혀 멈추면 쉰다', () => {
    // 로봇 위 수평 축(y)에 달린 무거운 팔: 편집 자세 q = 0에서 팔이 수평이라 중력에 내려앉아 위 한계에서 멈춘다
    const joint: SimJointSpec = {
      parent: -1,
      type: 'revolute',
      origin: { position: { x: 0, y: 0, z: 0.3 }, rotation: ZERO },
      axis: { x: 0, y: 1, z: 0 },
      limits: { lower: -1, upper: 1 },
      body: { mass: 1, centerOfMass: { x: 0.2, y: 0, z: 0 }, inertia: [1e-3, 1e-3, 1e-3, 0, 0, 0] },
      friction: { coulomb: 0.02, viscous: 1 },
      spring: null,
      drive: { kind: 'none' },
      switches: []
    }
    const world = new PhysicsWorld({ ...robotSpec(), joints: [joint] })
    world.step(0, outputs({}))
    expect(world.atRest()).toBe(true)
    let moving = 0
    let before = world.pose().joints![0]
    for (let k = 1; k <= 1000; k++) {
      world.step(k * TICK, outputs({}))
      const q = world.pose().joints![0]
      if (Math.abs(q - before) / (TICK / 1e9) > 0.1) {
        moving++
        expect(world.atRest()).toBe(false)
      }
      before = q
    }
    // 처음에는 분명히 움직였고(수십 틱), 한계(+1 rad)에 박혀 멈춘 지금은 쉰다
    expect(moving).toBeGreaterThan(20)
    expect(world.pose().joints![0]).toBeCloseTo(1, 3)
    expect(world.atRest()).toBe(true)
  })
})

// ---- 읽기만 한다: 접근자를 부르는 실행과 부르지 않는 실행이 바이트까지 같다 ----

function traceOf(
  spec: WorldSpec,
  options: PhysicsWorldOptions,
  out: (k: number) => ReturnType<typeof outputs>,
  ticks: number,
  probe: boolean
): { hash: string; touching: number } {
  const world = new PhysicsWorld(spec, options)
  const rows: unknown[] = []
  let held: MatchView | null = null
  let touching = 0
  for (let k = 0; k < ticks; k++) {
    if (probe && k > 0) world.atRest()
    const input = world.step(k * TICK, out(k))
    if (probe) {
      const view = world.matchView()
      held ??= view
      touching = Math.max(touching, view.robotTouching)
      // 같은 틱에 여러 번 불러도, 반대로 쥐고 있던 객체를 다시 읽어도 달라지지 않는다
      world.matchView()
      world.atRest()
      world.atRest()
      expect(held).toBe(view)
    }
    rows.push([
      k,
      input,
      world.pose(),
      world.supportLoads(),
      world.drainNotices(),
      world.elementSnapshot(),
      world.hiveSnapshot(),
      world.gameState()
    ])
  }
  return { hash: createHash('sha256').update(JSON.stringify(rows)).digest('hex'), touching }
}

describe('접근자는 읽기만 한다(차분 시험)', () => {
  it('HIVE 넘어감 장면: matchView·atRest를 틱마다 여러 번 불러도 출력이 같다', () => {
    const { spec, options } = hiveTipSetup()
    const plain = traceOf(spec, options, () => ({}), 500, false)
    const probed = traceOf(spec, options, () => ({}), 500, true)
    expect(probed.hash).toBe(plain.hash)
  }, 120_000)

  it('바퀴 로봇이 GARDEN 공을 밀고 가는 장면(로봇에 닿은 공 센기 포함): 출력이 같다', () => {
    const spec = wheeledSpec({ x: 1.2, y: -1.55, yaw: 0 }, ['garden'])
    const out = (k: number): ReturnType<typeof outputs> =>
      outputs(k * TICK < 2_000_000_000 ? mecanum(0.4, 0, 0) : mecanum(-0.2, 0, 0))
    const plain = traceOf(spec, {}, out, 700, false)
    const probed = traceOf(spec, {}, out, 700, true)
    expect(probed.hash).toBe(plain.hash)
    // 이 장면이 실제로 로봇이 공에 닿는 경로를 지나간다(시험이 빈 껍데기가 아니다)
    expect(probed.touching).toBeGreaterThanOrEqual(1)
  }, 120_000)

  it('두 번 돌려도 같다(결정성)', () => {
    const { spec, options } = hiveTipSetup()
    expect(traceOf(spec, options, () => ({}), 300, true).hash).toBe(
      traceOf(spec, options, () => ({}), 300, true).hash
    )
  })
})

// ---- 실제 월드의 값으로 경기 관측기를 돌린다 ----

type Observed = {
  obs: MatchObserver
  world: PhysicsWorld
  scores: AllianceScore[][]
}

// 틱마다 world.step 뒤 관측한다. START는 t = 0
function drive(
  spec: WorldSpec,
  options: PhysicsWorldOptions,
  flavor: MatchFlavor,
  ticks: number,
  out: (k: number) => ReturnType<typeof outputs> = () => ({}),
  start: number | null = 0
): Observed {
  const world = new PhysicsWorld(spec, options)
  const obs = new MatchObserver(BIOBUZZ, spec, { alliance: 'red', flavor, stopAtEnd: false })
  const scores: AllianceScore[][] = []
  for (let k = 0; k < ticks; k++) {
    world.step(k * TICK, out(k))
    obs.observe(k * TICK, start === null ? null : start * TICK, world.matchView())
    const s = obs.score()
    scores.push([s.red, s.blue])
    // 항목 점수의 합이 늘 합계다(득점 줄이 서로 겹치지 않는다)
    expect(sumOf(s.red)).toBe(s.red.total)
    expect(sumOf(s.blue)).toBe(s.blue.total)
  }
  return { obs, world, scores }
}

describe('실제 월드의 경기 관측', () => {
  it('START 때의 시작 배치: GARDEN은 알라이언스마다 넷, 위로 향한 CELL은 NECTAR 셋씩(TeleOp이면 점수)', () => {
    const spec = ballWorldSpec({
      elements: { groups: ['garden', 'flower', 'hiveCell'], preloads: [] }
    })
    const { obs } = drive(spec, {}, 'teleop', 2)
    const score = obs.score()
    expect(score.red).toMatchObject({
      gardenCount: 4,
      gardenPoints: 4,
      cellCount: 3,
      cellPoints: 6,
      // FLOWER마다 POLLEN만 있어 주인이 없다
      flowersOwned: 0,
      flowerPoints: 0,
      total: 10
    })
    expect(score.blue).toMatchObject({ gardenCount: 4, cellCount: 3, total: 10 })
    // Autonomous에서는 같은 개수가 보이지만 점수는 0이다
    const auto = drive(spec, {}, 'autonomous', 2).obs.score()
    expect(auto.red).toMatchObject({ gardenCount: 4, cellCount: 3, total: 0 })
  })

  it('START 전(null)에는 같은 장면도 점수가 0이다', () => {
    const spec = ballWorldSpec({ elements: { groups: ['garden', 'hiveCell'], preloads: [] } })
    const { obs } = drive(spec, {}, 'teleop', 3, () => ({}), null)
    expect(obs.score().red.total + obs.score().blue.total).toBe(0)
    expect(obs.drainEvents()).toEqual([])
  })

  it('HIVE 넘어감: 3N+3P를 CELL에 던져 한 번 넘어가면 TIP 20점이 한 번, CELL 점수는 쏟아져 사라진다', () => {
    const { spec, options } = hiveTipSetup()
    const { obs, world, scores } = drive(spec, options, 'teleop', 700)
    // 처음 틱: CELL 안의 공 여섯(NECTAR 셋 + POLLEN 셋)이 모두 든 것으로 센다
    expect(scores[0][0]).toMatchObject({ cellCount: 6, cellPoints: 12, tipPoints: 0 })
    const last = obs.score()
    expect(last.red).toMatchObject({ tipsTeleop: 1, tipsAuto: 0, tipPoints: 20, cellCount: 0 })
    expect(last.blue.total).toBe(0)
    expect(world.hiveSnapshot()![0]).toMatchObject({ tips: 1, asleep: true })
    const events = obs.drainEvents()
    const tips = events.filter((e) => e.kind === 'tip')
    expect(tips).toHaveLength(1)
    expect(tips[0]).toMatchObject({ hive: 'red', phase: 'teleop', points: 20 })
    // 사건 시각은 점수가 처음 오른 틱의 시각이다
    const first = scores.findIndex((s) => s[0].tipPoints === 20)
    expect(tips[0]).toMatchObject({ tNanos: first * TICK })
    // 쏟아지는 동안 CELL 점수는 줄기만 한다(넘어가기 전에는 6, 쏟은 뒤 0)
    const cells = scores.map((s) => s[0].cellCount)
    expect(Math.max(...cells)).toBe(6)
    expect(cells[cells.length - 1]).toBe(0)
    expect(events.some((e) => e.kind === 'foul')).toBe(false)
  }, 120_000)

  it('FLOWER 위로 NECTAR를 넣으면 G410 반칙 20점이 상대에게 한 번, 소유·Bottom NECTAR·안의 공 점수가 TeleOp 마지막 1분에는 면제된다', () => {
    const f = BIOBUZZ
    const spawns = elementSpawns(
      f,
      { groups: ['garden', 'flower'], preloads: [] },
      { x: 0, y: 0, yaw: 0 },
      restBodyFrames([]),
      [false, false]
    )
    const axis = FLOWER_AXES[9]
    const spec = ballWorldSpec({ elements: { groups: ['garden', 'flower'], preloads: [] } })
    const options: PhysicsWorldOptions = {
      elements: { initial: [...spawns, ball('nectarRed', { x: axis.x, y: axis.y, z: 0.7 })] }
    }
    const { obs } = drive(spec, options, 'teleop', 400)
    const score = obs.score()
    // 들어온 NECTAR(빨강색) 하나가 FLOWER를 소유하고 맨 아래 NECTAR다. 안의 공은 NECTAR와 위 POLLEN 셋
    expect(score.red).toMatchObject({
      flowersOwned: 1,
      flowerCount: 4,
      flowerPoints: 8,
      bottomNectar: 1,
      bottomNectarPoints: 5,
      foulPoints: 0
    })
    // 로봇(빨강)이 넣은 반칙이라 점수는 파랑에게 간다
    expect(score.blue).toMatchObject({ foulPoints: 20, total: score.blue.gardenPoints + 20 })
    const fouls = obs.drainEvents().filter((e) => e.kind === 'foul')
    expect(fouls).toHaveLength(1)
    expect(fouls[0]).toMatchObject({
      rule: 'G410',
      penalty: 'major',
      offender: 'red',
      credit: 'blue',
      points: 20,
      params: { structure: '9', nectar: String(spawns.length) }
    })
    // 반칙 시각은 NECTAR가 득점 부피로 들어온 때(떨어지는 0.17 s 안팎)다
    const at = fouls[0].tNanos
    expect(at).toBeGreaterThan(100_000_000)
    expect(at).toBeLessThan(300_000_000)
  }, 120_000)

  it('같은 입력이면 같은 점수·사건이다(실제 월드, 두 번)', () => {
    const run = (): string => {
      const { spec, options } = hiveTipSetup()
      const { obs, scores } = drive(spec, options, 'teleop', 500)
      return JSON.stringify([scores, obs.drainEvents(), obs.clock()])
    }
    expect(run()).toBe(run())
  }, 120_000)

  it('로봇 자세는 실제 월드의 것을 쓴다: 바퀴 로봇이 LOADING ZONE으로 달려 들어가면 PARK 5점', () => {
    const zone = BIOBUZZ.zones.find((z) => z.key === 'loadingZone' && z.alliance === 'red')!.rect
    // 구역 오른쪽 위에서 시작해 −Y로 구역에 들어간다
    const start = { x: -0.9, y: zone[3] + HALF + 0.1, yaw: -Math.PI / 2 }
    const spec = wheeledSpec(start, [])
    const { obs, world, scores } = drive(spec, {}, 'teleop', 400, (k) =>
      outputs(k * TICK < 1_000_000_000 ? mecanum(0.4, 0, 0) : mecanum(0, 0, 0))
    )
    expect(scores[0][0].park).toBe(0)
    // 실제로 외곽이 구역 위 변을 넘어 들어갔다
    expect(world.pose().y - HALF).toBeLessThan(zone[3])
    expect(obs.score().red.park).toBe(5)
    expect(obs.score().blue.park).toBe(0)
  }, 120_000)
})
