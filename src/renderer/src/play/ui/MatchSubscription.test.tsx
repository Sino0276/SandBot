import { act, createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import i18n from 'i18next'
import { Profiler, type ReactNode } from 'react'
import { initReactI18next } from 'react-i18next'
import * as THREE from 'three'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import ko from '../../i18n/locales/ko'
import { clockAt, scoreOf } from '../matchTestkit'
import { EMPTY_MATCH, initialMatch, type MatchData } from '../matchState'
import { DEFAULT_PLAY_SETTINGS } from '../playSettings'
import { usePlayStore } from '../playStore'
import MatchBadge from './MatchBadge'
import PlayDock from './PlayDock'

// 경기 시계·점수는 약 10 Hz로 온다(spec-6d1 §6). 툴바 배지는 평평한 문자열 선택자라 같은 단계에서 시간·점수만 바뀌면 다시
// 그리지 않고, 씬 뷰 아래 패널(PlayDock)은 경기 탭이 아닐 때 match 조각을 구독하지 않으므로 다시 그리지 않는다.
// DOM이 없으므로 R3F 루트에 DOM 태그를 빈 객체로 등록해 그린다(editor/scene/seasonSubscription.test.tsx와 같은 방식).
// React Profiler의 onRender가 부분 트리의 커밋 수를 센다(다시 그리지 않으면 호출되지 않는다).

vi.hoisted(() => {
  const storage = { getItem: () => null, setItem: () => {} }
  Object.assign(globalThis, { localStorage: storage })
})

function fakeRenderer(): object {
  return {
    render: () => {},
    setPixelRatio: () => {},
    setSize: () => {},
    getPixelRatio: () => 1,
    dispose: () => {},
    domElement: { style: {} },
    shadowMap: { enabled: false, type: 0 },
    xr: {
      enabled: false,
      isPresenting: false,
      setAnimationLoop: () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    }
  }
}

// aria-*·data-* 속성은 R3F가 "aria"·"data" 객체의 속성 사슬(data-match-view → data.match.view)로 푸는(pierce) 이름이라,
// 어떤 이름을 읽어도 중첩 객체를 주는 틀을 둔다(set·copy는 없다: R3F가 THREE 값처럼 다루지 않고 그냥 대입한다)
function pierceable(): object {
  return new Proxy(
    {},
    {
      get(target, key, receiver) {
        if (key === 'set' || key === 'copy' || typeof key === 'symbol') return undefined
        if (!(key in target)) Reflect.set(target, key, pierceable(), receiver)
        return Reflect.get(target, key, receiver)
      }
    }
  )
}
class DomStub {
  id: unknown
  aria = pierceable()
  data = pierceable()
}
const DOM_TAGS = [
  'button',
  'circle',
  'code',
  'div',
  'h3',
  'header',
  'input',
  'label',
  'li',
  'ol',
  'option',
  'p',
  'path',
  'rect',
  'section',
  'select',
  'span',
  'svg',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr'
]

let root: ReconcilerRoot<HTMLCanvasElement>

beforeAll(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  extend(THREE as never)
  extend(
    Object.fromEntries(
      DOM_TAGS.map((tag) => [tag[0].toUpperCase() + tag.slice(1), DomStub])
    ) as never
  )
  // PlayDock은 스토어가 바뀔 때마다 포커스 복구를 예약한다(DOM이 없으므로 아무것도 하지 않는 자리 표시)
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  const warn = console.warn
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (!String(args[0]).includes('THREE.Clock')) warn(...args)
  })
  await i18n.use(initReactI18next).init({
    resources: { ko: { translation: ko } },
    lng: 'ko',
    initAsync: false,
    interpolation: { escapeValue: false }
  })
})

