import { REENTRY_DELAY_NANOS } from '../elements/elementData'
import { ELEMENT_FLAG_OUT } from '../elements/gameState'
import type { Alliance, FieldHiveKey, FieldSpec } from '../seasons/fieldSpec'
import type { SimElementKind } from '../worldSpec'
import type { MatchFlavor, MatchView } from './types'

// 사람 선수의 NECTAR 투입 일정(6d-2, docs/research/6d/spec-6d2.md). 순수·결정적이고 월드에 아무것도 쓰지 않는다: 틱마다 관측 상태
// (경기 관측기와 같은 MatchView)를 받아 "지금 넣으려는 공 번호"를 돌려주고, 세션이 그것을 월드에 넘긴다(다음 틱 경계에 빈 자리가
// 있으면 놓인다). 월드는 경기를 모른다. 점수·경기 시계(MatchObserver)와 따로라 점수를 꺼도 동작한다.
//
// 규칙 [확인: CM G426]: 자기 색 HIVE가 넘어갈 때마다 NECTAR 하나를 더 넣을 수 있고, TELEOP 남은 시간이 60초 이하면 남은 것을 모두
// 넣을 수 있다. 필드 밖으로 나간 NECTAR는 언제든 다시 넣는다(CM 10.8.2). 넣기까지 걸리는 시간은 규정에 없다.

// 투입 지연(초)의 기본값과 범위. 공 하나를 넣는 데 걸리는 시간이라 여러 개를 넣을 때는 공마다 걸린다 [가정: 공식 시간·실측이 없다.
// 필드 밖 POLLEN을 다시 넣는 시간(REENTRY_DELAY_NANOS)과 같은 값, 사용자 결정 2026-12-31]
export const DEFAULT_HUMAN_PLAYER_DELAY = 3
// [결정: 60초 구간 안에 5개를 넣을 수 있는 가장 긴 지연이 12초다. 그보다 넉넉한 상한]
export const MAX_HUMAN_PLAYER_DELAY = 30

const NANOS = 1e9

// 얼라이언스 하나의 사람 선수
type Station = {
  hive: FieldHiveKey
  // 아직 한 번도 넣지 않은 공 번호(앞에서부터 넣는다)
  waiting: number[]
  // 넣은 수와 HIVE TIP으로 허락된 수
  entered: number
  granted: number
  // 다음 공을 준비하기 시작한 시각(ns). 넣을 공이 없으면 −1
  since: number
}

const HIVE_OF: Record<Alliance, FieldHiveKey> = { red: 'hiveRed', blue: 'hiveBlue' }

export class HumanPlayer {
  private readonly kinds: ReadonlyMap<SimElementKind, Alliance>
  private readonly delay: number
  // TELEOP에서 남은 공을 모두 넣을 수 있게 되는 경기 시각(ns). 그 구간이 없으면 Infinity
  private readonly finalAt: number
  private stations: Station[] | null = null
  private readonly lastTips = new Map<FieldHiveKey, number>()
  // 넣었거나 배치에 있던 공이 필드 밖으로 나간 시각(ns). 필드 안이면 −1
  private outSince = new Float64Array(0)

  constructor(field: FieldSpec, options: { flavor: MatchFlavor; delaySeconds: number }) {
    this.kinds = new Map((field.elements?.humanPlayer ?? []).map((h) => [h.kind, h.alliance]))
    this.delay = options.delaySeconds * NANOS
    const scoring = field.scoring
    // Autonomous OpMode에는 마지막 60초 규칙이 없다 [확인: G426은 TELEOP 남은 시간 기준]
    this.finalAt =
      options.flavor === 'teleop' && scoring
        ? (scoring.periods.teleop - scoring.finalSeconds) * NANOS
        : Infinity
  }

  // 틱 경계마다(세계를 돌린 뒤) 한 번. startNanos는 START가 적용된 틱의 가상 시간(아직이면 null). 돌려준 번호 순서대로 넣는다
  plan(tNanos: number, startNanos: number | null, view: MatchView): number[] {
    const balls = view.balls
    if (balls === null || balls.count === 0) return []
    const isOut = (i: number): boolean => (balls.flags[i] & ELEMENT_FLAG_OUT) !== 0
    const stations = (this.stations ??= this.begin(balls.count, balls.kinds, isOut))
    const started = startNanos !== null

    // 넘어간 횟수: START 전에 넘어간 것은 세지 않는다
    for (const hive of view.hives) {
      const before = this.lastTips.get(hive.key) ?? hive.tips
      this.lastTips.set(hive.key, hive.tips)
      if (!started || hive.tips <= before) continue
      for (const s of stations) if (s.hive === hive.key) s.granted += hive.tips - before
    }

    const entries: number[] = []
    const final = started && tNanos - startNanos >= this.finalAt
    for (const s of stations) {
      // 앞 요청이 이루어졌다: 다음 공은 지금부터 다시 준비한다
      while (s.waiting.length > 0 && !isOut(s.waiting[0])) {
        this.outSince[s.waiting[0]] = -1
        s.waiting.shift()
        s.entered++
        s.since = -1
      }
      const due = started && s.waiting.length > 0 && (final || s.granted > s.entered)
      if (!due) {
        s.since = -1
        continue
      }
      if (s.since < 0) s.since = tNanos
      if (tNanos - s.since >= this.delay) entries.push(s.waiting[0])
    }

    // 필드 밖으로 나간 NECTAR: 투입 지연과 따로 POLLEN과 같은 시간 뒤 다시 넣는다(TIP 허락 수에 세지 않는다)
    for (let i = 0; i < balls.count; i++) {
      if (!this.kinds.has(balls.kinds[i]) || Number.isNaN(this.outSince[i])) continue
      if (!isOut(i)) {
        this.outSince[i] = -1
        continue
      }
      if (this.outSince[i] < 0) this.outSince[i] = tNanos
      if (started && tNanos - this.outSince[i] >= REENTRY_DELAY_NANOS) entries.push(i)
    }
    return entries
  }

  // 첫 관측에서 이미 필드 밖인 NECTAR가 사람 선수가 든 공이다(outSince NaN: 나간 공으로 세지 않는다)
  private begin(
    count: number,
    kinds: ArrayLike<SimElementKind>,
    isOut: (i: number) => boolean
  ): Station[] {
    this.outSince = new Float64Array(count).fill(-1)
    return [...this.kinds].map(([kind, alliance]) => {
      const waiting: number[] = []
      for (let i = 0; i < count; i++)
        if (kinds[i] === kind && isOut(i)) {
          waiting.push(i)
          this.outSince[i] = NaN
        }
      return { hive: HIVE_OF[alliance], waiting, entered: 0, granted: 0, since: -1 }
    })
  }
}
