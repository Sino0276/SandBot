import type { BallRays } from '../ballRays'
import type { Alliance, FieldHiveKey } from '../seasons/fieldSpec'
import type { SimPose } from '../worldSpec'

// 6d-1: 경기 관측기(점수·경기 시계·규칙 알림)가 쓰는 타입(spec-6d1 §1). 순수 타입이고 값은 `emptyMatchScore`뿐이다.
// 시뮬레이터(PhysicsWorld)는 읽기 접근자 `matchView()`로 상태를 내줄 뿐 경기를 모른다. 점수·시계·알림은 메인 프로세스의
// MatchObserver가 틱마다 그 상태를 읽어 센다(월드의 바이트에는 아무 영향이 없다).

export type { Alliance }

// OpMode 종류에서 온 경기 구간 틀: Autonomous OpMode는 AUTO(+전환) 구간, TeleOp OpMode는 TELEOP 구간을 센다
export type MatchFlavor = 'autonomous' | 'teleop'

// START 전 pre → AUTO 30 s → 전환 8 s → TELEOP 2:00 → ended(CM 10.1·10.4). Autonomous OpMode는 pre → auto(→ transition → ended),
// TeleOp OpMode는 pre → teleop → ended다.
export type MatchPhase = 'pre' | 'auto' | 'transition' | 'teleop' | 'ended'

export type MatchClock = {
  phase: MatchPhase
  // START 뒤 흐른 가상 시간(초). START 전이면 0
  seconds: number
  // 지금 구간(auto·transition·teleop)의 남은 시간(초). pre·ended면 null
  periodRemaining: number | null
  // TELEOP 시계 기준 남은 시간이 finalSeconds(60초) 이하(G410·G426). AUTO 구간·전환은 늘 false
  finalMinute: boolean
}

// 한 알라이언스의 득점 내역. 점수는 시즌 데이터 FieldScoring.points로 센 값이고 항목마다 개수를 함께 둔다.
export type AllianceScore = {
  leave: number
  park: number
  // HIVE TIP: 그 HIVE 색 알라이언스 몫 [가정]
  tipsAuto: number
  tipsTeleop: number
  tipPoints: number
  // 위로 향한 CELL에 남은 공(그 HIVE 색 알라이언스 몫 [가정])
  cellCount: number
  cellPoints: number
  // 이 알라이언스가 가진 FLOWER 수와 그 안의 공 수(소유 = 가장 위 NECTAR의 색)
  flowersOwned: number
  flowerCount: number
  flowerPoints: number
  // 가장 아래 NECTAR가 이 알라이언스 색인 FLOWER 수
  bottomNectar: number
  bottomNectarPoints: number
  // 이 알라이언스 GARDEN 안의 공 수(GARDEN 색 몫, 누가 넣었든)
  gardenCount: number
  gardenPoints: number
  // 상대가 낸 페널티로 이 알라이언스가 받은 점수
  foulPoints: number
  total: number
}

export type MatchScore = Record<Alliance, AllianceScore>

export function emptyAllianceScore(): AllianceScore {
  return {
    leave: 0,
    park: 0,
    tipsAuto: 0,
    tipsTeleop: 0,
    tipPoints: 0,
    cellCount: 0,
    cellPoints: 0,
    flowersOwned: 0,
    flowerCount: 0,
    flowerPoints: 0,
    bottomNectar: 0,
    bottomNectarPoints: 0,
    gardenCount: 0,
    gardenPoints: 0,
    foulPoints: 0,
    total: 0
  }
}

export function emptyMatchScore(): MatchScore {
  return { red: emptyAllianceScore(), blue: emptyAllianceScore() }
}

// 페널티 종류(CM Table 10-4): MINOR 5점·MAJOR 20점은 상대 점수로 간다
export type MatchPenalty = 'minor' | 'major'

// 규칙 알림에서 시뮬레이터가 알아보는 규칙(CM 11장 G-규칙 번호). 점수가 붙는 것은 G410뿐이다(6d-1)
export type MatchRule = 'G407' | 'G410'

// 관측기가 내는 사건(append-only, 순서대로). 렌더러가 규칙·params로 문구를 만든다(번역은 렌더러)
export type MatchEvent =
  | { kind: 'phase'; tNanos: number; phase: MatchPhase }
  // HIVE가 넘어감: hive는 그 HIVE의 색(= 점수를 받는 알라이언스 [가정]), points는 그때 구간의 TIP 점수
  | {
      kind: 'tip'
      tNanos: number
      seconds: number
      hive: Alliance
      phase: MatchPhase
      points: number
    }
  // 점수가 붙는 페널티(6d-1은 G410만): offender가 낸 것이고 credit은 상대(점수를 받는 알라이언스)
  | {
      kind: 'foul'
      tNanos: number
      seconds: number
      rule: MatchRule
      penalty: MatchPenalty
      offender: Alliance
      credit: Alliance
      points: number
      params: Record<string, string>
    }
  // 점수 없는 규칙 알림(심판 판단이 필요한 규칙의 근사 [가정])
  | {
      kind: 'rule'
      tNanos: number
      seconds: number
      rule: MatchRule
      level: 'info' | 'warning'
      params: Record<string, string>
    }
  // 실행의 마지막 평가(정지 대기 뒤) 점수
  | { kind: 'final'; tNanos: number; seconds: number; score: MatchScore }

// 월드가 관측기에게 내주는 읽기 전용 상태(틱 경계). 월드는 이것으로 아무것도 바꾸지 않는다.
export type MatchHiveView = {
  key: FieldHiveKey
  // 몸체 각(rad, 필드 +Y 축), 지금 값
  angle: number
  // 이 실행에서 넘어간 횟수
  tips: number
  asleep: boolean
}

export type MatchView = {
  // 지금 로봇 자세(월드에 로봇이 없으면 null)
  pose: SimPose | null
  // 지금 공 층(6c BallRays, 살아 있는 배열을 가리키므로 틱을 넘어 쥐지 않는다). 공이 없으면 null
  balls: BallRays | null
  // FieldSpec.hives 순서. 움직이는 HIVE가 없으면 빈 배열
  hives: readonly MatchHiveView[]
  // 지금 로봇 충돌체에 닿은 서로 다른 공의 수(G407 CONTROL 근사 [가정]에 쓴다)
  robotTouching: number
}

// 호스트가 관측기를 만들 때 주는 값
export type MatchOptions = {
  alliance: Alliance
  flavor: MatchFlavor
  // TeleOp 2:00에 자동 정지(개인 설정). 관측기는 이 값을 알 뿐 정지는 세션이 한다
  stopAtEnd: boolean
}
