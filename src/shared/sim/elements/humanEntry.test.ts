import { describe, expect, it } from 'vitest'
import { HALF, mecanum, outputs, robotSpec } from '../driveTestkit'
import { resolveSeason } from '../seasons/seasons'
import type { SimElementState, WorldSpec } from '../worldSpec'
import { SLOT_GAP } from './elementData'
import { ball, ballField, ballWorldSpec, BallRunner, TICK } from './elementTestkit'
import { elementSpawns, humanPlayerZone, restBodyFrames } from './spawn'

// 사람 선수가 넣는 NECTAR(6d-2, spec-6d2 §2): 처음부터 목록 끝에 필드 밖으로 있고, setHumanEntries로 받은 공을 다음 틱 경계에 자기
// LOADING ZONE의 빈 자리에 쉬는 상태로 놓는다. 언제 넣을지는 match/humanPlayer.ts가 정한다(여기서는 시험이 정한다)

const BIOBUZZ = resolveSeason('biobuzz')
const R = BIOBUZZ.elements!.types.find((t) => t.kind === 'nectarRed')!.radius
const IH = BIOBUZZ.perimeter.innerHalf
const GROUPS = { groups: ['humanPlayer' as const], preloads: [] }
const human = (change: Partial<WorldSpec> = {}): WorldSpec =>
  ballWorldSpec({ elements: GROUPS, ...change })
const codes = (run: BallRunner): string[] => run.notices.map((n) => n.code)

// 틱마다 요청을 정하며 돌린다(요청은 그다음 틱 경계에 이루어진다)
function drive(
  run: BallRunner,
  seconds: number,
  entries: (k: number) => number[],
  out: (k: number) => ReturnType<typeof outputs> = () => ({})
): BallRunner {
  return run.run(seconds, out, (k) => run.world.setHumanEntries(entries(k)))
}

