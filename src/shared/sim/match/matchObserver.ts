import { ELEMENT_FLAG_OUT } from '../elements/gameState'
import type { Alliance, FieldRect, FieldScoring, FieldSpec } from '../seasons/fieldSpec'
import type { WorldSpec } from '../worldSpec'
import {
  emptyAllianceScore,
  emptyMatchScore,
  type AllianceScore,
  type MatchClock,
  type MatchEvent,
  type MatchOptions,
  type MatchPhase,
  type MatchScore,
  type MatchView
} from './types'

// 6d-1 경기 관측기(spec-6d1 §3): 틱마다 월드의 읽기 전용 상태(MatchView)를 읽어 경기 시계·점수·사건을 센다. 순수·결정적이고(벽시계·
// 난수·Map 순서에 기대지 않는다. 초월 함수는 로봇 요의 cos·sin과 HIVE 각의 cos·sin뿐이다) 월드에는 아무것도 쓰지 않는다. 틱마다
// 불리므로 할당을 줄였다(공 44개·HIVE 둘·FLOWER 넷에서 한 번 0.05 ms 안, 시험이 기록한다).
//
// 시간은 정수 나노초다. 경기 시계의 기준 START는 호스트가 틱 시각으로 준다(startNanos, 아직이면 null). 점수는 매 관측마다 상태에서
// 다시 센다(누적 오차 없음). 사건에서 오는 항목(TIP·페널티)만 누적한다.

// 한 번 실행에 남기는 사건 수 한도(표시용 목록, 오래된 것부터 버린다) [결정: spec-6d1 §3.5]
export const MAX_MATCH_EVENTS = 500
// G407 알림 한도(실행마다) [결정: spec-6d1 §3.4. 되풀이되는 알림이 목록을 채우지 않게]
export const MAX_RULE_EVENTS = 20
// G407 CONTROL 근사: 로봇 충돌체에 닿은 공이 이 수 이상인 상태가 이 시간 이어지면 알린다 [가정: CM 용어집은 CONTROL의 수치를 정하지
// 않는다(ROBOT이 SCORING ELEMENT의 움직임을 제한하는 것). 5개 이상이 1.0 s 이상은 어림이다. 대체: 필드 심판의 판정·FIRST Q&A]
export const CONTROL_MIN_BALLS = 5
export const CONTROL_MIN_NANOS = 1_000_000_000

const NANOS = 1e9
const RED = 0
const BLUE = 1
const allianceIndex = (alliance: Alliance): number => (alliance === 'red' ? RED : BLUE)
const ALLIANCES: readonly Alliance[] = ['red', 'blue']
const other = (alliance: Alliance): Alliance => (alliance === 'red' ? 'blue' : 'red')

// 사각형 안에서 점까지의 거리 제곱(안이면 0)
function rectDistanceSquared(rect: FieldRect, x: number, y: number): number {
  const dx = Math.max(rect[0] - x, 0, x - rect[2])
  const dy = Math.max(rect[1] - y, 0, y - rect[3])
  return dx * dx + dy * dy
}

type FlowerAxis = { structure: number; x: number; y: number }
type GardenZone = { alliance: Alliance; rect: FieldRect }
type HivePivot = { key: string; x: number; y: number; z: number }

function copyAlliance(a: AllianceScore): AllianceScore {
  return { ...a }
}

export class MatchObserver {
  readonly field: FieldSpec
  readonly spec: WorldSpec
  readonly options: MatchOptions

  // 득점표. 없으면(시즌 'none') 관측기는 아무것도 하지 않는다(시계는 pre, 점수 0)
  private readonly scoring: FieldScoring | null
  private readonly autonomous: boolean
  private readonly own: Alliance
  // 구조물·구역·HIVE에서 한 번 만든 표(시즌 배열 순서 그대로)
  private readonly flowers: readonly FlowerAxis[]
  private readonly gardens: readonly GardenZone[]
  private readonly parkRect: FieldRect | null
  private readonly pivots: readonly HivePivot[]
  // 로봇 외곽(로봇 좌표, 방향 부호 포함: +1 반시계)
  private readonly footprintX: Float64Array
  private readonly footprintY: Float64Array
  private readonly footprintSign: number
  private readonly worldX: Float64Array
  private readonly worldY: Float64Array

