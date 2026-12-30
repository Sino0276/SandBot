import { HumanPlayer } from '../../shared/sim/match/humanPlayer'
import type { FieldSpec } from '../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../shared/sim/seasons/seasons'
import type { ValidRequest } from './launch'
import type { SimWorld } from './world'

// 사람 선수의 NECTAR 투입(6d-2, spec-6d2 §4)을 실행마다 만든다. 렌더러의 개인 실행 설정이 켰고(PlayInitRequest.humanPlayer), 세계
// 설명에 묶음 humanPlayer가 있고, 세계가 읽기 접근자 matchView와 투입 요청 setHumanEntries를 가질 때만이다. 하나라도 아니면
// null이고 세션은 예전과 같다. 점수(createSessionMatch)와 따로라 점수를 꺼도 투입은 동작한다.

export type SessionHumanPlayer = Pick<HumanPlayer, 'plan'>

export type HumanPlayerFactory = (
  request: ValidRequest,
  world: SimWorld
) => SessionHumanPlayer | null

export function createSessionHumanPlayer(
  request: ValidRequest,
  world: SimWorld,
  resolve: (season: FieldSpec['season']) => FieldSpec = resolveSeason
): SessionHumanPlayer | null {
  const options = request.humanPlayer
  const spec = request.world
  if (options === undefined || !spec?.elements?.groups.includes('humanPlayer')) return null
  if (typeof world.matchView !== 'function' || typeof world.setHumanEntries !== 'function')
    return null
  return new HumanPlayer(resolve(spec.field.season), {
    flavor: request.opMode.flavor === 'Autonomous' ? 'autonomous' : 'teleop',
    delaySeconds: options.delaySeconds
  })
}
