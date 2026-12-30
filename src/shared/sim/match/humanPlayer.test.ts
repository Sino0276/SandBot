import { describe, expect, it } from 'vitest'
import type { FieldSpec } from '../seasons/fieldSpec'
import { resolveSeason } from '../seasons/seasons'
import { DEFAULT_HUMAN_PLAYER_DELAY, HumanPlayer, MAX_HUMAN_PLAYER_DELAY } from './humanPlayer'
import {
  BIOBUZZ,
  makeView,
  nectarBlue,
  nectarRed,
  pollen,
  SECOND,
  type TestBall
} from './matchTestkit'
import type { MatchFlavor } from './types'

// 사람 선수 투입 일정(6d-2, spec-6d2 §3): 가짜 공 층·HIVE로 언제 어느 공을 넣으려는지 본다. 넣으려는 공은 다음 관측에 필드 안에
// 있는 것으로 흉내 낸다(실제 월드는 elements/humanEntry.test.ts)

const STEP = SECOND / 10
const RED = [1, 2, 3, 4, 5]
const BLUE = [6, 7, 8, 9, 10]

type Entry = { ball: number; at: number }

// 공 0은 필드 안 POLLEN, 1–5 빨강·6–10 파랑 NECTAR는 사람 선수가 든 공(필드 밖). 시각은 초이고 START가 0이다
class Table {
  readonly balls: TestBall[]
  readonly tips = { red: 0, blue: 0 }
  readonly entries: Entry[] = []
  readonly player: HumanPlayer
  // 자리가 막혀 넣지 못하는 공
  blocked = new Set<number>()
  time = 0
  private pending: number[] = []

  constructor(flavor: MatchFlavor, delaySeconds = 3, field: FieldSpec = BIOBUZZ) {
    this.player = new HumanPlayer(field, { flavor, delaySeconds })
    this.balls = [
      pollen(0, 0, 0.04),
      ...RED.map(() => nectarRed(0, -2, 0.05, { out: true })),
      ...BLUE.map(() => nectarBlue(0, 2, 0.05, { out: true }))
    ]
  }

  observe(started = true): number[] {
    const at = Math.round(this.time * 10) / 10
    for (const ball of this.pending) {
      if (this.blocked.has(ball) || !this.balls[ball].out) continue
      this.balls[ball] = { ...this.balls[ball], out: false }
      this.entries.push({ ball, at })
    }
    const view = makeView({
      balls: this.balls,
      hives: [
        { key: 'hiveRed', angle: 0, tips: this.tips.red },
        { key: 'hiveBlue', angle: 0, tips: this.tips.blue }
      ]
    })
    this.pending = this.player.plan(Math.round(this.time * SECOND), started ? 0 : null, view)
    return this.pending
  }

  // until초까지 0.1 s마다 관측한다(앞 관측 다음부터)
  run(until: number, started = true): this {
    for (; this.time < until - 1e-6; this.time += STEP / SECOND) this.observe(started)
    return this
  }

  of(list: readonly number[]): Entry[] {
    return this.entries.filter((e) => list.includes(e.ball))
  }
}