  // 상태
  private phase: MatchPhase = 'pre'
  private elapsed = 0
  private started = false
  private stopped = false
  private finished = false
  private baselined = false
  private readonly total: MatchScore = emptyMatchScore()
  private events: MatchEvent[] = []
  // 앞 관측의 HIVE 넘어간 횟수(HIVE 순번)
  private lastTips: number[] = []
  // 공마다 앞 관측에서 FLOWER 득점 부피 안이었는지와 G410을 이미 냈는지
  private prevIn = new Uint8Array(0)
  private charged = new Uint8Array(0)
  // LEAVE·PARK: START 때 벽에 닿았는지, 구간 끝(또는 정지)에 확정했는지와 확정한 점수
  private touchedAtStart = false
  private leaveAssessed = false
  private leaveFixed = 0
  private parkAssessed = false
  private parkFixed = 0
  // G407: 닿은 공이 문턱 이상이 된 시각(없으면 −1)과 이 에피소드를 이미 알렸는지, 낸 알림 수
  private touchSince = -1
  private touchReported = false
  private ruleEvents = 0
  // 관측마다 다시 쓰는 작업 칸(할당 없음)
  private readonly cell = new Float64Array(2)
  private readonly garden = new Float64Array(2)
  private readonly flowerOwned = new Float64Array(2)
  private readonly flowerBalls = new Float64Array(2)
  private readonly bottom = new Float64Array(2)
  private topZ: Float64Array
  private topBall: Int32Array
  private bottomZ: Float64Array
  private bottomBall: Int32Array
  private inFlowerCount: Int32Array
  // 마지막 관측의 로봇 상태(요의 cos·sin은 한 번만 잰다)
  private cosYaw = 1
  private sinYaw = 0
  // STOP이 적용된 틱의 경기 시간(ns). STOP 뒤 정지 대기 동안 시계 표시(seconds·finalMinute)는 이 값에 멈춘다. 사건의 seconds와
  // final은 실제로 흐른 시간 그대로다(정지 대기 중의 TIP·반칙은 그때의 시각이다)
  private stopElapsed = 0

  // field: 얼린 FieldSpec(시즌), spec: 세계 설명(로봇 외곽 footprint), options: 얼라이언스·OpMode 종류
  constructor(field: FieldSpec, spec: WorldSpec, options: MatchOptions) {
    this.field = field
    this.spec = spec
    this.options = options
    this.scoring = field.scoring ?? null
    this.autonomous = options.flavor === 'autonomous'
    this.own = options.alliance
    this.flowers = field.structures.flatMap((s, i): FlowerAxis[] => {
      if (s.key !== 'flower' || s.carrier !== 'field') return []
      // 위 고리 부품의 중심이 FLOWER 축이다(부품이 없으면 봉투 상자 중심)
      const ring = s.parts?.find((part) => part.key === 'flowerRingTop')
      const center = ring ? ring.shape.center : s.shape.center
      return [{ structure: i, x: center.x, y: center.y }]
    })
    this.gardens = field.zones
      .filter((z) => z.key === 'garden')
      .map((z) => ({ alliance: z.alliance, rect: z.rect }))
    this.parkRect =
      field.zones.find((z) => z.key === 'loadingZone' && z.alliance === this.own)?.rect ?? null
    this.pivots = field.hives.map((h) => ({
      key: h.key,
      x: h.pivot.x,
      y: h.pivot.y,
      z: h.pivot.z
    }))
    const footprint = spec.robot.footprint
    this.footprintX = Float64Array.from(footprint, (p) => p.x)
    this.footprintY = Float64Array.from(footprint, (p) => p.y)
    let area = 0
    for (let i = 0; i < footprint.length; i++) {
      const a = footprint[i]
      const b = footprint[(i + 1) % footprint.length]
      area += a.x * b.y - b.x * a.y
    }
    this.footprintSign = area < 0 ? -1 : 1
    this.worldX = new Float64Array(footprint.length)
    this.worldY = new Float64Array(footprint.length)
    this.topZ = new Float64Array(this.flowers.length)
    this.topBall = new Int32Array(this.flowers.length)
    this.bottomZ = new Float64Array(this.flowers.length)
    this.bottomBall = new Int32Array(this.flowers.length)
    this.inFlowerCount = new Int32Array(this.flowers.length)
  }

  // 틱 경계마다. tNanos: 이 틱의 가상 시간, startNanos: START가 온 틱의 가상 시간(아직이면 null)
  observe(tNanos: number, startNanos: number | null, view: MatchView): void {
    if (this.scoring === null || this.finished) return
    this.update(tNanos, startNanos, view, false)
  }

