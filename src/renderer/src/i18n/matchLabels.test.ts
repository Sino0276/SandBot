import { describe, expect, it } from 'vitest'
import en from './locales/en'
import ko from './locales/ko'

// 경기 관측기(6d-1) 문자열: ko·en의 키가 같고(typecheck도 보지만 일부러 any로 감싼 곳까지 확인), 자리 표시({{name}})도 같고,
// 빈 글자가 없다. 영어가 한글을 그대로 베끼지도 않았다.

type Tree = { [key: string]: string | Tree }

function leaves(tree: Tree, prefix = ''): Map<string, string> {
  const result = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') result.set(path, value)
    else for (const [inner, text] of leaves(value, path)) result.set(inner, text)
  }
  return result
}

const placeholders = (text: string): string[] =>
  [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]).sort()

// 6d-1이 더한 문자열 묶음(경로, ko 쪽, en 쪽)
const PAIRS: [string, Tree, Tree][] = [
  ['match', ko.match as unknown as Tree, en.match as unknown as Tree],
  ['console.match', ko.console.match as unknown as Tree, en.console.match as unknown as Tree],
  [
    'field.inspector.match',
    ko.field.inspector.match as unknown as Tree,
    en.field.inspector.match as unknown as Tree
  ]
]

// 환경 설정 › 시뮬레이션의 경기 칸 키
const PREFERENCE_KEYS = [
  'match',
  'alliance',
  'allianceRed',
  'allianceBlue',
  'allianceHint',
  'matchScore',
  'matchScoreHint',
  'autoStopTeleop',
  'autoStopTeleopHint'
] as const

describe('경기 문자열(ko·en)', () => {
  for (const [name, koTree, enTree] of PAIRS) {
    describe(name, () => {
      const koLeaves = leaves(koTree)
      const enLeaves = leaves(enTree)

      it('같은 키를 가진다', () => {
        expect([...enLeaves.keys()].sort()).toEqual([...koLeaves.keys()].sort())
        expect(koLeaves.size).toBeGreaterThan(0)
      })

      it('빈 글자가 없다', () => {
        for (const [key, text] of koLeaves) expect(text.trim(), `ko ${name}.${key}`).not.toBe('')
        for (const [key, text] of enLeaves) expect(text.trim(), `en ${name}.${key}`).not.toBe('')
      })

      it('자리 표시({{…}})가 같다', () => {
        for (const [key, text] of koLeaves)
          expect(placeholders(enLeaves.get(key)!), `${name}.${key}`).toEqual(placeholders(text))
      })
    })
  }

  it('환경 설정 › 시뮬레이션의 경기 칸 키가 ko·en에 모두 있다', () => {
    for (const key of PREFERENCE_KEYS) {
      expect(ko.preferences.simulation[key].length, `ko ${key}`).toBeGreaterThan(0)
      expect(en.preferences.simulation[key].length, `en ${key}`).toBeGreaterThan(0)
    }
    expect(
      PREFERENCE_KEYS.every(
        (key) =>
          placeholders(ko.preferences.simulation[key]).join() ===
          placeholders(en.preferences.simulation[key]).join()
      )
    ).toBe(true)
  })

  it('아래 패널의 경기 탭 이름이 ko·en에 모두 있다', () => {
    expect(ko.panels.match).toBe('경기')
    expect(en.panels.match).toBe('Match')
    expect(ko.panels.dock.length).toBeGreaterThan(0)
    expect(en.panels.dock.length).toBeGreaterThan(0)
  })

  it('영어 문구는 한글을 그대로 담지 않는다(번역 빠짐 확인)', () => {
    for (const [, , enTree] of PAIRS)
      for (const [key, text] of leaves(enTree)) expect(text, key).not.toMatch(/[가-힣]/)
    for (const key of PREFERENCE_KEYS)
      expect(en.preferences.simulation[key], key).not.toMatch(/[가-힣]/)
  })

  it('경기 단계·페널티·얼라이언스 이름이 모든 값에 있다', () => {
    for (const phase of ['pre', 'auto', 'transition', 'teleop', 'ended'] as const) {
      expect(ko.match.phase[phase].length).toBeGreaterThan(0)
      expect(en.match.phase[phase].length).toBeGreaterThan(0)
    }
    expect(Object.keys(ko.match.penalty).sort()).toEqual(['major', 'minor'])
    expect(Object.keys(ko.match.alliance).sort()).toEqual(['blue', 'red'])
    // 점수 표의 행 이름·도움말은 같은 행 키를 가진다
    expect(Object.keys(ko.match.rowHints).sort()).toEqual(Object.keys(ko.match.rows).sort())
    expect(Object.keys(en.match.rowHints).sort()).toEqual(Object.keys(en.match.rows).sort())
  })
})