describe('사람 선수가 든 공(6d-2)', () => {
  it('목록 끝에 빨강 다섯, 파랑 다섯이 필드 밖(벽 바깥)으로 생기고 앞 공의 번호는 바뀌지 않는다', () => {
    const start = { x: 0, y: 0, yaw: 0 }
    const spawn = (groups: WorldSpec['elements']): SimElementState[] =>
      elementSpawns(BIOBUZZ, groups, start, restBodyFrames([]), [false, false])
    const before = spawn({ groups: ['garden', 'flower', 'hiveCell'], preloads: [] })
    const all = spawn({ groups: ['garden', 'flower', 'hiveCell', 'humanPlayer'], preloads: [] })
    expect(all.slice(0, before.length)).toEqual(before)
    const held = all.slice(before.length)
    expect(held.map((s) => s.kind)).toEqual([
      ...Array(5).fill('nectarRed'),
      ...Array(5).fill('nectarBlue')
    ])
    for (const s of held) {
      expect(s.out).toBe(true)
      expect(Math.max(Math.abs(s.position.x), Math.abs(s.position.y))).toBeGreaterThan(IH + R)
    }
    expect(held[0].position.y).toBeLessThan(0)
    expect(held[5].position.y).toBeGreaterThan(0)
  })

  it('요청이 없으면 밖에 그대로 있고 알림도 없다(나감 알림도)', () => {
    const run = new BallRunner(human()).run(5)
    expect(run.last()).toEqual(run.snapshots[0])
    expect(run.last().every((s) => s.out)).toBe(true)
    expect(run.notices).toEqual([])
  })

  it('요청한 공을 다음 틱에 자기 LOADING ZONE 벽 앞 바닥에 놓고, 다섯이 겹치지 않게 나란히 멈춘다', () => {
    const run = new BallRunner(human())
    drive(run, 6, (k) => (k % 200 === 0 ? [k / 200, 5 + k / 200].filter((e) => e < 10) : []))
    for (let e = 0; e < 5; e++) {
      const at = run.snapshots.findIndex((s) => !s[e].out)
      expect(at).toBe(200 * e + 1)
    }
    const last = run.last()
    const zone = humanPlayerZone(BIOBUZZ, 'nectarRed')!
    expect(zone.alliance).toBe('red')
    for (const s of last.slice(0, 5)) {
      expect(s.position.y).toBeCloseTo(-IH + R + SLOT_GAP, 3)
      expect(s.position.z).toBeCloseTo(R, 3)
      expect(zone.slots.some((slot) => Math.abs(slot.x - s.position.x) < 1e-3)).toBe(true)
    }
    for (const s of last.slice(5)) expect(s.position.y).toBeCloseTo(IH - R - SLOT_GAP, 3)
    // 파랑은 빨강의 180° 회전 자리다
    last.slice(0, 5).forEach((s, i) => expect(last[5 + i].position.x).toBeCloseTo(-s.position.x, 6))
    const xs = last
      .slice(0, 5)
      .map((s) => s.position.x)
      .sort((a, b) => a - b)
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(2 * R)
    // 안내: 몇 번째인지와 남은 수(실행마다 공마다 하나)
    const entered = run.notices.filter((n) => n.code === 'humanPlayerEntry')
    expect(entered.filter((n) => n.params.alliance === 'red').map((n) => n.params)).toEqual(
      [1, 2, 3, 4, 5].map((n) => ({ alliance: 'red', entered: `${n}`, left: `${5 - n}` }))
    )
    expect(codes(run).filter((c) => c !== 'humanPlayerEntry')).toEqual([])
  })

  it('자리가 로봇에 막혀 있으면 기다렸다가(안내 한 번) 로봇이 떠난 뒤 놓는다', () => {
    const zone = humanPlayerZone(BIOBUZZ, 'nectarRed')!
    const start = { x: zone.center.x, y: -IH + HALF + 0.01, yaw: Math.PI / 2 }
    const spec = robotSpec(
      { start },
      { field: { season: 'biobuzz', hiveTipped: [false, false] }, elements: GROUPS }
    )
    const run = new BallRunner(spec, { field: ballField() })
    drive(
      run,
      4,
      () => [0],
      (k) => (k * TICK < 1e9 ? outputs({}) : outputs(mecanum(0.5, 0, 0)))
    )
    const at = run.snapshots.findIndex((s) => !s[0].out)
    expect(at * TICK).toBeGreaterThan(1e9)
    expect(run.snapshots[at][0].position.y).toBeCloseTo(-IH + R + SLOT_GAP, 3)
    const blocked = run.notices.filter((n) => n.code === 'humanPlayerBlocked')
    expect(blocked.length).toBeGreaterThan(0)
    expect(blocked[0].params).toEqual({ alliance: 'red' })
  })

  it('나간 NECTAR를 요청하면 다시 놓고 elementReentered(투입 수는 그대로)', () => {
    const run = new BallRunner(human(), {
      field: ballField(),
      elements: {
        initial: [
          ball('nectarRed', { x: -0.4, y: -1.6, z: 0.25 }, { velocity: { x: 0, y: -3, z: 2.5 } }),
          ...elementSpawns(BIOBUZZ, GROUPS, { x: 0, y: 0, yaw: 0 }, restBodyFrames([]), [
            false,
            false
          ])
        ]
      }
    })
    drive(run, 2, (k) => (k === 200 ? [0] : k === 300 ? [1] : []))
    const out = run.snapshots.findIndex((s) => s[0].out)
    expect(out).toBeGreaterThan(0)
    expect(out).toBeLessThan(200)
    expect(run.snapshots[200][0].out).toBe(true)
    expect(run.snapshots[201][0].out).toBe(false)
    expect(run.notices.map((n) => [n.code, n.params])).toEqual([
      ['elementOutOfField', { kind: 'nectarRed' }],
      ['elementReentered', { kind: 'nectarRed' }],
      ['humanPlayerEntry', { alliance: 'red', entered: '1', left: '4' }]
    ])
  })

  it('없는 번호·필드 안 공·사람 선수가 넣지 않는 종류는 버린다', () => {
    const spec = human({ elements: { groups: ['garden', 'humanPlayer'], preloads: [] } })
    const run = new BallRunner(spec)
    drive(run, 0.5, () => [-1, 0.5, NaN, 99, 0, 7])
    expect(run.last()).toEqual(run.snapshots[0])
    expect(run.notices).toEqual([])
  })

  it('묶음 humanPlayer가 없는 세계는 요청을 무시한다(나간 NECTAR는 밖에 남는다)', () => {
    const run = new BallRunner(ballWorldSpec(), {
      field: ballField(),
      elements: {
        initial: [
          ball('nectarRed', { x: -0.4, y: -1.6, z: 0.25 }, { velocity: { x: 0, y: -3, z: 2.5 } })
        ]
      }
    })
    drive(run, 2, () => [0])
    expect(run.last()[0].out).toBe(true)
    expect(codes(run)).toEqual(['elementOutOfField'])
  })

  it('묶음이 있어도 넣지 않은 동안 다른 공의 움직임은 묶음이 없는 세계와 바이트까지 같다', () => {
    const run = (groups: ('garden' | 'humanPlayer')[]): SimElementState[][] => {
      const start = { x: 1.2, y: -1.3, yaw: 0 }
      const spec = robotSpec(
        { start },
        {
          field: { season: 'biobuzz', hiveTipped: [false, false] },
          elements: { groups, preloads: [] }
        }
      )
      return new BallRunner(spec).run(1.5, () => outputs(mecanum(0.4, 0, 0))).snapshots
    }
    const plain = run(['garden'])
    const held = run(['garden', 'humanPlayer'])
    expect(JSON.stringify(held.map((s) => s.slice(0, 8)))).toBe(JSON.stringify(plain))
  })
})