  // STOP이 적용된 틱(또는 TeleOp 2:00·Autonomous 자동 정지가 STOP을 보낸 틱)에 한 번: 경기가 끝났다. 아직 평가하지 않은 구간 끝
  // 항목(LEAVE·AUTO PARK, TELEOP PARK)을 지금 상태로 정하고 phase를 ended로 바꾼다. 그 뒤에도 observe가 정지 대기 동안 이어진다
  stop(tNanos: number, startNanos: number | null, view: MatchView): void {
    if (this.scoring === null || this.finished || this.stopped) return
    this.update(tNanos, startNanos, view, true)
  }

  // 실행이 끝나 정지 대기까지 마친 뒤 마지막 평가(final 사건을 낸다). STOP 없이 끝난 실행(OpMode가 스스로 끝남)은 지금 멈춘 것으로 본다
  finish(tNanos: number, startNanos: number | null, view: MatchView): void {
    if (this.scoring === null || this.finished) return
    this.update(tNanos, startNanos, view, !this.stopped)
    this.finished = true
    this.push({ kind: 'final', tNanos, seconds: this.elapsed / NANOS, score: this.score() })
  }

  clock(): MatchClock {
    const scoring = this.scoring
    if (scoring === null || !this.started)
      return { phase: this.phase, seconds: 0, periodRemaining: null, finalMinute: false }
    const { auto, transition, teleop } = scoring.periods
    let end = -1
    if (!this.stopped) {
      if (this.phase === 'auto') end = auto
      else if (this.phase === 'transition') end = auto + transition
      else if (this.phase === 'teleop') end = teleop
    }
    // 시계는 STOP 틱에서 멈춘다(정지 대기 동안 숫자가 더 가거나 "마지막 1분"이 새로 켜지지 않게)
    const shown = this.stopped ? this.stopElapsed : this.elapsed
    return {
      phase: this.phase,
      seconds: shown / NANOS,
      periodRemaining: end < 0 ? null : (end * NANOS - shown) / NANOS,
      finalMinute: !this.autonomous && shown >= (teleop - scoring.finalSeconds) * NANOS
    }
  }

  // 지금까지의 점수(살아 있는 값: 경기 끝에 판정하는 항목은 지금 상태로 센 미리보기). 사본이다
  score(): MatchScore {
    return { red: copyAlliance(this.total.red), blue: copyAlliance(this.total.blue) }
  }

  // 마지막으로 꺼낸 뒤 쌓인 사건(순서대로, 꺼내면 비운다)
  drainEvents(): MatchEvent[] {
    const out = this.events
    this.events = []
    return out
  }

  // ---- 안쪽 ----

  private push(event: MatchEvent): void {
    this.events.push(event)
    if (this.events.length > MAX_MATCH_EVENTS)
      this.events.splice(0, this.events.length - MAX_MATCH_EVENTS)
  }

  // 시간으로 정한 구간. 시작 전이면 pre, 정지했으면 ended
  private phaseAt(elapsed: number): MatchPhase {
    const { auto, transition, teleop } = (this.scoring as FieldScoring).periods
    if (this.autonomous) {
      if (elapsed < auto * NANOS) return 'auto'
      return elapsed < (auto + transition) * NANOS ? 'transition' : 'ended'
    }
    return elapsed < teleop * NANOS ? 'teleop' : 'ended'
  }

  private setPhase(tNanos: number, phase: MatchPhase): void {
    if (phase === this.phase) return
    this.phase = phase
    this.push({ kind: 'phase', tNanos, phase })
  }

