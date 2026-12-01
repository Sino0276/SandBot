import { act, createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import { StrictMode } from 'react'
import * as THREE from 'three'
import { LineBasicMaterial, LineSegments, Mesh, type Object3D } from 'three'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { withBalls } from '../../../../shared/sim/ballRays'
import type { RayCaster } from '../../../../shared/sim/fieldRaycast'
import { resolveSeason } from '../../../../shared/sim/seasons/seasons'
import { newRun, usePlayStore } from '../../play/playStore'
import { ballLayerFor } from '../../play/worldElements'
import type { SceneObjects } from '../../scene/model'
import { useSceneStore } from '../../scene/sceneStore'
import { useEditorStore } from '../editorStore'
import { useSceneVisibilityStore } from '../sceneVisibility'
import SensorGizmos from './SensorGizmos'

// 공 층(6c) 연결 시험은 withBalls를 가로챈다: 공의 기하는 shared 쪽 시험이 맡고, 여기서는 기즈모가 시작 배치·프리로드 층을 넘기는지
// (설정·HIVE 시작 상태·실행 잠금에 따라)와 그 층으로 읽은 광선·값을 그리는지만 본다. 가로채지 않을 때는 실제 함수 그대로다.
vi.mock('../../../../shared/sim/ballRays', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../shared/sim/ballRays')>()
  return { ...actual, withBalls: vi.fn(actual.withBalls) }
})

// 씬 뷰 센서 기즈모의 그리기(C11): 고른 로봇의 센서를 그리고 클릭되지 않으며, StrictMode의 정리 → 재실행 뒤에도 재질이
// 해제되지 않는다(R3F를 WebGL 없이 그린다, JointGizmo.test.tsx와 같은 가짜 렌더러)

const SCENE: SceneObjects = {
  bot: {
    id: 'bot',
    name: 'Bot',
    kind: 'robot',
    parentId: null,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0] }
  },
  front: {
    id: 'front',
    name: 'Front',
    kind: 'part',
    parentId: 'bot',
    transform: { position: [0.2, 0, 0.1], rotation: [0, 0, 0] },
    components: [
      {
        id: 'dist',
        type: 'distanceSensor',
        name: 'front',
        hub: 'controlHub',
        port: 1,
        props: { aimYaw: 0, aimPitch: 0 }
      },
      {
        id: 'col',
        type: 'colorSensor',
        name: 'floor',
        hub: 'controlHub',
        port: 2,
        props: { gain: 2, aimYaw: 0, aimPitch: -Math.PI / 2 }
      }
    ]
  }
}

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

let root: ReconcilerRoot<HTMLCanvasElement>
let store: RootStore

const drawn = (): Object3D[] => {
  const found: Object3D[] = []
  ;(store.getState().scene as Object3D).traverse((object) => {
    if (object instanceof Mesh || object instanceof LineSegments) found.push(object)
  })
  return found
}

const flush = (): Promise<void> => new Promise((done) => setTimeout(done, 5))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  extend(THREE as never)
  const warn = console.warn
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (!String(args[0]).includes('THREE.Clock')) warn(...args)
  })
})

afterAll(() => {
  vi.restoreAllMocks()
})

beforeEach(async () => {
  useSceneStore.setState({ objects: SCENE })
  useEditorStore.setState({ selectedId: null, selectedIds: [] })
  usePlayStore.setState({ run: null, simPose: null, ghostPose: null })
  usePlayStore.setState((state) => ({
    settings: {
      ...state.settings,
      gameElements: true,
      hiveState: { red: 'start', blue: 'start' }
    }
  }))
  vi.mocked(withBalls).mockClear()
  useSceneVisibilityStore.setState({ hidden: new Set(), isolated: null, fieldHidden: false })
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
  // 내린 기즈모의 미룬 해제(setTimeout 0)를 이 시험 안에서 끝낸다(다음 시험의 dispose 감시에 섞이지 않게)
  await flush()
})

