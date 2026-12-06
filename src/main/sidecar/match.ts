import { MatchObserver } from '../../shared/sim/match/matchObserver'
import type { MatchFlavor } from '../../shared/sim/match/types'
import type { FieldSpec } from '../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../shared/sim/seasons/seasons'
import type { ValidRequest } from './launch'
import type { SessionMatch } from './session'
import type { SimWorld } from './world'

// 경기 관측기(6d-1, spec-6d1 §5.1)를 실행마다 만든다. 점수·경기 시계는 렌더러의 개인 실행 설정(PlayInitRequest.match)이 켰을 때,
// 세계가 읽기 접근자 matchView를 갖고(PhysicsWorld, 빈 세계 EMPTY_WORLD는 없다), 시즌에 득점표(FieldSpec.scoring)가 있을 때만
// 만든다. 하나라도 아니면 null이고, 세션은 경기 이벤트를 하나도 보내지 않는다(관측기가 없는 실행은 예전과 같은 바이트다).
// 시즌 풀이는 인자로 바꿀 수 있다(시험이 득점표 있는 시즌을 만들어 넣는다).

export type MatchFactory = (request: ValidRequest, world: SimWorld) => SessionMatch | null

export function createSessionMatch(
  request: ValidRequest,
  world: SimWorld,
  resolve: (season: FieldSpec['season']) => FieldSpec = resolveSeason
): SessionMatch | null {
  const options = request.match
  if (options === undefined || !options.scoring) return null
  // 세계 설명이 없으면 로봇이 없다(빈 세계). matchView가 없는 세계도 읽을 상태가 없다
  const spec = request.world
  if (spec === null || typeof world.matchView !== 'function') return null
  const field = resolve(spec.field.season)
  const scoring = field.scoring
  if (!scoring) return null
  const flavor: MatchFlavor = request.opMode.flavor === 'Autonomous' ? 'autonomous' : 'teleop'
  // TeleOp 2:00 자동 정지는 TeleOp OpMode에만 뜻이 있다(Autonomous는 기존 30초 자동 정지가 있다)
  const stopTeleopAtEnd = flavor === 'teleop' && options.stopTeleopAtEnd
  return {
    observer: new MatchObserver(field, spec, {
      alliance: options.alliance,
      flavor,
      stopAtEnd: stopTeleopAtEnd
    }),
    stopTeleopAtEnd,
    teleopSeconds: scoring.periods.teleop
  }
}