  // 한 관측. stopping이면 이 틱이 STOP이 적용된 틱이다(구간 끝 항목을 지금 상태로 확정하고 ended로 간다)
  private update(
    tNanos: number,
    startNanos: number | null,
    view: MatchView,
    stopping: boolean
  ): void {
    const scoring = this.scoring as FieldScoring
    const pose = view.pose
    if (pose) {
      this.cosYaw = Math.cos(pose.yaw)
      this.sinYaw = Math.sin(pose.yaw)
    }
    const first = !this.baselined
    this.baselined = true
    const starting = startNanos !== null && !this.started
    if (starting) {
      // START가 온 틱: 이 틱의 벽 접촉이 "START 때 닿았다"는 사실이다(LEAVE)
      this.started = true
      this.touchedAtStart = pose ? this.touchesWall(pose, scoring) : false
    }
    this.elapsed = startNanos === null ? 0 : Math.max(0, tNanos - startNanos)
    // 시간으로 정한 구간(정지한 뒤에는 ended로 남는다)
    if (this.started && !this.stopped) this.setPhase(tNanos, this.phaseAt(this.elapsed))
    const running = this.phase === 'auto' || this.phase === 'transition' || this.phase === 'teleop'
    const counting = this.started

    // 앞 관측과 비교하는 사건: TIP(넘어간 횟수 늘음), G410(NECTAR가 FLOWER 득점 부피로 들어옴), G407(오래 쥠)
    this.detectTips(tNanos, view, counting, scoring)
    this.scanBalls(tNanos, view, first, running, scoring)
    this.detectControl(tNanos, view, running)

    // 구간 끝(또는 정지) 항목 확정
    if (this.started) {
      if (
        this.autonomous &&
        !this.leaveAssessed &&
        (stopping || this.elapsed >= scoring.periods.auto * NANOS)
      )
        this.assessLeave(pose, scoring)
      const parkAt = this.autonomous ? scoring.periods.auto : scoring.periods.teleop
      if (!this.parkAssessed && (stopping || this.elapsed >= parkAt * NANOS))
        this.assessPark(pose, scoring)
    }
    if (stopping) {
      this.stopElapsed = this.elapsed
      this.stopped = true
      this.setPhase(tNanos, 'ended')
    }
    this.recompute(view, pose, counting, scoring)
  }

  // ---- 사건 ----

  private detectTips(
    tNanos: number,
    view: MatchView,
    counting: boolean,
    scoring: FieldScoring
  ): void {
    const hives = view.hives
    if (this.lastTips.length !== hives.length) this.lastTips = hives.map((h) => h.tips)
    for (let k = 0; k < hives.length; k++) {
      const hive = hives[k]
      const delta = hive.tips - this.lastTips[k]
      this.lastTips[k] = hive.tips
      if (!counting || delta <= 0) continue
      // 점수는 그 HIVE 색 얼라이언스 몫 [가정: CM 10.5.1은 누구 몫인지 말하지 않는다(Q&A 59 미답)]. 열(AUTO·TELEOP)은 OpMode 종류가 정한다
      const alliance: Alliance = hive.key === 'hiveRed' ? 'red' : 'blue'
      const points = this.autonomous ? scoring.points.tipAuto : scoring.points.tipTeleop
      const side = this.total[alliance]
      for (let n = 0; n < delta; n++) {
        if (this.autonomous) side.tipsAuto++
        else side.tipsTeleop++
        side.tipPoints += points
        this.push({
          kind: 'tip',
          tNanos,
          seconds: this.elapsed / NANOS,
          hive: alliance,
          phase: this.phase,
          points
        })
      }
    }
  }

