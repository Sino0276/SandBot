import { describe, expect, it } from 'vitest'
import type { PlayEvent, PlayMatchOptions } from '../../shared/play'
import { ballWorldSpec } from '../../shared/sim/elements/elementTestkit'
import { HumanPlayer } from '../../shared/sim/match/humanPlayer'
import type { MatchEvent, MatchView } from '../../shared/sim/match/types'
import { resolveSeason } from '../../shared/sim/seasons/seasons'
import { PhysicsWorld } from '../../shared/sim/world'
import type { SimElementGroup, WorldSpec } from '../../shared/sim/worldSpec'
import { createSessionHumanPlayer } from './humanPlayer'
import {
  driveMatchRun,
  TICK,
  tipWorld,
  validRequest,
  type MatchRunResult,
  type MatchRunScript
} from './matchSessionKit'
import { EMPTY_WORLD, simulationWorld, type SimWorld } from './world'

// 사람 선수 투입의 세션 쪽(6d-2, spec-6d2 §4): 언제 만드는지, 진짜 세션 + PhysicsWorld로 돌렸을 때 언제 넣는지, STOP 뒤에는 넣지
// 않는지, 켜지 않은 실행이 예전과 같은지

const GROUPS: SimElementGroup[] = ['garden', 'flower', 'hiveCell', 'humanPlayer']
const ON: PlayMatchOptions = { alliance: 'red', scoring: true, stopTeleopAtEnd: false }
const human = (): WorldSpec =>
  ballWorldSpec({ elements: { groups: ['humanPlayer'], preloads: [] } })

type Notice = Extract<PlayEvent, { type: 'simNotice' }>
const notices = (run: MatchRunResult, code: string): Notice[] =>
  run.events.filter((e): e is Notice => e.type === 'simNotice' && e.code === code)
const matchEvents = (run: MatchRunResult): MatchEvent[] =>
  run.events.flatMap((e) => (e.type === 'match' ? e.events : []))

// 진짜 세계(3N+3P로 약 2.6 s에 빨강 HIVE가 넘어간다). setHumanEntries에 넘긴 것을 적는다
function tipRun(script: Partial<MatchRunScript>, groups = GROUPS): MatchRunResult {
  const { world, spec } = tipWorld(groups)
  return driveMatchRun({ world, spec, runTicks: 700, ...script })
}

describe('createSessionHumanPlayer', () => {
  const make = (
    spec: WorldSpec | null,
    options: { delaySeconds: number } | undefined,
    world: SimWorld = spec ? new PhysicsWorld(spec) : EMPTY_WORLD
  ): unknown => createSessionHumanPlayer(validRequest(spec, 'TeleOp', undefined, options), world)

  it('설정이 있고 묶음 humanPlayer가 있는 세계면 만든다(점수 설정과 관계없다)', () => {
    expect(make(human(), { delaySeconds: 3 })).toBeInstanceOf(HumanPlayer)
  })

  it('설정·묶음·세계 설명·접근자 가운데 하나라도 없으면 null', () => {
    expect(make(human(), undefined)).toBeNull()
    expect(make(ballWorldSpec(), { delaySeconds: 3 })).toBeNull()
    expect(make(ballWorldSpec({ elements: undefined }), { delaySeconds: 3 })).toBeNull()
    expect(make(null, { delaySeconds: 3 })).toBeNull()
    expect(make(human(), { delaySeconds: 3 }, EMPTY_WORLD)).toBeNull()
  })

  it('메인이 실행마다 만드는 세계(simulationWorld)가 접근자를 갖는다', () => {
    const spec = human()
    expect(make(spec, { delaySeconds: 3 }, simulationWorld(spec))).toBeInstanceOf(HumanPlayer)
  })
})