afterAll(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

beforeEach(async () => {
  usePlayStore.setState({
    run: null,
    entries: [],
    dockTab: 'devices',
    settings: DEFAULT_PLAY_SETTINGS,
    match: EMPTY_MATCH
  })
  const canvas = {
    style: {},
    width: 800,
    height: 600,
    addEventListener: () => {},
    removeEventListener: () => {}
  } as unknown as HTMLCanvasElement
  root = createRoot(canvas)
  await root.configure({
    gl: fakeRenderer() as never,
    frameloop: 'never',
    size: { width: 800, height: 600, top: 0, left: 0 }
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  await new Promise((done) => setTimeout(done, 5))
})

const REQUEST = { alliance: 'red', scoring: true, stopTeleopAtEnd: false } as const

function match(patch: Partial<MatchData>): MatchData {
  return {
    ...initialMatch({ runId: 'r1', season: 'biobuzz', request: REQUEST, flavor: 'TeleOp' }),
    ...patch
  }
}

const setMatch = (patch: Partial<MatchData>): Promise<void> =>
  act(async () => usePlayStore.setState({ match: match(patch) }))

// 부분 트리가 커밋된 횟수를 세는 감싸개
function counted(id: string, counts: Record<string, number>, children: ReactNode): ReactNode {
  return (
    <Profiler
      id={id}
      onRender={() => {
        counts[id] = (counts[id] ?? 0) + 1
      }}
    >
      {children}
    </Profiler>
  )
}

describe('툴바 배지(평평한 선택자)', () => {
  it('같은 단계에서 시간·점수가 바뀌어도 다시 그리지 않고 단계가 바뀔 때만 그린다', async () => {
    const counts: Record<string, number> = {}
    await setMatch({ clock: clockAt('teleop', 1), score: scoreOf() })
    await act(async () => {
      root.render(counted('badge', counts, <MatchBadge />))
    })
    const first = counts.badge
    expect(first).toBeGreaterThan(0)
    // 10 Hz 시계·점수 갱신 열 번(새 clock·score 객체이지만 같은 단계)
    for (let step = 2; step <= 11; step++)
      await setMatch({
        clock: clockAt('teleop', step / 10 + 1),
        score: scoreOf({ total: step })
      })
    expect(counts.badge).toBe(first)
    // 단계가 바뀌면 다시 그린다
    await setMatch({ clock: clockAt('ended', 150), score: scoreOf() })
    expect(counts.badge).toBeGreaterThan(first)
    const afterEnded = counts.badge
    // 판정 중이 시작되면 다시 그리고, 같은 값이 이어지는 동안은 그리지 않는다
    await setMatch({ clock: clockAt('ended', 151), judging: true })
    expect(counts.badge).toBeGreaterThan(afterEnded)
    const judging = counts.badge
    await setMatch({ clock: clockAt('ended', 152), judging: true })
    expect(counts.badge).toBe(judging)
  })

  it('경기 데이터가 없는 동안의 스토어 갱신(Console 항목 등)에도 다시 그리지 않는다', async () => {
    const counts: Record<string, number> = {}
    await act(async () => {
      root.render(counted('badge', counts, <MatchBadge />))
    })
    const first = counts.badge
    await act(async () => usePlayStore.setState({ entries: [] }))
    await act(async () => usePlayStore.setState({ dockTab: 'console' }))
    expect(counts.badge).toBe(first)
  })
})

describe('아래 패널(PlayDock)', () => {
  it('경기 탭이 아니면 경기 시계·점수·사건 갱신에 다시 그리지 않는다', async () => {
    const counts: Record<string, number> = {}
    await act(async () => {
      root.render(counted('dock', counts, <PlayDock />))
    })
    const first = counts.dock
    expect(first).toBeGreaterThan(0)
    for (let step = 1; step <= 10; step++)
      await setMatch({ clock: clockAt('teleop', step / 10), score: scoreOf({ total: step }) })
    await setMatch({ clock: clockAt('ended', 150), judging: true, events: [] })
    expect(counts.dock).toBe(first)
  })

  it('경기 탭이면 그 갱신에 경기 탭이 다시 그린다(시험이 커밋을 볼 수 있다는 확인)', async () => {
    const counts: Record<string, number> = {}
    await act(async () => usePlayStore.setState({ dockTab: 'match' }))
    await act(async () => {
      root.render(counted('dock', counts, <PlayDock />))
    })
    const first = counts.dock
    await setMatch({ clock: clockAt('teleop', 5), score: scoreOf({ total: 9 }) })
    expect(counts.dock).toBeGreaterThan(first)
  })
})
