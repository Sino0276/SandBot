import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// 경기 탭 표(6d-1, main.css의 .match-*)의 글자 대비(WCAG 2.x 상대 휘도). 내 로봇 열 강조의 배경이 불투명한 accent-muted(#2d4f8f)일 때
// 작은 보조 글자(개수 2.4:1, 빨강·파랑 머리글 3.6–3.8:1)가 4.5:1에 못 미쳤다. CSS 값을 읽어 계산하므로 색을 바꾸면 이 시험이
// 다시 본다(jsdom은 스타일을 계산하지 않는다). 앱은 어두운 테마뿐이다.
const css = readFileSync(new URL('../assets/main.css', import.meta.url), 'utf8')

type Rgb = [number, number, number]

// 선택자 글자(여러 선택자는 쉼표 뒤 줄바꿈까지 그대로) → 선언 블록
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css)
  expect(match, selector).not.toBeNull()
  return match![1]
}

function declaration(block: string, property: string): string {
  const match = new RegExp(`(?:^|[\\s;])${property}:\\s*([^;]+);`).exec(block)
  expect(match, property).not.toBeNull()
  return match![1].trim()
}

function hex(text: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(text)
  expect(match, text).not.toBeNull()
  const value = parseInt(match![1], 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

function variable(name: string): Rgb {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)
  expect(match, name).not.toBeNull()
  return hex(match![1])
}

// color·background의 값: #rrggbb, var(--색), rgb(r g b / a%)
function paint(value: string): { rgb: Rgb; alpha: number } {
  const named = /^var\((--[\w-]+)\)$/.exec(value)
  if (named) return { rgb: variable(named[1]), alpha: 1 }
  const translucent = /^rgb\((\d+) (\d+) (\d+) \/ (\d+(?:\.\d+)?)%\)$/.exec(value)
  if (translucent)
    return {
      rgb: [Number(translucent[1]), Number(translucent[2]), Number(translucent[3])],
      alpha: Number(translucent[4]) / 100
    }
  return { rgb: hex(value), alpha: 1 }
}

const over = (fg: Rgb, bg: Rgb, alpha: number): Rgb =>
  fg.map((channel, index) => alpha * channel + (1 - alpha) * bg[index]) as Rgb

const linear = (channel: number): number => {
  const c = channel / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const luminance = ([r, g, b]: Rgb): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const MIN = 4.5
const PANEL = variable('--color-panel')
const HEADER = variable('--color-panel-header')
const TEXT = variable('--color-text')
const MUTED = variable('--color-text-muted')

// 내 로봇 열의 배경: 패널 색 위의 반투명 강조(열 머리글 th의 배경도 이것이 대신한다)
const mineBlock = rule('.match-alliance.is-mine,\n.match-cell.is-mine')
const mineBackground = ((): Rgb => {
  const { rgb, alpha } = paint(declaration(mineBlock, 'background'))
  return over(rgb, PANEL, alpha)
})()

// 글자 색 + 투명도(span의 opacity)가 배경 위에서 만드는 색
function textOn(color: string, opacity: string | null, background: Rgb): Rgb {
  const { rgb } = paint(color)
  return opacity === null ? rgb : over(rgb, background, Number(opacity))
}

describe('경기 탭 표 글자 대비(4.5:1 이상)', () => {
  it('내 로봇 열: 점수·합계와 "내 로봇" 글자(본문 색)', () => {
    expect(contrast(TEXT, mineBackground)).toBeGreaterThanOrEqual(MIN)
  })

  it('내 로봇 열: 개수(.match-count)는 muted가 아니라 본문 색에 투명도를 곱한다', () => {
    const block = rule('.match-cell.is-mine .match-count')
    const color = declaration(block, 'color')
    expect(color).toBe('var(--color-text)')
    const effective = textOn(color, declaration(block, 'opacity'), mineBackground)
    expect(contrast(effective, mineBackground)).toBeGreaterThanOrEqual(MIN)
  })

  it('내 로봇 열: Autonomous·공을 끈 실행의 흐린 점수도 본문 색에 투명도를 곱한다', () => {
    const block = rule(
      '.match-table tr.is-teleop-only .match-cell.is-mine .match-points,\n.match-table tr.is-no-balls .match-cell.is-mine .match-points'
    )
    expect(declaration(block, 'color')).toBe('var(--color-text)')
    const effective = textOn(
      declaration(block, 'color'),
      declaration(block, 'opacity'),
      mineBackground
    )
    expect(contrast(effective, mineBackground)).toBeGreaterThanOrEqual(MIN)
  })

  it('내 로봇 열 머리글의 빨강·파랑 글자', () => {
    for (const side of ['red', 'blue']) {
      const color = declaration(rule(`.match-alliance.is-${side}`), 'color')
      expect(contrast(paint(color).rgb, mineBackground), side).toBeGreaterThanOrEqual(MIN)
    }
  })

  it('내 로봇이 아닌 열과 머리글: 개수·흐린 점수(muted)는 패널 색 위에서, 머리글 글자는 머리글 색 위에서', () => {
    expect(contrast(MUTED, PANEL)).toBeGreaterThanOrEqual(MIN)
    const dimmed = rule(
      '.match-table tr.is-teleop-only .match-points,\n.match-table tr.is-no-balls .match-points'
    )
    expect(declaration(dimmed, 'color')).toBe('var(--color-text-muted)')
    expect(declaration(rule('.match-count'), 'color')).toBe('var(--color-text-muted)')
    // 머리글 칸(항목)과 얼라이언스 머리글
    const head = paint(declaration(rule('.match-table thead th'), 'color')).rgb
    expect(contrast(head, HEADER)).toBeGreaterThanOrEqual(MIN)
    for (const side of ['red', 'blue']) {
      const color = declaration(rule(`.match-alliance.is-${side}`), 'color')
      expect(contrast(paint(color).rgb, HEADER), side).toBeGreaterThanOrEqual(MIN)
    }
  })

  it('강조 배경은 불투명한 accent-muted가 아니라 반투명 색이다(작은 글자 대비를 지키는 쪽)', () => {
    expect(declaration(mineBlock, 'background')).toMatch(/^rgb\(\d+ \d+ \d+ \/ \d+%\)$/)
    const opaque = variable('--color-accent-muted')
    expect(contrast(MUTED, opaque)).toBeLessThan(MIN)
  })
})
