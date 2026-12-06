import { describe, expect, it } from 'vitest'
import { ballWorldSpec } from '../elements/elementTestkit'
import { hivePoint } from '../elements/hiveTestkit'
import { PhysicsWorld } from '../world'
import {
  BIOBUZZ,
  FLOWER_AXES,
  makeObserver,
  makeView,
  nectarBlue,
  nectarRed,
  NECTAR_R,
  POLLEN_R,
  pollen,
  SCORING,
  TICK,
  type TestBall
} from './matchTestkit'

// 6d-1 성능(spec-6d1 §6.2): 경기 관측기 한 틱과 월드의 matchView()·atRest()가 하위 단계 계산에 비해 무시할 만큼 싼지 잰다. 중앙값을
// 로그로 남기고 CI 상한은 목표의 5배다(collisionPerf.test.ts와 같은 방식, CI 기계가 느릴 수 있다). 목표: observe 한 번 공 44개·HIVE
// 둘·FLOWER 넷에서 0.05 ms, matchView + atRest 0.01 ms

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

// 한 번에 부르는 횟수(함수 한 번이 µs 단위라 performance.now 해상도를 넘게)
const BATCH = 200
const BATCHES = 40

function perCall(run: (n: number) => void): number {
  // 데워 두기
  run(BATCH * 5)
  const times: number[] = []
  for (let b = 0; b < BATCHES; b++) {
    const start = performance.now()
    run(BATCH)
    times.push((performance.now() - start) / BATCH)
  }
  return median(times)
}

// 공 44개: GARDEN 여덟(구역 안), FLOWER마다 세(NECTAR 하나 + POLLEN 둘, 득점 부피 안), 위로 향한 CELL마다 여섯(트레이 안), 필드에 흩어진 열둘
function scene(): TestBall[] {
  const out: TestBall[] = []
  const y0 = -1.7
  for (let k = 0; k < 4; k++) {
    out.push(pollen(1.757, y0 + 0.12 * k + 0.1, POLLEN_R))
    out.push(pollen(-1.757, -y0 - 0.12 * k - 0.1, POLLEN_R))
  }
  for (const key of [9, 10, 11, 12] as const) {
    const a = FLOWER_AXES[key]
    out.push(nectarRed(a.x, a.y, 0.3), pollen(a.x, a.y, 0.2), pollen(a.x, a.y, 0.4))
  }
  const cavity = SCORING.cellCavity
  for (let k = 0; k < 2; k++) {
    const theta = BIOBUZZ.hives[k].startAngle
    const sign = k === 0 ? 1 : -1
    for (let i = 0; i < 6; i++) {
      const p = hivePoint(BIOBUZZ, k, theta, {
        x: sign * (cavity.xBack + NECTAR_R),
        y: -0.2 + 0.08 * i,
        z: cavity.zFloor + NECTAR_R
      })
      out.push(k === 0 ? nectarRed(p.x, p.y, p.z) : nectarBlue(p.x, p.y, p.z))
    }
  }
  for (let i = 0; out.length < 44; i++)
    out.push(pollen(-1.2 + 0.2 * (i % 6), 0.3 + 0.2 * Math.floor(i / 6), POLLEN_R))
  return out
}

describe('6d-1 성능', () => {
  it('observe: 공 44개·HIVE 둘·FLOWER 넷에서 한 번 약 0.05 ms(목표), TeleOp·Autonomous 모두', () => {
    const balls = scene()
    expect(balls).toHaveLength(44)
    const view = makeView({ balls, pose: { x: -0.9, y: -1.3, yaw: 0.2 } })
    const results: Record<string, number> = {}
    for (const flavor of ['teleop', 'autonomous'] as const) {
      const obs = makeObserver(flavor)
      let tick = 0
      const run = (n: number): void => {
        for (let i = 0; i < n; i++) {
          obs.observe(tick * TICK, 0, view)
          tick++
          // 사건 목록이 쌓이지 않게 비운다(관측기를 부르는 쪽이 틱마다 하는 일)
          obs.drainEvents()
        }
      }
      // 첫 관측에서 이미 안인 공은 반칙이 아니라 시작 기준이다(사건 폭주 없음)
      run(1)
      results[flavor] = perCall(run)
      expect(obs.score().red.gardenCount).toBe(4)
      expect(obs.score().red.flowersOwned).toBeGreaterThanOrEqual(1)
    }
    console.info(
      `6d-1 성능 observe: 공 44·HIVE 2·FLOWER 4, TeleOp ${results.teleop.toFixed(4)} ms, Autonomous ${results.autonomous.toFixed(4)} ms(목표 0.05)`
    )
    expect(results.teleop).toBeLessThan(0.25)
    expect(results.autonomous).toBeLessThan(0.25)
  }, 60_000)

  it('matchView + atRest: 모든 묶음과 프리로드가 있는 월드에서 한 번 약 0.01 ms(목표)', () => {
    const world = new PhysicsWorld(
      ballWorldSpec({
        elements: {
          groups: ['garden', 'flower', 'hiveCell'],
          preloads: [{ kind: 'pollen', body: -1, position: { x: 0, y: 0, z: 0.1 } }]
        }
      })
    )
    for (let k = 0; k < 20; k++) world.step(k * TICK, {})
    let sink = 0
    const run = (n: number): void => {
      for (let i = 0; i < n; i++) {
        const view = world.matchView()
        sink += view.hives.length + (world.atRest() ? 1 : 0)
      }
    }
    const time = perCall(run)
    expect(sink).toBeGreaterThan(0)
    console.info(
      `6d-1 성능 matchView + atRest: 공 ${world.matchView().balls?.count ?? 0}·HIVE ${world.matchView().hives.length} 한 번 ${time.toFixed(4)} ms(목표 0.01)`
    )
    expect(time).toBeLessThan(0.05)
  }, 60_000)
})
