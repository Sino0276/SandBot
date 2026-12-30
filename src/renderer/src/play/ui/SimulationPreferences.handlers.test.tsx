import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PLAY_SETTINGS, type RendererPlaySettings } from '../playSettings'

// 환경 설정 › 시뮬레이션의 처리기(B8, spec-4c §1.6). DOM이 없으므로 훅을 가짜로 바꾸고 컴포넌트를 함수로 불러 나온 요소
// 나무에서 센서 잡음 체크 칸을 찾아 onChange를 부른다(NumberField 같은 자식 컴포넌트는 부르지 않는다).

const state = vi.hoisted(() => ({
  settings: null as RendererPlaySettings | null,
  updateSettings: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key })
}))
vi.mock('../playStore', () => ({
  usePlayStore: <T,>(selector: (s: typeof state) => T): T => selector(state)
}))

const { default: SimulationPreferences } = await import('./SimulationPreferences')

type Element = ReactElement<Record<string, unknown>>

// 요소 나무를 깊이 우선으로 훑는다(함수 컴포넌트는 펼치지 않는다)
function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}

// 자식 글자에 text가 바로 있는 label
const labelWith = (tree: ReactNode, text: string): Element | undefined =>
  elements(tree).find((element) => {
    const children = element.props.children
    return element.type === 'label' && Array.isArray(children) && children.includes(text)
  })