  // 공 한 번 훑기: FLOWER 안 공과 소유·Bottom NECTAR, G410 진입, 작업 칸 채우기(CELL·GARDEN은 recompute가 같은 칸을 채운다)
  private scanBalls(
    tNanos: number,
    view: MatchView,
    first: boolean,
    running: boolean,
    scoring: FieldScoring
  ): void {
    const balls = view.balls
    const flowerCount = this.flowers.length
    this.flowerOwned.fill(0)
    this.flowerBalls.fill(0)
    this.bottom.fill(0)
    if (balls === null || flowerCount === 0 || balls.count === 0) {
      if (this.prevIn.length !== 0) this.prevIn = new Uint8Array(0)
      return
    }
    const n = balls.count
    // 공 수는 한 실행 동안 바뀌지 않는다(6d-1: ElementWorld.count는 생성 때 정해진다). 6d-2의 사람 선수 NECTAR처럼 공이 늘면
    // 공 번호가 안정(덧붙이기만)이어야 하고, 그때는 이 초기화 대신 앞 기억을 늘려 옮긴다
    if (this.prevIn.length !== n) {
      this.prevIn = new Uint8Array(n)
      this.charged = new Uint8Array(n)
      first = true
    }
    this.inFlowerCount.fill(0)
    this.topBall.fill(-1)
    this.bottomBall.fill(-1)
    const { zLow, zHigh, radius } = scoring.flowerVolume
    const centers = balls.centers
    const radii = balls.radii
    const kinds = balls.kinds
    const flags = balls.flags
    const exempt =
      !this.autonomous && this.elapsed >= (scoring.periods.teleop - scoring.finalSeconds) * NANOS
    for (let i = 0; i < n; i++) {
      let now = -1
      if ((flags[i] & ELEMENT_FLAG_OUT) === 0) {
        const x = centers[3 * i]
        const y = centers[3 * i + 1]
        const z = centers[3 * i + 2]
        const r = radii[i]
        if (z + r >= zLow && z - r <= zHigh) {
          for (let f = 0; f < flowerCount; f++) {
            const dx = x - this.flowers[f].x
            const dy = y - this.flowers[f].y
            const reach = radius + r
            if (dx * dx + dy * dy <= reach * reach) {
              now = f
              break
            }
          }
        }
        if (now >= 0) {
          this.inFlowerCount[now]++
          if (kinds[i] !== 'pollen') {
            // 가장 위(같으면 낮은 번호)와 가장 아래(같으면 낮은 번호) NECTAR
            if (this.topBall[now] < 0 || z > this.topZ[now]) {
              this.topBall[now] = i
              this.topZ[now] = z
            }
            if (this.bottomBall[now] < 0 || z < this.bottomZ[now]) {
              this.bottomBall[now] = i
              this.bottomZ[now] = z
            }
          }
        }
      }
      // G410: NECTAR가 득점 부피로 들어오는 순간(앞 관측엔 밖이었음), 마지막 60초 전, NECTAR마다 한 번
      if (kinds[i] !== 'pollen') {
        const inside = now >= 0 ? 1 : 0
        if (
          inside === 1 &&
          this.prevIn[i] === 0 &&
          !first &&
          running &&
          !exempt &&
          this.charged[i] === 0
        ) {
          this.charged[i] = 1
          this.chargeG410(tNanos, this.flowers[now].structure, i, kinds[i], scoring)
        }
        this.prevIn[i] = inside
      }
    }
    // 소유·Bottom NECTAR(색은 NECTAR의 색)
    for (let f = 0; f < flowerCount; f++) {
      const top = this.topBall[f]
      if (top < 0) continue
      const owner = kinds[top] === 'nectarRed' ? RED : BLUE
      this.flowerOwned[owner]++
      this.flowerBalls[owner] += this.inFlowerCount[f]
      this.bottom[kinds[this.bottomBall[f]] === 'nectarRed' ? RED : BLUE]++
    }
  }

  private chargeG410(
    tNanos: number,
    structure: number,
    nectar: number,
    kind: string,
    scoring: FieldScoring
  ): void {
    // 위반한 쪽은 시뮬레이션하는 로봇의 얼라이언스다 [가정: 로봇 하나라 부피로 들어온 NECTAR는 그 로봇 탓이다]. 점수는 상대 몫
    const credit = other(this.own)
    this.total[credit].foulPoints += scoring.fouls.major
    this.push({
      kind: 'foul',
      tNanos,
      seconds: this.elapsed / NANOS,
      rule: 'G410',
      penalty: 'major',
      offender: this.own,
      credit,
      points: scoring.fouls.major,
      // color: 그 NECTAR의 색(사람이 어느 공인지 알아보는 길. 공 번호는 화면 어디에도 없다)
      params: {
        structure: String(structure),
        nectar: String(nectar),
        color: kind === 'nectarRed' ? 'red' : 'blue'
      }
    })
  }

  // G407: 로봇에 닿은 공이 문턱 이상인 상태가 오래 이어지면 한 에피소드마다 알림 하나(점수 없음)
  private detectControl(tNanos: number, view: MatchView, running: boolean): void {
    // 비유한 값은 닿지 않은 것으로 본다(양수 검사)
    if (
      !running ||
      !(Number.isFinite(view.robotTouching) && view.robotTouching >= CONTROL_MIN_BALLS)
    ) {
      this.touchSince = -1
      this.touchReported = false
      return
    }
    if (this.touchSince < 0) this.touchSince = tNanos
    if (this.touchReported || tNanos - this.touchSince < CONTROL_MIN_NANOS) return
    this.touchReported = true
    if (this.ruleEvents >= MAX_RULE_EVENTS) return
    this.ruleEvents++
    this.push({
      kind: 'rule',
      tNanos,
      seconds: this.elapsed / NANOS,
      rule: 'G407',
      level: 'warning',
      params: { count: String(view.robotTouching) }
    })
  }

  // ---- 로봇 ----

