import i18n, { type TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import en from '../i18n/locales/en'
import ko from '../i18n/locales/ko'
import {
  allianceScoreLine,
  consoleCounts,
  consoleLevel,
  entryDetailLines,
  entryHeadline,
  entrySearchText,
  entrySummary,
  visibleEntries,
  type ConsoleBody,
  type ConsoleEntry
} from './consoleModel'
import { finalEvent, foulEvent, ruleEvent, scoreOf, tipEvent } from './matchTestkit'
import { matchEventBody } from './matchState'
import { consoleEntry } from './playStore'

// 경기 관측기(6d-1)의 사건이 Console에 남는 본문(번역하지 않은 값)과 그릴 때의 ko·en 글자, 수준, 거르기

let t: TFunction
let tEn: TFunction

beforeAll(async () => {
  const korean = i18n.createInstance()
  await korean.init({
    resources: { ko: { translation: ko } },
    lng: 'ko',
    initAsync: false,
    interpolation: { escapeValue: false }
  })
  t = korean.t
  const english = i18n.createInstance()
  await english.init({
    resources: { en: { translation: en } },
    lng: 'en',
    initAsync: false,
    interpolation: { escapeValue: false }
  })
  tEn = english.t
})

const ALL = { info: true, warning: true, error: true }
const context = { alliance: 'red', season: 'biobuzz' } as const

function entryOf(body: ConsoleBody | null, tNanos = 70_000_000_000): ConsoleEntry {
  expect(body).not.toBeNull()
  return consoleEntry(body!, tNanos)
}

const SCORE = scoreOf(
  {
    leave: 3,
    park: 5,
    tipsAuto: 1,
    tipsTeleop: 1,
    tipPoints: 25,
    cellCount: 2,
    cellPoints: 6,
    flowersOwned: 1,
    flowerCount: 4,
    flowerPoints: 8,
    bottomNectar: 1,
    bottomNectarPoints: 4,
    gardenCount: 3,
    gardenPoints: 3,
    foulPoints: 5,
    total: 59
  },
  { foulPoints: 20, total: 31 }
)

describe('HIVE 넘어감(tip)', () => {
  const entry = entryOf(
    matchEventBody(tipEvent({ hive: 'blue', phase: 'auto', points: 10 }), context)
  )

  it('info 수준이고 가상 시간이 붙는다', () => {
    expect(entry.level).toBe('info')
    expect(entry.tNanos).toBe(70_000_000_000)
  })

  it('HIVE 이름·단계·얼라이언스·점수를 ko·en으로 번역한다', () => {
    expect(entryHeadline(entry, t)).toBe(
      `${t('field.hives.hiveBlue')} 넘어감 (AUTO): 파랑 얼라이언스 +10점 (예상)`
    )
    expect(entryHeadline(entry, tEn)).toContain('tipped (AUTO): Blue alliance +10 (estimate)')
    expect(entryHeadline(entry, tEn)).toContain(tEn('field.hives.hiveBlue'))
  })

  it('TELEOP·전환 단계 이름도 따라간다', () => {
    const teleop = entryOf(matchEventBody(tipEvent({ phase: 'teleop', hive: 'red' }), context))
    expect(entryHeadline(teleop, t)).toContain('(TELEOP)')
    const transition = entryOf(matchEventBody(tipEvent({ phase: 'transition' }), context))
    expect(entryHeadline(transition, t)).toContain('(전환)')
    expect(entryHeadline(transition, tEn)).toContain(en.match.phase.transition)
  })
})

describe('점수가 붙는 위반(foul, G410)', () => {
  const entry = entryOf(matchEventBody(foulEvent(), context), 75_250_000_000)

  it('경고 수준이다', () => {
    expect(entry.level).toBe('warning')
    expect(consoleLevel(entry)).toBe('warning')
  })

  it('규칙·NECTAR 색·FLOWER 이름·페널티·받는 얼라이언스·점수를 보인다', () => {
    const korean = entryHeadline(entry, t)
    expect(korean).toContain('G410 (예상)')
    expect(korean).toContain('빨강 NECTAR이(가)')
    // 공 번호는 화면에 없다
    expect(korean).not.toContain('NECTAR 3')
    expect(korean).toContain('FLOWER의 득점 부피')
    expect(korean).toContain('MAJOR FOUL')
    expect(korean).toContain('파랑 얼라이언스에 +20점')
    const english = entryHeadline(entry, tEn)
    expect(english).toContain('G410 (estimate)')
    expect(english).toContain('Red NECTAR entered')
    expect(english).not.toContain('NECTAR 3')
    expect(english).toContain('scoring volume of')
    expect(english).toContain('MAJOR FOUL')
    expect(english).toContain('Blue alliance +20')
  })

  it('MINOR 페널티와 파랑 위반(빨강이 받음)도 번역한다', () => {
    const minor = entryOf(
      matchEventBody(
        foulEvent({ penalty: 'minor', points: 5, offender: 'blue', credit: 'red' }),
        context
      )
    )
    expect(entryHeadline(minor, t)).toContain('MINOR FOUL')
    expect(entryHeadline(minor, t)).toContain('빨강 얼라이언스에 +5점')
    expect(entryHeadline(minor, tEn)).toContain('Red alliance +5')
  })

  it('시즌이 모르는 구조물 번호·글자는 원래 글자를 보인다(이름을 찾다 멈추지 않는다)', () => {
    const raw = entryOf(
      matchEventBody(
        foulEvent({ params: { structure: 'zone-7', nectar: '9', color: 'blue' } }),
        context
      )
    )
    expect(entryHeadline(raw, t)).toContain('zone-7의 득점 부피')
    const missing = entryOf(matchEventBody(foulEvent({ params: {} }), context))
    expect(entryHeadline(missing, t)).toContain('NECTAR이(가)')
  })

  it('NECTAR 색(params.color)에 따라 "빨강 NECTAR"·"파랑 NECTAR"로 어느 NECTAR인지 말한다', () => {
    const blue = entryOf(
      matchEventBody(
        foulEvent({ params: { structure: '11', nectar: '3', color: 'blue' } }),
        context
      )
    )
    expect(entryHeadline(blue, t)).toContain('파랑 NECTAR이(가)')
    expect(entryHeadline(blue, tEn)).toContain('Blue NECTAR entered')
    expect(entryHeadline(blue, t)).not.toContain('빨강 NECTAR')
  })

  it('색이 빠졌거나 모르는 값이면 색 없이 "NECTAR"로 쓴다(공 번호는 쓰지 않는다)', () => {
    const variants: Record<string, string>[] = [
      { structure: '11', nectar: '3' },
      { structure: '11', nectar: '3', color: 'green' },
      { structure: '11', nectar: '3', color: '' }
    ]
    for (const params of variants) {
      const entry = entryOf(matchEventBody(foulEvent({ params }), context))
      const korean = entryHeadline(entry, t)
      expect(korean).toContain('G410 (예상): NECTAR이(가) 경기')
      expect(korean).not.toContain('빨강 NECTAR')
      expect(korean).not.toContain('파랑 NECTAR')
      expect(korean).not.toContain('NECTAR 3')
      expect(entryHeadline(entry, tEn)).toContain('G410 (estimate): NECTAR entered')
    }
  })

  it('G410이 아닌 규칙은 일반 문구를 쓴다', () => {
    const other = entryOf({
      type: 'matchFoul',
      rule: 'G407',
      penalty: 'minor',
      credit: 'blue',
      points: 5,
      structure: { kind: 'raw', text: '' },
      nectarColor: null,
      season: 'biobuzz'
    })
    expect(entryHeadline(other, t)).toBe('G407 (예상): MINOR FOUL, 파랑 얼라이언스에 +5점')
    expect(entryHeadline(other, tEn)).toBe('G407 (estimate): MINOR FOUL, Blue alliance +5')
  })
})

describe('점수 없는 규칙 알림(rule)', () => {
  it('G407 CONTROL은 공 수와 "점수는 없고 심판이 판정한다"를 말한다', () => {
    const entry = entryOf(matchEventBody(ruleEvent({ params: { count: '3' } }), context))
    expect(entryHeadline(entry, t)).toContain('G407 CONTROL (추정)')
    expect(entryHeadline(entry, t)).toContain('공 3개')
    expect(entryHeadline(entry, t)).toContain('심판')
    expect(entryHeadline(entry, tEn)).toContain('3 balls')
    expect(entryHeadline(entry, tEn)).toContain('referee')
  })

  it('수준은 사건이 정한 info·warning을 그대로 따른다', () => {
    expect(entryOf(matchEventBody(ruleEvent({ level: 'warning' }), context)).level).toBe('warning')
    expect(entryOf(matchEventBody(ruleEvent({ level: 'info' }), context)).level).toBe('info')
  })

  it('G407이 아닌 규칙은 규칙 번호와 추정이라는 말만 쓴다', () => {
    const entry = entryOf({ type: 'matchRule', rule: 'G410', level: 'info', count: '' })
    expect(entryHeadline(entry, t)).toBe('G410 (추정)')
    expect(entryHeadline(entry, tEn)).toBe('G410 (estimate)')
  })
})

describe('경기 끝(final)', () => {
  const entry = entryOf(matchEventBody(finalEvent(SCORE), context), 158_000_000_000)

  it('info 요약이고 두 얼라이언스의 예상 점수와 내 로봇의 얼라이언스를 보인다', () => {
    expect(entry.level).toBe('info')
    expect(entryHeadline(entry, t)).toBe('경기 끝 — 예상 점수: 빨강 59 · 파랑 31 (내 로봇: 빨강)')
    expect(entryHeadline(entry, tEn)).toBe(
      'Match over — estimated score: Red 59 · Blue 31 (my robot: Red)'
    )
  })

  it('로봇의 얼라이언스를 모르면 "내 로봇" 없이 보인다', () => {
    const plain = entryOf(matchEventBody(finalEvent(SCORE), { alliance: null, season: 'none' }))
    expect(entryHeadline(plain, t)).toBe('경기 끝 — 예상 점수: 빨강 59 · 파랑 31')
    expect(entryHeadline(plain, tEn)).not.toContain('my robot')
  })

  it('고른 항목 아래에 얼라이언스별 득점 내역 두 줄과 예상 안내가 있다', () => {
    const lines = entryDetailLines(entry, t)
    expect(lines).toHaveLength(4)
    expect(lines[1]).toBe(allianceScoreLine('red', SCORE, t))
    expect(lines[1]).toContain('빨강 59점')
    expect(lines[1]).toContain('LEAVE 3점')
    expect(lines[1]).toContain('PARK 5점')
    expect(lines[1]).toContain('HIVE TIP 2회 25점')
    expect(lines[1]).toContain('FLOWER 소유 1·공 4 8점')
    expect(lines[1]).toContain('받은 페널티 5점')
    expect(lines[2]).toContain('파랑 31점')
    expect(lines[3]).toBe(ko.console.match.estimateHint)
    expect(entryDetailLines(entry, tEn)[3]).toBe(en.console.match.estimateHint)
  })

  it('영어 득점 내역도 점수마다 "pts"를 붙이고(합계 포함) 개수와 구별된다', () => {
    const red = allianceScoreLine('red', SCORE, tEn)
    expect(red).toContain('Red 59 pts:')
    expect(red).toContain('LEAVE 3 pts')
    expect(red).toContain('PARK 5 pts')
    expect(red).toContain('HIVE TIP 2× 25 pts')
    expect(red).toContain('CELL 2 balls 6 pts')
    expect(red).toContain('FLOWER owned 1, balls 4, 8 pts')
    expect(red).toContain('Bottom NECTAR 1 balls 4 pts')
    expect(red).toContain('GARDEN 3 balls 3 pts')
    expect(red).toContain('penalties received 5 pts')
    // 점수 아홉 칸(합계·LEAVE·PARK·TIP·CELL·FLOWER·Bottom NECTAR·GARDEN·받은 페널티) 모두 단위가 붙는다
    expect(red.match(/ pts/g)).toHaveLength(9)
    // 한국어도 같은 아홉 칸에 '점'이 붙는다
    expect(allianceScoreLine('red', SCORE, t).match(/점/g)).toHaveLength(9)
    expect(allianceScoreLine('blue', SCORE, tEn)).toContain('Blue 31 pts:')
  })

  it('검색 글자에 득점 내역이 든다', () => {
    expect(entrySearchText(entry, t)).toContain('bottom nectar 1개 4점')
  })

  it('한 줄 요약은 머리줄이다', () => {
    expect(entrySummary(entry, t)).toBe(entryHeadline(entry, t))
  })
})

describe('Console 거르기·개수·언어 전환', () => {
  const entries = [
    entryOf(matchEventBody(tipEvent(), context), 1),
    entryOf(matchEventBody(foulEvent(), context), 2),
    entryOf(matchEventBody(ruleEvent({ level: 'info' }), context), 3),
    entryOf(matchEventBody(finalEvent(SCORE), context), 4)
  ]

  it('정보 셋(tip·info rule·final)과 경고 하나(foul)로 센다', () => {
    expect(consoleCounts(entries)).toEqual({ info: 3, warning: 1, error: 0 })
  })

  it('수준 토글을 따른다', () => {
    expect(visibleEntries(entries, { ...ALL, info: false }, '', t)).toHaveLength(1)
    expect(visibleEntries(entries, { ...ALL, warning: false }, '', t)).toHaveLength(3)
    expect(visibleEntries(entries, ALL, 'G410', t)).toHaveLength(1)
    expect(visibleEntries(entries, ALL, 'g410', tEn)).toHaveLength(1)
  })

  it('항목에는 번역한 글자가 없고 언어를 바꾸면 같은 항목이 다시 번역된다', () => {
    for (const entry of entries) {
      const json = JSON.stringify(entry)
      expect(json).not.toMatch(/[가-힣]/)
      expect(entryHeadline(entry, t)).not.toBe(entryHeadline(entry, tEn))
    }
  })

  it('단계 알림은 Console 본문이 되지 않는다', () => {
    expect(matchEventBody({ kind: 'phase', tNanos: 0, phase: 'auto' }, context)).toBeNull()
  })
})
