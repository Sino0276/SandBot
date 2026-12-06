import type { FieldSpec } from '../seasons/fieldSpec'
import type { WorldSpec } from '../worldSpec'
import {
  emptyMatchScore,
  type MatchClock,
  type MatchEvent,
  type MatchOptions,
  type MatchScore,
  type MatchView
} from './types'

// 계약 단계의 뼈대(6d-1 A가 채운다, spec-6d1 §2): 틱마다 월드의 읽기 전용 상태(MatchView)를 읽어 경기 시계·점수·사건을
// 센다. 순수·결정적이고(벽시계·난수·Map 순서에 기대지 않음) 월드에는 아무것도 쓰지 않는다.
export class MatchObserver {
  readonly field: FieldSpec
  readonly spec: WorldSpec
  readonly options: MatchOptions

  // field: 얼린 FieldSpec(시즌), spec: 세계 설명(로봇 외곽 footprint·시작 자세), options: 알라이언스·OpMode 종류
  constructor(field: FieldSpec, spec: WorldSpec, options: MatchOptions) {
    this.field = field
    this.spec = spec
    this.options = options
  }

  // 틱 경계마다. tNanos: 이 틱의 가상 시간, startNanos: START가 온 틱의 가상 시간(아직이면 null)
  observe(tNanos: number, startNanos: number | null, view: MatchView): void {
    void tNanos
    void startNanos
    void view
  }

  // STOP이 적용된 틱(또는 TeleOp 2:00·Autonomous 자동 정지가 STOP을 보낸 틱)에 한 번: 경기가 끝났다. 아직 평가하지 않은 구간 끝
  // 항목(LEAVE·AUTO PARK, TELEOP PARK)을 지금 상태로 정하고 phase를 ended로 바꾼다. 그 뒤에도 observe가 정지 대기 동안 이어진다
  stop(tNanos: number, startNanos: number | null, view: MatchView): void {
    void tNanos
    void startNanos
    void view
  }

  // 실행이 끝나 정지 대기까지 마친 뒤 마지막 평가(final 사건을 낸다)
  finish(tNanos: number, startNanos: number | null, view: MatchView): void {
    void tNanos
    void startNanos
    void view
  }

  clock(): MatchClock {
    return { phase: 'pre', seconds: 0, periodRemaining: null, finalMinute: false }
  }

  // 지금까지의 점수(살아 있는 값: 경기 끝에 판정하는 항목은 지금 상태로 센 미리보기)
  score(): MatchScore {
    return emptyMatchScore()
  }

  // 마지막으로 꺼낸 뒤 쌓인 사건(순서대로, 꺼내면 비운다)
  drainEvents(): MatchEvent[] {
    return []
  }
}
