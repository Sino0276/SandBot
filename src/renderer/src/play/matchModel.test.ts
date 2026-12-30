import i18n, { type TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import en from '../i18n/locales/en'
import ko from '../i18n/locales/ko'
import {
  BALL_ONLY_ROWS,
  MATCH_ROW_KEYS,
  TELEOP_ONLY_ROWS,
  formatMatchTime,
  matchEmptyReason,
  matchLogLines,
  matchRows,
  opponentOf,
  penaltyGiven
} from './matchModel'
import {
  clockAt,
  finalEvent,
  foulEvent,
  phaseEvent,
  ruleEvent,
  scoreOf,
  tipEvent
} from './matchTestkit'
import { EMPTY_MATCH, initialMatch } from './matchState'

// 경기 탭이 보이는 값의 모델(6d-1): 점수 표 행, 시간 글자, 사건 목록 줄, 빈 상태의 이유

let t: TFunction
let tEn: TFunction

beforeAll(async () => {
  const instance = i18n.createInstance()
  await instance.init({
    resources: { ko: { translation: ko }, en: { translation: en } },
    lng: 'ko',
    initAsync: false,
    interpolation: { escapeValue: false }
  })
  t = instance.getFixedT('ko')
  tEn = instance.getFixedT('en')
})

describe('formatMatchTime', () => {
  it('m:ss.s 형식이고 0.1초 아래는 내린다', () => {
    expect(formatMatchTime(0)).toBe('0:00.0')
    expect(formatMatchTime(5.96)).toBe('0:05.9')
    expect(formatMatchTime(30)).toBe('0:30.0')
    expect(formatMatchTime(61.25)).toBe('1:01.2')
    expect(formatMatchTime(158)).toBe('2:38.0')
    expect(formatMatchTime(600.04)).toBe('10:00.0')
  })

  it('틱 시각이 0.1초 경계에 있어도 부동소수점 때문에 한 칸 내려가지 않는다', () => {
    // 0.1초 경계 값(2진 부동소수점으로는 정확히 나타낼 수 없다)
    expect(formatMatchTime(0.3)).toBe('0:00.3')
    expect(formatMatchTime(1.1)).toBe('0:01.1')
    expect(formatMatchTime(4.35)).toBe('0:04.3')
    expect(formatMatchTime(29.7)).toBe('0:29.7')
  })

  it('음수·유한하지 않은 값은 0으로 본다', () => {
    expect(formatMatchTime(-3)).toBe('0:00.0')
    expect(formatMatchTime(Number.NaN)).toBe('0:00.0')
    expect(formatMatchTime(Number.POSITIVE_INFINITY)).toBe('0:00.0')
  })
})

describe('matchRows', () => {
  const score = scoreOf(
    {
      leave: 3,
      park: 5,
      tipsAuto: 1,
      tipsTeleop: 2,
      tipPoints: 40,
      cellCount: 3,
      cellPoints: 9,
      flowersOwned: 2,
      flowerCount: 7,
      flowerPoints: 14,
      bottomNectar: 1,
      bottomNectarPoints: 4,
      gardenCount: 2,
      gardenPoints: 2,
      foulPoints: 20,
      total: 97
    },
    { total: 11 }
  )
  const rows = matchRows(score)
  const row = (key: string): (typeof rows)[number] => rows.find((entry) => entry.key === key)!

  it('행은 표 순서대로 아홉 개이고 얼라이언스마다 칸을 둔다', () => {
    expect(rows.map((entry) => entry.key)).toEqual([...MATCH_ROW_KEYS])
    expect(MATCH_ROW_KEYS).toEqual([
      'leave',
      'park',
      'tip',
      'cell',
      'flower',
      'bottomNectar',
      'garden',
      'foul',
      'total'
    ])
    for (const entry of rows) expect(Object.keys(entry.cells)).toEqual(['red', 'blue'])
  })

  it('LEAVE·PARK·받은 페널티·합계는 점수만, 나머지는 개수도 담는다', () => {
    expect(row('leave').cells.red).toEqual({ points: 3, count: null, owned: null })
    expect(row('park').cells.red).toEqual({ points: 5, count: null, owned: null })
    expect(row('foul').cells.red).toEqual({ points: 20, count: null, owned: null })
    expect(row('total').cells.red).toEqual({ points: 97, count: null, owned: null })
    expect(row('total').cells.blue.points).toBe(11)
  })

  it('HIVE TIP의 개수는 AUTO와 TELEOP의 합이다', () => {
    expect(row('tip').cells.red).toEqual({ points: 40, count: 3, owned: null })
  })

  it('FLOWER는 소유한 FLOWER 수(owned)와 안의 공 수(count)를 따로 둔다', () => {
    expect(row('flower').cells.red).toEqual({ points: 14, count: 7, owned: 2 })
    expect(row('cell').cells.red).toEqual({ points: 9, count: 3, owned: null })
    expect(row('bottomNectar').cells.red).toEqual({ points: 4, count: 1, owned: null })
    expect(row('garden').cells.red).toEqual({ points: 2, count: 2, owned: null })
  })

  it('Autonomous에서 개수만 세는 행은 CELL·FLOWER·Bottom NECTAR·GARDEN이다', () => {
    expect([...TELEOP_ONLY_ROWS]).toEqual(['cell', 'flower', 'bottomNectar', 'garden'])
  })

  it('경기 요소(공)를 끄면 세지 않는 행은 TIP·CELL·FLOWER·Bottom NECTAR·GARDEN이다(LEAVE·PARK는 센다)', () => {
    expect([...BALL_ONLY_ROWS]).toEqual(['tip', 'cell', 'flower', 'bottomNectar', 'garden'])
    for (const key of BALL_ONLY_ROWS) expect(MATCH_ROW_KEYS).toContain(key)
    expect(BALL_ONLY_ROWS).not.toContain('leave')
    expect(BALL_ONLY_ROWS).not.toContain('park')
  })
})

describe('상대에게 준 점수', () => {
  it('내 얼라이언스가 낸 위반은 상대의 받은 페널티로 들어가므로 그 값을 본다', () => {
    const score = scoreOf({ foulPoints: 5, total: 5 }, { foulPoints: 40, total: 40 })
    expect(opponentOf('red')).toBe('blue')
    expect(opponentOf('blue')).toBe('red')
    expect(penaltyGiven(score, 'red')).toBe(40)
    expect(penaltyGiven(score, 'blue')).toBe(5)
  })
})

describe('matchLogLines', () => {
  const context = { alliance: 'red', season: 'biobuzz' } as const
  const events = [
    phaseEvent('teleop', 1),
    tipEvent({ seconds: 61.9, tNanos: 61_900_000_000, points: 15, hive: 'blue' }),
    foulEvent({ seconds: 75.25 }),
    ruleEvent({ seconds: 80, level: 'info' }),
    ruleEvent({ seconds: 81, level: 'warning' }),
    finalEvent()
  ]

  it('단계 알림은 빼고 START 뒤 시간과 글자·종류·수준을 낸다', () => {
    const lines = matchLogLines(events, context, t)
    expect(lines.map((line) => [line.kind, line.level, line.time])).toEqual([
      ['tip', 'info', '1:01.9'],
      ['foul', 'warning', '1:15.2'],
      ['rule', 'info', '1:20.0'],
      ['rule', 'warning', '1:21.0'],
      ['final', 'info', '2:38.0']
    ])
    expect(lines[0].text).toContain('+15점')
    expect(lines[1].text).toContain('G410')
    expect(lines[4].text).toContain('경기 끝')
  })

  it('Console과 같은 글자이고 언어를 바꾸면 다시 번역한다', () => {
    const ko1 = matchLogLines(events, context, t)
    const en1 = matchLogLines(events, context, tEn)
    expect(ko1[0].text).not.toBe(en1[0].text)
    expect(en1[0].text).toContain('+15')
    expect(en1[4].text).toContain('Match over')
    // 같은 사건은 같은 key(목록이 다시 그려져도 줄을 다시 만들지 않는다)
    expect(ko1.map((line) => line.key)).toEqual(en1.map((line) => line.key))
  })

  it('key는 순번과 가상 시각이라 같은 시각의 사건도 겹치지 않는다', () => {
    const lines = matchLogLines([ruleEvent(), ruleEvent()], context, t)
    expect(new Set(lines.map((line) => line.key)).size).toBe(2)
  })

  it('사건이 없으면 빈 목록이다', () => {
    expect(matchLogLines([], context, t)).toEqual([])
    expect(matchLogLines([phaseEvent('auto')], context, t)).toEqual([])
  })
})

describe('matchEmptyReason', () => {
  const request = { alliance: 'red', scoring: true, stopTeleopAtEnd: false } as const
  const init = (patch: Partial<Parameters<typeof initialMatch>[0]>): typeof EMPTY_MATCH =>
    initialMatch({
      runId: 'r1',
      season: 'biobuzz',
      request,
      flavor: 'TeleOp',
      ...patch
    })

  it('실행한 적 없으면 noRun', () => {
    expect(matchEmptyReason(EMPTY_MATCH, false)).toBe('noRun')
  })

  it('요청을 보내지 않은 실행(득점표 없는 시즌·로봇 없음)은 unavailable', () => {
    expect(matchEmptyReason(init({ request: null }), false)).toBe('unavailable')
  })

  it('점수를 끄고 실행했으면 off, 켰으면 첫 값을 기다리는 waiting', () => {
    expect(matchEmptyReason(init({ request: { ...request, scoring: false } }), false)).toBe('off')
    expect(matchEmptyReason(init({}), false)).toBe('waiting')
  })

  it('실행이 끝났는데 시계를 한 번도 받지 못했으면 noData, 시계를 받았거나 요청이 점수를 세지 않으면 아니다', () => {
    expect(matchEmptyReason(init({}), true)).toBe('noData')
    // 요청이 점수를 끈 실행·점수를 세지 않은 실행·실행하지 않은 조각은 끝났다는 정보로 바뀌지 않는다
    expect(matchEmptyReason(init({ request: { ...request, scoring: false } }), true)).toBe('off')
    expect(matchEmptyReason(init({ request: null }), true)).toBe('unavailable')
    expect(matchEmptyReason(EMPTY_MATCH, true)).toBe('noRun')
    // 시계를 한 번이라도 받았으면 noData가 아니다(점수만 못 받은 반쪽 조각은 계속 기다리는 중)
    expect(matchEmptyReason({ ...init({}), clock: clockAt('pre', 0) }, true)).toBe('waiting')
  })

  it('모든 이유에 ko·en 글자가 있다', () => {
    for (const reason of ['noRun', 'unavailable', 'off', 'waiting', 'noData'] as const) {
      expect(t(`match.empty.${reason}`).length).toBeGreaterThan(5)
      expect(tEn(`match.empty.${reason}`).length).toBeGreaterThan(5)
    }
  })
})

describe('clockAt 시험 도구', () => {
  it('pre·ended는 남은 시간이 없다', () => {
    expect(clockAt('pre', 0).periodRemaining).toBeNull()
    expect(clockAt('ended', 150).periodRemaining).toBeNull()
    expect(clockAt('teleop', 5).periodRemaining).not.toBeNull()
  })
})