describe('사람 선수의 NECTAR 투입 일정(6d-2)', () => {
  it('기본 지연은 3초, 상한은 60초 구간에 다섯을 모두 넣을 수 있는 12초보다 길다', () => {
    expect(DEFAULT_HUMAN_PLAYER_DELAY).toBe(3)
    expect(MAX_HUMAN_PLAYER_DELAY).toBe(30)
  })

  it('HIVE가 넘어가지 않으면 60초 전에는 아무것도 넣지 않는다', () => {
    expect(new Table('teleop').run(60).entries).toEqual([])
  })

  it('자기 색 HIVE가 넘어가면 3초 뒤 하나(다음 관측에 필드에 들어온다), 다른 색은 넣지 않는다', () => {
    const table = new Table('teleop').run(10)
    table.tips.red = 1
    table.run(30)
    expect(table.entries).toEqual([{ ball: 1, at: 13.1 }])
    table.tips.blue = 1
    table.run(40)
    expect(table.of(BLUE)).toEqual([{ ball: 6, at: 33.1 }])
    expect(table.of(RED)).toHaveLength(1)
  })

  it('잇달아 두 번 넘어가면 한 번에 하나씩, 공마다 지연이 걸린다', () => {
    const table = new Table('teleop').run(10)
    table.tips.red = 1
    table.run(11)
    table.tips.red = 2
    table.run(30)
    expect(table.entries).toEqual([
      { ball: 1, at: 13.1 },
      { ball: 2, at: 16.2 }
    ])
  })

  it('남은 60초부터 나머지를 모두: 두 얼라이언스가 따로 공마다 3초씩', () => {
    const table = new Table('teleop').run(20)
    table.tips.red = 1
    table.run(120)
    expect(table.of(RED).map((e) => e.ball)).toEqual(RED)
    expect(table.of(BLUE).map((e) => e.ball)).toEqual(BLUE)
    expect(table.of(RED).map((e) => e.at)).toEqual([23.1, 63.1, 66.2, 69.3, 72.4])
    expect(table.of(BLUE).map((e) => e.at)).toEqual([63.1, 66.2, 69.3, 72.4, 75.5])
  })

  it('60초 직전에 넘어간 것과 60초 구간이 겹쳐도 준비하던 시간을 그대로 잇는다', () => {
    const table = new Table('teleop').run(59)
    table.tips.red = 1
    table.run(64)
    expect(table.of(RED)).toEqual([{ ball: 1, at: 62.1 }])
  })

  it('여섯 번 넘어가도 다섯까지만 넣는다', () => {
    const table = new Table('teleop', 0)
    for (let k = 1; k <= 6; k++) {
      table.run(k * 2)
      table.tips.red = k
    }
    table.run(50)
    expect(table.of(RED).map((e) => e.ball)).toEqual(RED)
  })

  it('Autonomous는 넘어간 만큼만 넣고 60초 규칙이 없다', () => {
    const table = new Table('autonomous').run(5)
    table.tips.blue = 1
    table.run(100)
    expect(table.entries).toEqual([{ ball: 6, at: 8.1 }])
  })

  it('START 전에 넘어간 것은 세지 않고, 넣지도 않는다', () => {
    const table = new Table('teleop')
    table.run(1, false)
    table.tips.red = 2
    table.run(5, false)
    expect(table.entries).toEqual([])
    // START 뒤(시각을 0부터 다시)
    table.time = 0
    table.run(30)
    expect(table.entries).toEqual([])
    table.tips.red = 3
    table.run(40)
    expect(table.entries).toHaveLength(1)
  })

  it('자리가 막혀 있으면 요청을 이어 가고, 다음 공의 지연은 앞 공이 들어간 뒤부터 센다', () => {
    const table = new Table('teleop').run(10)
    table.tips.red = 2
    table.blocked.add(1)
    table.run(20)
    expect(table.entries).toEqual([])
    expect(table.observe()).toEqual([1])
    table.blocked.clear()
    table.run(30)
    expect(table.entries).toEqual([
      { ball: 1, at: 20 },
      { ball: 2, at: 23.1 }
    ])
  })

  it('필드 밖으로 나간 NECTAR는 투입 지연과 따로 3초 뒤 다시 넣고, TIP 허락 수에 세지 않는다', () => {
    const table = new Table('teleop', 10).run(5)
    table.tips.red = 1
    table.run(20)
    expect(table.entries).toEqual([{ ball: 1, at: 15.1 }])
    table.balls[1] = { ...table.balls[1], out: true }
    table.run(30)
    expect(table.entries.slice(1)).toEqual([{ ball: 1, at: 23.1 }])
    // 다시 넣은 것은 "하나 넣음"에 세지 않으므로 다음 TIP에 다음 공이 들어간다
    table.tips.red = 2
    table.run(45)
    expect(table.entries.slice(2)).toEqual([{ ball: 2, at: 40.1 }])
  })

  it('처음부터 필드 안에 있던 NECTAR가 나가면 다시 넣고, POLLEN은 사람 선수 몫이 아니다', () => {
    const table = new Table('teleop')
    table.balls[1] = { ...table.balls[1], out: false }
    table.run(5)
    table.balls[0] = { ...table.balls[0], out: true }
    table.balls[1] = { ...table.balls[1], out: true }
    table.run(20)
    expect(table.entries).toEqual([{ ball: 1, at: 8.1 }])
  })

  it('START 전에 나간 NECTAR는 START 뒤에 넣는다', () => {
    const table = new Table('teleop')
    table.balls[1] = { ...table.balls[1], out: false }
    table.observe(false)
    table.balls[1] = { ...table.balls[1], out: true }
    table.time = 0.1
    table.run(10, false)
    expect(table.entries).toEqual([])
    table.run(12)
    expect(table.entries.map((e) => e.ball)).toEqual([1])
  })

  it('지연 0이면 넘어간 바로 다음 관측에 들어온다', () => {
    const table = new Table('teleop', 0).run(10)
    table.tips.red = 1
    table.run(12)
    expect(table.entries).toEqual([{ ball: 1, at: 10.1 }])
  })

  it('사람 선수가 없는 시즌·공이 없는 상태면 아무것도 넣지 않는다', () => {
    const none = new HumanPlayer(resolveSeason('none'), { flavor: 'teleop', delaySeconds: 0 })
    expect(
      none.plan(70 * SECOND, 0, makeView({ balls: [nectarRed(0, -2, 0, { out: true })] }))
    ).toEqual([])
    const empty = new HumanPlayer(BIOBUZZ, { flavor: 'teleop', delaySeconds: 0 })
    expect(empty.plan(70 * SECOND, 0, makeView())).toEqual([])
  })
})