  // 외곽 꼭짓점을 필드 좌표로(요 한 번의 cos·sin). 작업 배열 worldX·worldY를 채운다
  private placeFootprint(pose: { x: number; y: number }): void {
    const c = this.cosYaw
    const s = this.sinYaw
    for (let i = 0; i < this.footprintX.length; i++) {
      const px = this.footprintX[i]
      const py = this.footprintY[i]
      this.worldX[i] = pose.x + c * px - s * py
      this.worldY[i] = pose.y + s * px + c * py
    }
  }

  // 로봇 외곽이 둘레 벽에 닿았는지: 어느 꼭짓점이든 벽 안쪽 면과의 간격이 leaveClearance 이하
  private touchesWall(pose: { x: number; y: number }, scoring: FieldScoring): boolean {
    this.placeFootprint(pose)
    const half = this.field.perimeter.innerHalf
    for (let i = 0; i < this.worldX.length; i++)
      if (
        half - Math.max(Math.abs(this.worldX[i]), Math.abs(this.worldY[i])) <=
        scoring.leaveClearance
      )
        return true
    return false
  }

  // 로봇 외곽(볼록 다각형)이 사각형과 넓이가 있게 겹치는지(닿기만 하면 겹치지 않는다). 분리축: 사각형 두 축, 다각형 변 법선
  private overlapsRect(pose: { x: number; y: number }, rect: FieldRect): boolean {
    this.placeFootprint(pose)
    const n = this.worldX.length
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < n; i++) {
      minX = Math.min(minX, this.worldX[i])
      maxX = Math.max(maxX, this.worldX[i])
      minY = Math.min(minY, this.worldY[i])
      maxY = Math.max(maxY, this.worldY[i])
    }
    if (!(Math.min(maxX, rect[2]) - Math.max(minX, rect[0]) > 0)) return false
    if (!(Math.min(maxY, rect[3]) - Math.max(minY, rect[1]) > 0)) return false
    const sign = this.footprintSign
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1
      // 바깥 법선(반시계면 (dy, −dx), 시계면 반대)
      const nx = sign * (this.worldY[j] - this.worldY[i])
      const ny = -sign * (this.worldX[j] - this.worldX[i])
      const edge = nx * this.worldX[i] + ny * this.worldY[i]
      const low = Math.min(
        nx * rect[0] + ny * rect[1],
        nx * rect[2] + ny * rect[1],
        nx * rect[0] + ny * rect[3],
        nx * rect[2] + ny * rect[3]
      )
      if (low >= edge) return false
    }
    return true
  }

  private touchingNow(pose: { x: number; y: number } | null, scoring: FieldScoring): boolean {
    return pose ? this.touchesWall(pose, scoring) : false
  }

  private parkingNow(pose: { x: number; y: number } | null): boolean {
    return pose !== null && this.parkRect !== null && this.overlapsRect(pose, this.parkRect)
  }

  // LEAVE: START 때 벽에 닿았고 지금 닿지 않으면 점수 [가정: "no longer contacting"이라 처음부터 벽에서 떨어져 있으면 떠난 것이 아니다]
  private assessLeave(pose: { x: number; y: number } | null, scoring: FieldScoring): void {
    this.leaveAssessed = true
    this.leaveFixed =
      this.touchedAtStart && !this.touchingNow(pose, scoring) ? scoring.points.leave : 0
  }

  private assessPark(pose: { x: number; y: number } | null, scoring: FieldScoring): void {
    this.parkAssessed = true
    this.parkFixed = this.parkingNow(pose)
      ? this.autonomous
        ? scoring.points.parkAuto
        : scoring.points.parkTeleop
      : 0
  }

  // ---- 살아 있는 값(상태에서 매번 다시 센다) ----

  private recompute(
    view: MatchView,
    pose: { x: number; y: number } | null,
    counting: boolean,
    scoring: FieldScoring
  ): void {
    // 시작 전에는 모든 값이 0이다(경기 전에 놓인 공은 점수가 아니다)
    if (!counting) {
      for (const alliance of ALLIANCES) this.total[alliance] = emptyAllianceScore()
      return
    }
    this.cell.fill(0)
    this.garden.fill(0)
    const balls = view.balls
    if (balls !== null && balls.count > 0) {
      this.countCells(view, balls, scoring)
      this.countGardens(balls)
    }
    const points = scoring.points
    // 점수는 OpMode 종류의 열이 정한다(spec §3.2): Autonomous는 LEAVE·PARK·TIP만, TeleOp은 PARK·TIP·CELL·FLOWER·Bottom NECTAR·GARDEN.
    // 개수는 어느 쪽이든 보인다
    const teleop = !this.autonomous
    const leave = this.autonomous
      ? this.leaveAssessed
        ? this.leaveFixed
        : this.touchedAtStart && !this.touchingNow(pose, scoring)
          ? points.leave
          : 0
      : 0
    const park = this.parkAssessed
      ? this.parkFixed
      : this.parkingNow(pose)
        ? this.autonomous
          ? points.parkAuto
          : points.parkTeleop
        : 0
    for (const alliance of ALLIANCES) {
      const k = allianceIndex(alliance)
      const side = this.total[alliance]
      side.leave = alliance === this.own ? leave : 0
      side.park = alliance === this.own ? park : 0
      side.cellCount = this.cell[k]
      side.cellPoints = teleop ? this.cell[k] * points.cell : 0
      side.flowersOwned = this.flowerOwned[k]
      side.flowerCount = this.flowerBalls[k]
      side.flowerPoints = teleop ? this.flowerBalls[k] * points.flower : 0
      side.bottomNectar = this.bottom[k]
      side.bottomNectarPoints = teleop ? this.bottom[k] * points.bottomNectar : 0
      side.gardenCount = this.garden[k]
      side.gardenPoints = teleop ? this.garden[k] * points.garden : 0
      side.total =
        side.leave +
        side.park +
        side.tipPoints +
        side.cellPoints +
        side.flowerPoints +
        side.bottomNectarPoints +
        side.gardenPoints +
        side.foulPoints
    }
  }

  // 위로 향한 CELL 안의 공: 몸체 틀의 x = −sign(각)·|x_cell| 쪽 CELL. 공 중심을 몸체 틀로 옮겨(R_y(−θ)·(c − 피벗)) 오각형 단면 공간 안인지 본다
  private countCells(
    view: MatchView,
    balls: NonNullable<MatchView['balls']>,
    scoring: FieldScoring
  ): void {
    const cavity = scoring.cellCavity
    const centers = balls.centers
    const flags = balls.flags
    const hives = view.hives
    for (let k = 0; k < hives.length; k++) {
      const hive = hives[k]
      const angle = hive.angle
      if (angle === 0 || !Number.isFinite(angle)) continue
      const pivot = this.pivotOf(hive.key)
      if (pivot === null) continue
      const side = angle > 0 ? -1 : 1
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const credit = hive.key === 'hiveRed' ? RED : BLUE
      for (let i = 0; i < balls.count; i++) {
        if ((flags[i] & ELEMENT_FLAG_OUT) !== 0) continue
        const dy = centers[3 * i + 1] - pivot.y
        const ay = Math.abs(dy)
        // 안쪽 검사는 모두 양수 검사다(비유한 좌표의 공은 어느 CELL에도 들지 않는다)
        if (!(ay <= cavity.yHalf)) continue
        const dx = centers[3 * i] - pivot.x
        const dz = centers[3 * i + 2] - pivot.z
        const xb = side * (c * dx - s * dz)
        if (!(xb >= cavity.xBack && xb <= cavity.xMouth)) continue
        const zb = s * dx + c * dz
        if (!(zb >= cavity.zFloor && zb <= cavity.zApex - cavity.roofSlope * ay)) continue
        this.cell[credit]++
      }
    }
  }

  private pivotOf(key: string): HivePivot | null {
    for (const pivot of this.pivots) if (pivot.key === key) return pivot
    return null
  }

  // GARDEN: 공의 수평 원판이 구역 사각형과 겹치면(누가 넣었든) 그 구역 얼라이언스 몫, 공은 첫 구역에만
  private countGardens(balls: NonNullable<MatchView['balls']>): void {
    const centers = balls.centers
    const radii = balls.radii
    const flags = balls.flags
    for (let i = 0; i < balls.count; i++) {
      if ((flags[i] & ELEMENT_FLAG_OUT) !== 0) continue
      const x = centers[3 * i]
      const y = centers[3 * i + 1]
      const r = radii[i]
      for (const zone of this.gardens) {
        if (rectDistanceSquared(zone.rect, x, y) <= r * r) {
          this.garden[allianceIndex(zone.alliance)]++
          break
        }
      }
    }
  }
}
