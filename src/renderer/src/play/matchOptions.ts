import type { PlayMatchOptions } from '../../../shared/play'
import type { SeasonId } from '../../../shared/sim/seasons/fieldSpec'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import type { RendererPlaySettings } from './playSettings'

// INIT이 메인에 보내는 경기 관측기 설정(6d-1, spec-6d1 §6): 개인 실행 설정(로봇의 얼라이언스·점수 켜기·TeleOp 자동 정지)을
// PlayInitRequest.match로 옮긴다. 순수 함수라 시험이 요청의 모양을 그대로 확인한다.

// 그 시즌에 득점표(FieldSpec.scoring)가 있는가. 'none'·모르는 시즌은 득점표가 없다(그 실행의 시즌으로 묻는다: 실행 중 문서
// 시즌이 바뀌어도 실행은 INIT 때 시즌 그대로다)
export function seasonHasScoring(season: SeasonId): boolean {
  return resolveSeason(season).scoring != null
}

// PlayInitRequest.match: 로봇이 있는 세계 설명(hasWorld)이 없거나 시즌에 득점표가 없으면 키를 보내지 않는다(undefined, 예전
// 요청과 같다). 있으면 얼라이언스는 설정 그대로, scoring은 점수 켜기 설정과 득점표의 곱, stopTeleopAtEnd는 설정 그대로다.
// 점수를 끄고 TeleOp 자동 정지만 켠 설정도 그대로 보낸다(관측기를 만들지 않는 호스트가 정한다).
export function matchRequestFor(
  settings: Pick<RendererPlaySettings, 'alliance' | 'matchScore' | 'autoStopTeleop'>,
  options: { hasWorld: boolean; seasonHasScoring: boolean }
): PlayMatchOptions | undefined {
  if (!options.hasWorld || !options.seasonHasScoring) return undefined
  return {
    alliance: settings.alliance,
    scoring: settings.matchScore && options.seasonHasScoring,
    stopTeleopAtEnd: settings.autoStopTeleop
  }
}