describe('SimulationPreferences 처리기', () => {
  it('B8: 센서 잡음 체크가 updateSettings({ sensorNoise })를 부르고 도움말이 있다', () => {
    for (const checked of [true, false]) {
      state.settings = { ...DEFAULT_PLAY_SETTINGS, sensorNoise: !checked }
      state.updateSettings.mockClear()
      const label = labelWith(SimulationPreferences(), 'preferences.simulation.sensorNoise')
      expect(label).toBeDefined()
      expect(label!.props.title).toBe('preferences.simulation.sensorNoiseHint')
      const input = elements(label!.props.children as ReactNode).find((e) => e.type === 'input')!
      expect(input.props.checked).toBe(!checked)
      ;(input.props.onChange as (event: unknown) => void)({ target: { checked } })
      expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ sensorNoise: checked })
    }
    // 도움말 줄 하나
    const notes = elements(SimulationPreferences()).filter(
      (element) => element.props.children === 'preferences.simulation.sensorNoiseHint'
    )
    expect(notes).toHaveLength(1)
  })

  it('6a: 경기 요소 체크가 updateSettings({ gameElements })를 부르고 도움말이 있다', () => {
    for (const checked of [true, false]) {
      state.settings = { ...DEFAULT_PLAY_SETTINGS, gameElements: !checked }
      state.updateSettings.mockClear()
      const label = labelWith(SimulationPreferences(), 'preferences.simulation.gameElements')
      expect(label).toBeDefined()
      expect(label!.props.title).toBe('preferences.simulation.gameElementsHint')
      const input = elements(label!.props.children as ReactNode).find((e) => e.type === 'input')!
      expect(input.props.checked).toBe(!checked)
      ;(input.props.onChange as (event: unknown) => void)({ target: { checked } })
      expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ gameElements: checked })
    }
  })

  it('6d-2: 사람 선수 확인란과 지연 칸: 지연은 0–30초로 자르고, 공을 끄거나 투입을 끄면 지연 칸이 막힌다', () => {
    const delayField = (): Element =>
      elements(SimulationPreferences()).find(
        (e) => e.props.ariaLabel === 'preferences.simulation.humanPlayerDelay'
      )!
    state.settings = { ...DEFAULT_PLAY_SETTINGS }
    state.updateSettings.mockClear()
    const label = labelWith(SimulationPreferences(), 'preferences.simulation.humanPlayer')!
    expect(label.props.title).toBe('preferences.simulation.humanPlayerHint')
    expect(label.props.className).toBe('preferences-check')
    const input = elements(label.props.children as ReactNode).find((e) => e.type === 'input')!
    expect(input.props.checked).toBe(true)
    ;(input.props.onChange as (event: unknown) => void)({ target: { checked: false } })
    expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ humanPlayer: false })
    expect(delayField().props).toMatchObject({ value: 3, disabled: false })
    for (const [typed, saved] of [
      [5, 5],
      [-1, 0],
      [99, 30]
    ]) {
      state.updateSettings.mockClear()
      ;(delayField().props.onCommit as (seconds: number) => void)(typed)
      expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ humanPlayerDelay: saved })
    }
    state.settings = { ...DEFAULT_PLAY_SETTINGS, humanPlayer: false }
    expect(delayField().props.disabled).toBe(true)
    state.settings = { ...DEFAULT_PLAY_SETTINGS, gameElements: false }
    expect(delayField().props.disabled).toBe(true)
    expect(
      labelWith(SimulationPreferences(), 'preferences.simulation.humanPlayer')!.props.className
    ).toBe('preferences-check is-inactive')
  })

  it('6d-1: 점수·경기 시계와 TeleOp 자동 정지 체크가 각자의 설정 키만 바꾸고 도움말이 있다', () => {
    for (const [key, text] of [
      ['matchScore', 'preferences.simulation.matchScore'],
      ['autoStopTeleop', 'preferences.simulation.autoStopTeleop']
    ] as const) {
      for (const checked of [true, false]) {
        state.settings = { ...DEFAULT_PLAY_SETTINGS, [key]: !checked }
        state.updateSettings.mockClear()
        const label = labelWith(SimulationPreferences(), text)
        expect(label, key).toBeDefined()
        expect(label!.props.title).toBe(`${text}Hint`)
        const input = elements(label!.props.children as ReactNode).find((e) => e.type === 'input')!
        expect(input.props.checked).toBe(!checked)
        ;(input.props.onChange as (event: unknown) => void)({ target: { checked } })
        expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ [key]: checked })
      }
      const notes = elements(SimulationPreferences()).filter(
        (element) => element.props.children === `${text}Hint`
      )
      expect(notes, key).toHaveLength(1)
    }
  })

  it('6d-1 리뷰: 점수·경기 시계가 꺼져 흐려 보여도 자동 정지 체크는 그대로 눌러지고 값을 보낸다', () => {
    state.settings = { ...DEFAULT_PLAY_SETTINGS, matchScore: false, autoStopTeleop: false }
    state.updateSettings.mockClear()
    const label = labelWith(SimulationPreferences(), 'preferences.simulation.autoStopTeleop')!
    expect(label.props.className).toBe('preferences-check is-inactive')
    const input = elements(label.props.children as ReactNode).find((e) => e.type === 'input')!
    expect(input.props.disabled).toBeUndefined()
    expect(input.props.checked).toBe(false)
    ;(input.props.onChange as (event: unknown) => void)({ target: { checked: true } })
    expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ autoStopTeleop: true })
    // 점수·경기 시계를 켜면 흐리지 않다
    state.settings = { ...DEFAULT_PLAY_SETTINGS, matchScore: true }
    const active = labelWith(SimulationPreferences(), 'preferences.simulation.autoStopTeleop')!
    expect(active.props.className).toBe('preferences-check')
  })

  it('6d-1: 얼라이언스 선택칸이 updateSettings({ alliance })를 부르고 모르는 값은 빨강으로 본다', () => {
    state.settings = { ...DEFAULT_PLAY_SETTINGS, alliance: 'red' }
    const select = elements(SimulationPreferences()).find(
      (element) => element.type === 'select' && element.props['data-match-setting'] === 'alliance'
    )!
    expect(select.props.value).toBe('red')
    const change = select.props.onChange as (event: unknown) => void
    state.updateSettings.mockClear()
    change({ target: { value: 'blue' } })
    expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ alliance: 'blue' })
    state.updateSettings.mockClear()
    change({ target: { value: 'green' } })
    expect(state.updateSettings).toHaveBeenCalledExactlyOnceWith({ alliance: 'red' })
    // 파랑 설정이면 파랑이 골라진다
    state.settings = { ...DEFAULT_PLAY_SETTINGS, alliance: 'blue' }
    const blue = elements(SimulationPreferences()).find(
      (element) => element.type === 'select' && element.props['data-match-setting'] === 'alliance'
    )!
    expect(blue.props.value).toBe('blue')
  })
})
