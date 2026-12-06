import { describe, expect, it } from 'vitest'
import type { PlayEvent, PlayMatchOptions } from '../../shared/play'
import { PhysicsWorld } from '../../shared/sim/world'
import {
  churnScene,
  driveMatchRun,
  spinOutputs,
  tipWorld,
  type MatchRunScript
} from './matchSessionKit'
import type { SimWorld } from './world'

// 6d-1 통합 I4(spec-6d1 §8.7): 경기 관측기가 없는 실행은 6d-1 전과 바이트까지 같다. 같은 대본으로 세 가지(a) match 옵션 없음,
// (b) match.scoring false, (c) match 옵션은 켰지만 세계가 matchView를 내지 않음을 돌려, 세션이 낸 PlayEvent 목록 전체가
// 같음(순서·값)을 본다. 그리고 관측기가 있는 실행은 `match` 이벤트만 더한 같은 목록이다(다른 이벤트는 그대로).

const ON: PlayMatchOptions = { alliance: 'red', scoring: true, stopTeleopAtEnd: false }
const OFF: PlayMatchOptions = { ...ON, scoring: false }

// matchView만 가린 세계(나머지 접근자는 그대로 이어 준다)
function withoutMatchView(world: PhysicsWorld): SimWorld {
  return new Proxy(world, {
    get(target, key) {
      if (key === 'matchView') return undefined
      const value = Reflect.get(target, key, target) as unknown
      return typeof value === 'function' ? value.bind(target) : value
    }
  }) as unknown as SimWorld
}

// atRest만 가린 세계(matchView는 있으나 정지 대기 접근자가 없는 세계)
function withoutAtRest(world: PhysicsWorld): SimWorld {
  return new Proxy(world, {
    get(target, key) {
      if (key === 'atRest') return undefined
      const value = Reflect.get(target, key, target) as unknown
      return typeof value === 'function' ? value.bind(target) : value
    }
  }) as unknown as SimWorld
}

const nonMatch = (events: readonly PlayEvent[]): PlayEvent[] =>
  events.filter((event) => event.type !== 'match')

type Scene = { name: string; script: (match: PlayMatchOptions | undefined) => MatchRunScript }

const scenes: Scene[] = [
  {
    name: '공 장면: 넘어가는 HIVE와 FLOWER에 떨어지는 NECTAR(로봇은 움직이지 않음)',
    script: (match) => {
      const { world, spec } = tipWorld()
      return { world, spec, ...(match ? { match } : {}), runTicks: 400 }
    }
  },
  {
    name: '바퀴 로봇이 제자리에서 돌고 공 24개가 부딪히는 장면',
    script: (match) => {
      const { spec, initial } = churnScene(24)
      return {
        world: new PhysicsWorld(spec, { elements: { initial } }),
        spec,
        ...(match ? { match } : {}),
        runTicks: 150,
        outputs: () => spinOutputs()
      }
    }
  }
]

describe('I4: 관측기가 없는 실행은 6d-1 전과 같은 PlayEvent 목록이다', () => {
  for (const scene of scenes) {
    it(`${scene.name}: (a) match 없음 = (b) scoring false = (c) matchView 없는 세계`, () => {
      const a = driveMatchRun(scene.script(undefined))
      const b = driveMatchRun(scene.script(OFF))
      const cScript = scene.script(ON)
      const c = driveMatchRun({
        ...cScript,
        world: withoutMatchView(cScript.world as PhysicsWorld)
      })
      for (const run of [a, b, c]) {
        expect(run.observer).toBeNull()
        expect(run.session.finished).toBe(true)
        expect(run.events.some((event) => event.type === 'match')).toBe(false)
        expect(run.rest.steps).toBe(1)
      }
      expect(b.events).toEqual(a.events)
      expect(c.events).toEqual(a.events)
      expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events))
      expect(JSON.stringify(c.events)).toBe(JSON.stringify(a.events))
      // world.step을 부른 횟수와 시점도 같다
      expect(b.stepsAtEmit).toEqual(a.stepsAtEmit)
      expect(c.stepsAtEmit).toEqual(a.stepsAtEmit)
      expect(a.events.length).toBeGreaterThan(20)
    }, 120_000)
  }

  it('match 옵션이 없는 세션은 matchView·atRest를 한 번도 부르지 않는다', () => {
    const { world, spec } = tipWorld()
    let views = 0
    let rests = 0
    const matchView = world.matchView.bind(world)
    const atRest = world.atRest.bind(world)
    world.matchView = () => {
      views++
      return matchView()
    }
    world.atRest = () => {
      rests++
      return atRest()
    }
    driveMatchRun({ world, spec, runTicks: 100 })
    expect(views).toBe(0)
    expect(rests).toBe(0)
  }, 60_000)

  it('관측기가 있는 실행은 STOP이 적용되기 전까지 match 이벤트를 뺀 목록이 관측기 없는 실행과 같다(관측기는 읽기만 한다)', () => {
    const upToStop = (events: readonly PlayEvent[]): PlayEvent[] => {
      const index = events.findIndex(
        (event) => event.type === 'phase' && event.phase === 'stopping'
      )
      expect(index).toBeGreaterThan(0)
      return nonMatch(events.slice(0, index))
    }
    const a = tipWorld()
    const plain = driveMatchRun({ world: a.world, spec: a.spec, runTicks: 400 })
    const b = tipWorld()
    const matched = driveMatchRun({ world: b.world, spec: b.spec, match: ON, runTicks: 400 })
    expect(matched.observer).not.toBeNull()
    expect(matched.events.some((event) => event.type === 'match')).toBe(true)
    expect(JSON.stringify(upToStop(matched.events))).toBe(JSON.stringify(upToStop(plain.events)))
    // 관측기가 있는 실행의 세계 틱 수는 정지 대기만큼 더 많다(STOP 전까지는 같다)
    expect(matched.rest.steps).toBeGreaterThan(plain.rest.steps)
  }, 60_000)

  it('관측기는 세계를 바꾸지 않는다: 관측기가 있는 실행과 없는 실행의 로봇·공 자세 열이 같다(STOP까지)', () => {
    const run = (match: PlayMatchOptions | undefined): string[] => {
      const { spec, initial } = churnScene(24)
      const result = driveMatchRun({
        world: new PhysicsWorld(spec, { elements: { initial } }),
        spec,
        ...(match ? { match } : {}),
        runTicks: 150,
        outputs: () => spinOutputs()
      })
      // STOP이 적용된 틱까지의 pose·gameState·devices 이벤트(정지 대기가 더 돌린 틱은 뺀다)
      const stopIndex = result.events.findIndex(
        (event) => event.type === 'phase' && event.phase === 'stopping'
      )
      return result.events
        .slice(0, stopIndex < 0 ? undefined : stopIndex)
        .filter((event) => ['pose', 'gameState', 'devices'].includes(event.type))
        .map((event) => JSON.stringify(event))
    }
    const without = run(undefined)
    const withObserver = run(ON)
    expect(without.length).toBeGreaterThan(10)
    expect(withObserver).toEqual(without)
  }, 120_000)

  it('atRest가 없는 세계는 관측기가 있어도 정지 대기가 settle 한 틱뿐이다(옛 세계 호환)', () => {
    const { world, spec } = tipWorld()
    const run = driveMatchRun({ world: withoutAtRest(world), spec, match: ON, runTicks: 300 })
    expect(run.observer).not.toBeNull()
    expect(run.session.finished).toBe(true)
    expect(run.rest.steps).toBe(1)
    const matches = run.events.filter((event) => event.type === 'match')
    expect(matches.at(-1)).toMatchObject({ final: true })
  }, 60_000)
})