// 700틱의 실제 물리라 부하가 걸린 PC에서는 기본 제한 5초를 넘는다(다른 세션 시험과 같은 제한)
describe('진짜 세션에서의 투입', { timeout: 60_000 }, () => {
  it('HIVE가 넘어가면 지연 뒤 빨강 NECTAR 하나, 점수를 끈 실행도 같은 때다', () => {
    const scored = tipRun({ match: ON, humanPlayer: { delaySeconds: 0.5 } })
    const plain = tipRun({ humanPlayer: { delaySeconds: 0.5 } })
    const [tip] = notices(scored, 'hiveTip')
    const entry = notices(scored, 'humanPlayerEntry')
    expect(entry.map((e) => e.params)).toEqual([{ alliance: 'red', entered: '1', left: '4' }])
    // 넘어간 틱에서 0.5 s 뒤에 요청하고 다음 틱에 놓인다
    expect(entry[0].tNanos - tip.tNanos).toBe(500_000_000 + TICK)
    expect(notices(plain, 'humanPlayerEntry')).toEqual(entry)
  })

  it('투입한 NECTAR는 점수·반칙 사건을 만들지 않는다(G410은 NECTAR마다 한 번 그대로)', () => {
    const on = tipRun({ match: ON, humanPlayer: { delaySeconds: 0.5 } })
    const off = tipRun({ match: ON }, GROUPS.slice(0, 3))
    expect(notices(on, 'humanPlayerEntry')).toHaveLength(1)
    // 장면이 목록 끝에 더한 NECTAR의 번호는 든 공 열 개만큼 밀리므로 번호만 뺀다
    const fouls = (run: MatchRunResult): MatchEvent[] =>
      matchEvents(run)
        .filter((e) => e.kind === 'foul' || e.kind === 'tip')
        .map((e) => (e.kind === 'foul' ? { ...e, params: { ...e.params, nectar: '' } } : e))
    expect(fouls(on).length).toBeGreaterThanOrEqual(2)
    expect(fouls(on)).toEqual(fouls(off))
    expect(on.observer!.score()).toEqual(off.observer!.score())
  })

  it('STOP 뒤에는 넣지 않는다: 넣기 전에 멈춘 실행의 정지 대기 동안에도', () => {
    const run = tipRun({ match: ON, humanPlayer: { delaySeconds: 1.5 }, runTicks: 640 })
    expect(notices(run, 'hiveTip')).toHaveLength(1)
    // 막 요청하기 시작할 때 멈춰도(지연이 STOP 바로 앞에 끝남) 넣지 않는다
    expect(notices(run, 'humanPlayerEntry')).toEqual([])
    const last = run.world.gameState!()!
    expect(last.flags.filter((f) => (f & 2) !== 0)).toHaveLength(10)
  })

  it('START 없이 멈춘 실행은 넣지 않는다', () => {
    const run = tipRun({ humanPlayer: { delaySeconds: 0 }, noStart: true })
    expect(notices(run, 'hiveTip')).toHaveLength(1)
    expect(notices(run, 'humanPlayerEntry')).toEqual([])
  })

  it('설정이 없으면 묶음이 있어도 아무것도 요청하지 않는다', () => {
    const { world, spec } = tipWorld(GROUPS)
    const calls: number[][] = []
    const set = world.setHumanEntries.bind(world)
    world.setHumanEntries = (entries) => {
      calls.push([...entries])
      set(entries)
    }
    const run = driveMatchRun({ world, spec, runTicks: 700 })
    expect(calls).toEqual([])
    expect(notices(run, 'humanPlayerEntry')).toEqual([])
  })

  it('일정 계산이 던지면 worldError로 한 번 알리고 투입만 접는다(실행은 끝까지)', () => {
    const { world, spec } = tipWorld(GROUPS)
    const view = world.matchView.bind(world)
    // 관측기는 견디고 사람 선수만 던지게: hives를 읽는 것이 사람 선수뿐인 실행(점수 없음)
    world.matchView = () =>
      ({
        ...view(),
        get hives(): never {
          throw new Error('broken hives')
        }
      }) as unknown as MatchView
    const run = driveMatchRun({ world, spec, runTicks: 20, humanPlayer: { delaySeconds: 0 } })
    expect(run.session.finished).toBe(true)
    expect(notices(run, 'worldError').map((e) => e.params)).toEqual([
      { detail: 'human player: Error: broken hives' }
    ])
  })

  it('남은 60초부터 두 얼라이언스가 나머지를 모두 넣는다(진짜 세계, 지연 0.5초)', () => {
    const spec = human()
    const run = driveMatchRun({
      world: new PhysicsWorld(spec),
      spec,
      preStartTicks: 0,
      runTicks: 13_200,
      humanPlayer: { delaySeconds: 0.5 }
    })
    const last = run.world.gameState!()!
    expect(last.flags.every((f) => (f & 2) === 0)).toBe(true)
    const entry = notices(run, 'humanPlayerEntry')
    for (const alliance of ['red', 'blue'])
      expect(
        entry.filter((e) => e.params.alliance === alliance).map((e) => e.params.entered)
      ).toEqual(['1', '2', '3', '4', '5'])
    expect(entry[0].tNanos).toBe(60.5e9 + TICK)
    expect(resolveSeason('biobuzz').scoring!.finalSeconds).toBe(60)
  })
})