const select = async (id: string | null): Promise<void> => {
  await act(async () => {
    useEditorStore.setState({ selectedId: id, selectedIds: id ? [id] : [] })
  })
}

describe('씬 뷰 센서 기즈모', () => {
  it('고른 로봇의 센서를 그리고 클릭되지 않으며, 센서 오브젝트를 숨기면 사라진다', async () => {
    await act(async () => {
      store = root.render(<SensorGizmos />)
    })
    expect(drawn()).toHaveLength(0)
    await select('bot')
    const objects = drawn()
    expect(objects.length).toBeGreaterThan(0)
    for (const object of objects) {
      const hits: unknown[] = []
      object.raycast({} as never, hits as never)
      expect(hits).toEqual([])
      // 깊이 검사를 끈다(CAD 안에서도 보이게)
      const material = (object as Mesh).material as THREE.Material
      expect(material.depthTest).toBe(false)
    }
    await act(async () => {
      useSceneVisibilityStore.setState({ hidden: new Set(['front']) })
    })
    expect(drawn()).toHaveLength(0)
  })

  it('StrictMode의 정리 → 재실행 뒤에도 재질을 해제하지 않고, 내려가면 해제한다', async () => {
    const dispose = vi.spyOn(LineBasicMaterial.prototype, 'dispose')
    try {
      await act(async () => {
        store = root.render(
          <StrictMode>
            <SensorGizmos />
          </StrictMode>
        )
      })
      await select('bot')
      await flush()
      expect(dispose).not.toHaveBeenCalled()
      const lines = drawn().filter((object) => object instanceof LineSegments)
      expect(lines.length).toBeGreaterThan(0)
      await act(async () => root.unmount())
      await flush()
      expect(dispose).toHaveBeenCalled()
      // afterEach가 다시 내리지 않게 새 뿌리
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
    } finally {
      dispose.mockRestore()
    }
  })
})

// ---- 공 층(6c) ----

// 모든 광선이 센서 앞 5 cm에서 POLLEN 공에 맞는 가짜 캐스터
const NEAR_BALL = 0.05
const ballCaster: RayCaster = {
  cast: () => ({
    t: NEAR_BALL,
    cosIncidence: 1,
    rgb: [0.65, 0.55, 0.08],
    nir: 0.7,
    surface: { kind: 'ball', index: 0, element: 'pollen' }
  }),
  blocked: () => false,
  panelMirrors: () => []
}

const BIOBUZZ = resolveSeason('biobuzz')
const layerOptions = { season: 'biobuzz', hiveTipped: [false, false] as const, gameElements: true }

// withBalls가 받은 공 층(null·undefined는 null로)
const layersPassed = (): (ReturnType<typeof ballLayerFor> | null)[] =>
  vi.mocked(withBalls).mock.calls.map((call) => call[2] ?? null)

function vertices(): [number, number, number][] {
  const out: [number, number, number][] = []
  for (const object of drawn()) {
    if (!(object instanceof LineSegments)) continue
    const position = object.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++)
      out.push([position.getX(i), position.getY(i), position.getZ(i)])
  }
  return out
}

