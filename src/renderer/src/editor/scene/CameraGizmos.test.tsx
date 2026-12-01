import { act, createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import { StrictMode } from 'react'
import * as THREE from 'three'
import { LineBasicMaterial, LineDashedMaterial, LineSegments, Mesh, type Object3D } from 'three'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FieldVision, type TagObservation } from '../../../../shared/sim/vision'
import { newRun, usePlayStore } from '../../play/playStore'
import { ballLayerFor } from '../../play/worldElements'
import type { SceneObjects } from '../../scene/model'
import { useSceneStore } from '../../scene/sceneStore'
import { useEditorStore } from '../editorStore'
import { useSceneVisibilityStore } from '../sceneVisibility'
import CameraGizmos from './CameraGizmos'
import { SENSOR_WARNING_COLOR } from './sensorGizmoModel'

// 씬 뷰 웹캠 기즈모의 그리기(4d C5): 고른 로봇의 웹캠 절두체를 그리고 클릭되지 않으며, StrictMode의 정리 → 재실행 뒤에도
// 재질이 해제되지 않는다(R3F를 WebGL 없이 그린다, SensorGizmos.test.tsx와 같은 가짜 렌더러)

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
        id: 'cam',
        type: 'webcam',
        name: 'Webcam 1',
        hub: 'controlHub',
        port: 0,
        props: { serialNumber: 'SN1', aimYaw: 0, aimPitch: Math.PI / 6, aimRoll: 0 }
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

describe('씬 뷰 웹캠 기즈모', () => {
  it('고른 로봇의 웹캠을 그리고 클릭되지 않으며, 웹캠 오브젝트를 숨기면 사라진다', async () => {
    await act(async () => {
      store = root.render(<CameraGizmos />)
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
            <CameraGizmos />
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
// 공 가림의 기하는 shared 쪽 시험이 맡는다. 여기서는 기즈모가 observe에 시작 배치·프리로드 층을 넘기는지(설정·HIVE 시작 상태·실행
// 잠금에 따라)와, 공 때문에 가려진 태그가 다른 가려진 태그처럼(주황 점선) 그려지는지만 본다.

const layerOptions = { season: 'biobuzz', hiveTipped: [false, false] as const, gameElements: true }

const observation = (
  id: number,
  visible: boolean,
  rejection: TagObservation['rejection'] = null
): TagObservation => ({
  id,
  corners: [0, 0, 0, 0, 0, 0, 0, 0],
  shortSide: visible ? 20 : 0,
  visible,
  rejection
})

// 주황 점선(가려진 태그·자기 가림 경고)으로 그려진 선 개수
const warningLines = (): number =>
  drawn().filter(
    (object) =>
      object instanceof LineSegments &&
      object.material instanceof LineDashedMaterial &&
      object.material.color.getHexString() === SENSOR_WARNING_COLOR.slice(1)
  ).length

describe('씬 뷰 웹캠 기즈모의 공 층(6c)', () => {
  const ballsOf = (observe: ReturnType<typeof vi.spyOn>): unknown[] =>
    observe.mock.calls.map((call) => call[6] ?? null)

  it('고른 로봇의 시작 배치·프리로드 층을 observe에 넘긴다(인스펙터 줄과 같은 층)', async () => {
    const observe = vi.spyOn(FieldVision.prototype, 'observe')
    try {
      await act(async () => {
        store = root.render(<CameraGizmos />)
      })
      await select('bot')
      const expected = ballLayerFor(SCENE, 'bot', layerOptions)!
      const passed = ballsOf(observe).filter((layer) => layer !== null) as NonNullable<
        ReturnType<typeof ballLayerFor>
      >[]
      expect(passed.length).toBeGreaterThan(0)
      for (const layer of passed) {
        expect(layer.count).toBe(expected.count)
        expect([...layer.centers]).toEqual([...expected.centers])
        expect(layer.kinds).toEqual(expected.kinds)
      }
      // HIVE 시작 상태를 바꾸면 바뀐 층으로 다시 판정한다
      observe.mockClear()
      await act(async () => {
        usePlayStore.setState((state) => ({
          settings: { ...state.settings, hiveState: { red: 'tipped', blue: 'start' } }
        }))
      })
      const tipped = ballLayerFor(SCENE, 'bot', { ...layerOptions, hiveTipped: [true, false] })!
      const again = ballsOf(observe).filter((layer) => layer !== null) as typeof passed
      expect(again.length).toBeGreaterThan(0)
      for (const layer of again) expect([...layer.centers]).toEqual([...tipped.centers])
    } finally {
      observe.mockRestore()
    }
  })

  it('경기 요소를 끄면 층이 없고, 켜면 다시 그린다', async () => {
    const observe = vi.spyOn(FieldVision.prototype, 'observe')
    try {
      usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: false } }))
      await act(async () => {
        store = root.render(<CameraGizmos />)
      })
      await select('bot')
      expect(observe.mock.calls.length).toBeGreaterThan(0)
      expect(ballsOf(observe).every((layer) => layer === null)).toBe(true)
      observe.mockClear()
      await act(async () => {
        usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: true } }))
      })
      expect(ballsOf(observe).some((layer) => layer !== null)).toBe(true)
    } finally {
      observe.mockRestore()
    }
  })

  it('공 때문에 가려진 태그는 다른 가려진 태그처럼 주황 점선으로 그린다', async () => {
    const observe = vi
      .spyOn(FieldVision.prototype, 'observe')
      .mockImplementation((_pose, _model, _w, _h, _d, _hive, balls) => [
        observation(34, false, balls ? 'occluded' : 'outOfFrame')
      ])
    try {
      await act(async () => {
        store = root.render(<CameraGizmos />)
      })
      await select('bot')
      const hidden = warningLines()
      expect(hidden).toBeGreaterThan(0)
      // 공 층이 없으면(끔) 같은 태그가 가림이 아니라 그려지지 않는다
      usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: false } }))
      await act(async () => {
        useEditorStore.setState({ selectedId: null, selectedIds: [] })
      })
      await select('bot')
      expect(warningLines()).toBeLessThan(hidden)
    } finally {
      observe.mockRestore()
    }
  })

  it('실행이 필드를 잠그면 공 없이 판정한다(실시간 값은 장치 탭)', async () => {
    const observe = vi.spyOn(FieldVision.prototype, 'observe')
    try {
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
        store = root.render(<CameraGizmos />)
      })
      await select('bot')
      // 실행이 잠근 로봇의 웹캠은 태그를 판정하지 않거나(숨김), 판정해도 공 층이 없다
      expect(ballsOf(observe).every((layer) => layer === null)).toBe(true)
    } finally {
      observe.mockRestore()
    }
  })
})
