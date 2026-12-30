import { describe, expect, it } from 'vitest'
import { humanPlayerZone } from '../elements/spawn'
import {
  checkFieldSpec,
  humanPlayerCount,
  type FieldElementPlacement,
  type FieldHumanPlayer,
  type FieldSpec
} from './fieldSpec'
import { resolveSeason } from './seasons'

// 사람 선수가 든 공의 시즌 데이터(6d-2, spec-6d2 §1): BIOBUZZ 값과 checkFieldSpec이 틀린 데이터를 잡는지

const BIOBUZZ = resolveSeason('biobuzz')
const ELEMENTS = BIOBUZZ.elements!
const [RED, BLUE] = ELEMENTS.humanPlayer!
const errorsOf = (humanPlayer: FieldHumanPlayer[], change: Partial<FieldSpec> = {}): string[] =>
  checkFieldSpec({ ...BIOBUZZ, ...change, elements: { ...ELEMENTS, humanPlayer } })

describe('BIOBUZZ 사람 선수(CM 10.3.1·G426)', () => {
  it('얼라이언스마다 자기 색 NECTAR 다섯이고 데이터 검사를 지난다', () => {
    expect(ELEMENTS.humanPlayer).toEqual([
      { alliance: 'red', kind: 'nectarRed', count: 5 },
      { alliance: 'blue', kind: 'nectarBlue', count: 5 }
    ])
    expect(humanPlayerCount(ELEMENTS)).toBe(10)
    expect(humanPlayerCount({ ...ELEMENTS, humanPlayer: undefined })).toBe(0)
    expect(checkFieldSpec(BIOBUZZ)).toEqual([])
  })

  it('구역마다 다섯 개가 나란히 들어갈 자리가 있고 POLLEN은 사람 선수 구역이 없다', () => {
    for (const h of [RED, BLUE]) {
      const zone = humanPlayerZone(BIOBUZZ, h.kind)!
      expect(zone.alliance).toBe(h.alliance)
      expect(zone.slots.length).toBeGreaterThanOrEqual(h.count)
    }
    expect(humanPlayerZone(BIOBUZZ, 'pollen')).toBeNull()
    expect(humanPlayerZone(resolveSeason('none'), 'nectarRed')).toBeNull()
  })
})

describe('checkFieldSpec: 사람 선수', () => {
  it('짝 없음·겹침·개수·모르는 종류·구역 없음', () => {
    expect(errorsOf([RED])).toEqual(['elements.humanPlayer[0]: no Rz(pi) counterpart'])
    expect(errorsOf([RED, BLUE, RED])).toEqual(['elements.humanPlayer[2]: duplicate'])
    for (const count of [0, -1, 1.5])
      expect(errorsOf([{ ...RED, count }, BLUE])).toContain('elements.humanPlayer[0]: count')
    expect(errorsOf([{ ...RED, count: 4 }, BLUE])).toEqual([
      'elements.humanPlayer[0]: no Rz(pi) counterpart',
      'elements.humanPlayer[1]: no Rz(pi) counterpart'
    ])
    expect(errorsOf([{ ...RED, kind: 'ring' as never }, BLUE])).toContain(
      'elements.humanPlayer[0]: unknown kind ring'
    )
    expect(
      errorsOf([RED, BLUE], { zones: BIOBUZZ.zones.filter((z) => z.key !== 'loadingZone') })
    ).toEqual(
      expect.arrayContaining([
        'elements.humanPlayer[0]: no loading zone',
        'elements.humanPlayer[1]: no loading zone'
      ])
    )
  })

  it('시작 배치에 humanPlayer 묶음을 둘 수 없다(자리가 없는 공이다)', () => {
    const placed = { ...ELEMENTS.layout[0], group: 'humanPlayer' } as FieldElementPlacement
    const errors = checkFieldSpec({
      ...BIOBUZZ,
      elements: { ...ELEMENTS, layout: [placed, ...ELEMENTS.layout.slice(1)] }
    })
    expect(errors).toContain('elements.layout[0]: humanPlayer has no placement')
  })
})
