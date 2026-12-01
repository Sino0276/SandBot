import { act, createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import type { ReactNode } from 'react'
import * as THREE from 'three'
import { LineSegments, Mesh, type Object3D } from 'three'
import { vi } from 'vitest'

// 씬 뷰 기즈모 시험의 R3F 틀(WebGL 없이 그린다, SensorGizmos.test.tsx·CameraGizmos.test.tsx와 같은 가짜 렌더러). 진짜 광선 함수로 기즈모를
// 그리는 시험(SensorGizmosBalls·CameraGizmosBalls)이 같이 쓴다: 이 파일은 시험이 아니다(vitest가 모으지 않는다).

export function fakeRenderer(): object {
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

export type GizmoHarness = {
  render: (node: ReactNode) => Promise<void>
  unmount: () => Promise<void>
  // 그려진 Mesh·LineSegments
  drawn: () => Object3D[]
  // 선분 오브젝트의 꼭짓점(필드 좌표)
  vertices: (object: Object3D) => [number, number, number][]
}

// 두 번째 THREE.Clock 경고만 거르고 R3F를 연다. beforeAll에서 부른다
export function installR3f(): void {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  extend(THREE as never)
  const warn = console.warn
  vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (!String(args[0]).includes('THREE.Clock')) warn(...args)
  })
}

export async function openHarness(): Promise<GizmoHarness> {
  const canvas = {
    style: {},
    width: 800,
    height: 600,
    addEventListener: () => {},
    removeEventListener: () => {}
  } as unknown as HTMLCanvasElement
  const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas)
  await root.configure({
    gl: fakeRenderer() as never,
    frameloop: 'never',
    size: { width: 800, height: 600, top: 0, left: 0 }
  })
  let store: RootStore | null = null
  return {
    render: async (node) => {
      await act(async () => {
        store = root.render(node)
      })
    },
    unmount: async () => {
      await act(async () => root.unmount())
      // 내린 기즈모의 미룬 해제(setTimeout 0)를 이 시험 안에서 끝낸다
      await new Promise((done) => setTimeout(done, 5))
    },
    drawn: () => {
      const found: Object3D[] = []
      if (!store) return found
      ;(store.getState().scene as Object3D).traverse((object) => {
        if (object instanceof Mesh || object instanceof LineSegments) found.push(object)
      })
      return found
    },
    vertices: (object) => {
      const out: [number, number, number][] = []
      if (!(object instanceof LineSegments)) return out
      const position = object.geometry.getAttribute('position')
      for (let i = 0; i < position.count; i++)
        out.push([position.getX(i), position.getY(i), position.getZ(i)])
      return out
    }
  }
}