describe('씬 뷰 센서 기즈모의 공 층(6c)', () => {
  it('센서가 속한 로봇의 시작 배치·프리로드 층을 withBalls에 넘긴다(인스펙터 줄과 같은 층)', async () => {
    await act(async () => {
      store = root.render(<SensorGizmos />)
    })
    await select('bot')
    const expected = ballLayerFor(SCENE, 'bot', layerOptions)!
    expect(expected.count).toBeGreaterThan(0)
    const passed = layersPassed().filter((layer) => layer !== null)
    expect(passed.length).toBeGreaterThan(0)
    for (const layer of passed) {
      expect(layer!.count).toBe(expected.count)
      expect([...layer!.centers]).toEqual([...expected.centers])
      expect(layer!.kinds).toEqual(expected.kinds)
    }
    for (const call of vi.mocked(withBalls).mock.calls) expect(call[1]).toBe(BIOBUZZ)
  })

  it('광선과 값이 그 층으로 읽은 공에서 끝난다(공 앞 5 cm: 축 선분 끝과 값 구)', async () => {
    vi.mocked(withBalls).mockImplementation((caster, _field, balls) =>
      balls ? ballCaster : caster
    )
    try {
      await act(async () => {
        store = root.render(<SensorGizmos />)
      })
      await select('bot')
      // 거리 센서 front(0.2, 0, 0.1)가 +X를 본다: 축 선분이 공(x = 0.25)에서 끝나고 값 구가 그 근처에 있다
      expect(
        vertices().some(
          ([x, y, z]) => Math.abs(x - 0.25) < 1e-5 && Math.abs(y) < 1e-5 && Math.abs(z - 0.1) < 1e-5
        )
      ).toBe(true)
      const spheres = drawn().filter(
        (object): object is Mesh =>
          object instanceof Mesh &&
          Math.abs(object.position.x - 0.25) < 0.01 &&
          Math.abs(object.position.z - 0.1) < 0.01
      )
      expect(spheres.length).toBeGreaterThan(0)
      // 컬러 센서 floor(아래를 봄)의 발자국 원도 공 거리 5 cm 아래에 있다(반경 0.6·d = 3 cm)
      expect(vertices().some(([, , z]) => Math.abs(z - (0.1 - NEAR_BALL)) < 1e-5)).toBe(true)
    } finally {
      vi.mocked(withBalls).mockReset()
    }
  })

  it('개인 설정에서 경기 요소를 끄면 층이 없다(공 없는 필드)', async () => {
    usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: false } }))
    await act(async () => {
      store = root.render(<SensorGizmos />)
    })
    await select('bot')
    expect(vi.mocked(withBalls).mock.calls.length).toBeGreaterThan(0)
    expect(layersPassed().every((layer) => layer === null)).toBe(true)
    // 켜면 다시 그린다
    vi.mocked(withBalls).mockClear()
    await act(async () => {
      usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: true } }))
    })
    expect(layersPassed().some((layer) => layer !== null)).toBe(true)
  })

  it('HIVE 시작 상태를 바꾸면 위로 향한 CELL의 NECTAR가 바뀐 층으로 다시 읽는다', async () => {
    await act(async () => {
      store = root.render(<SensorGizmos />)
    })
    await select('bot')
    vi.mocked(withBalls).mockClear()
    await act(async () => {
      usePlayStore.setState((state) => ({
        settings: { ...state.settings, hiveState: { red: 'tipped', blue: 'start' } }
      }))
    })
    const expected = ballLayerFor(SCENE, 'bot', { ...layerOptions, hiveTipped: [true, false] })!
    const passed = layersPassed().filter((layer) => layer !== null)
    expect(passed.length).toBeGreaterThan(0)
    for (const layer of passed) expect([...layer!.centers]).toEqual([...expected.centers])
    expect([...expected.centers]).not.toEqual([
      ...ballLayerFor(SCENE, 'bot', layerOptions)!.centers
    ])
  })

  it('실행이 필드를 잠그면 정적 필드만 본다(실시간 값은 장치 탭)', async () => {
    usePlayStore.setState({
      run: newRun({
        runId: 'run-1',
        root: '/p',
        opMode: {
          className: 'Auto',
          name: 'Auto',
          group: '',
          flavor: 'AUTONOMOUS',
          path: 'Auto.java',
          disabled: false
        } as never,
        robotId: 'bot',
        configPath: null,
        speed: 1,
        paused: false,
        field: { season: 'biobuzz', hiveTipped: [false, false], gameElements: true }
      })
    })
    await act(async () => {
      store = root.render(<SensorGizmos />)
    })
    await select('bot')
    expect(vi.mocked(withBalls).mock.calls.length).toBeGreaterThan(0)
    expect(layersPassed().every((layer) => layer === null)).toBe(true)
  })
})
