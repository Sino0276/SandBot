import { describe, expect, it } from 'vitest'
import { resolveSeason } from '../../../shared/sim/seasons/seasons'
import { matchRequestFor, seasonHasScoring } from './matchOptions'
import { DEFAULT_PLAY_SETTINGS, type RendererPlaySettings } from './playSettings'

// INIT 요청의 경기 관측기 설정(6d-1, spec-6d1 §6): 개인 설정과 실행의 사정에서 PlayInitRequest.match를 만든다

const settings = (patch: Partial<RendererPlaySettings> = {}): RendererPlaySettings => ({
  ...DEFAULT_PLAY_SETTINGS,
  ...patch
})

describe('seasonHasScoring', () => {
  it("득점표가 없는 시즌('none')은 거짓이다(모르는 시즌 글자는 호출하는 쪽이 'none'으로 푼 뒤 넘긴다)", () => {
    expect(seasonHasScoring('none')).toBe(false)
  })

  it('시즌 데이터의 득점표 유무를 그대로 따른다', () => {
    // 득점표 데이터는 공유 sim(시즌 데이터)이 정한다: 있으면 참, 없으면 거짓이다
    expect(seasonHasScoring('biobuzz')).toBe(resolveSeason('biobuzz').scoring != null)
  })
})

describe('matchRequestFor', () => {
  it('세계 설명이 없으면(로봇 없음) 보내지 않는다', () => {
    expect(matchRequestFor(settings(), { hasWorld: false, seasonHasScoring: true })).toBeUndefined()
  })

  it('득점표가 없는 시즌이면 보내지 않는다(none의 요청은 예전과 같은 바이트)', () => {
    expect(matchRequestFor(settings(), { hasWorld: true, seasonHasScoring: false })).toBeUndefined()
  })

  it('기본값: 빨강, 점수를 세고, TeleOp 자동 정지는 끈다', () => {
    expect(matchRequestFor(settings(), { hasWorld: true, seasonHasScoring: true })).toEqual({
      alliance: 'red',
      scoring: true,
      stopTeleopAtEnd: false
    })
  })

  it('알라이언스와 자동 정지를 그대로 넘긴다', () => {
    expect(
      matchRequestFor(settings({ alliance: 'blue', autoStopTeleop: true }), {
        hasWorld: true,
        seasonHasScoring: true
      })
    ).toEqual({ alliance: 'blue', scoring: true, stopTeleopAtEnd: true })
  })

  it('점수·경기 시계를 끄면 scoring만 거짓이고 나머지 값은 그대로 보낸다(메인이 처리를 정한다)', () => {
    expect(
      matchRequestFor(settings({ matchScore: false, autoStopTeleop: true, alliance: 'blue' }), {
        hasWorld: true,
        seasonHasScoring: true
      })
    ).toEqual({ alliance: 'blue', scoring: false, stopTeleopAtEnd: true })
  })

  it('경기 요소(공) 설정은 관계없다', () => {
    const result = (gameElements: boolean): unknown =>
      matchRequestFor(settings({ gameElements }), { hasWorld: true, seasonHasScoring: true })
    expect(result(false)).toEqual(result(true))
  })
})
