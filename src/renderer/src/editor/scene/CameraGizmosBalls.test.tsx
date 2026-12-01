import { act } from '@react-three/fiber'
import { LineBasicMaterial, LineDashedMaterial, LineSegments, type Object3D } from 'three'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveSeason } from '../../../../shared/sim/seasons/seasons'
import { tagFieldPose } from '../../../../shared/sim/seasons/tagPoses'
import { ballSlotAt, BALL_TEST_WEBCAM, cameraBaseScene, onSightLine } from '../../play/ballSceneKit'
import { cameraExclusions } from '../../play/worldCameras'
import { usePlayStore } from '../../play/playStore'
import { objectLocalBounds } from '../../scene/localBounds'
import type { SceneObjects } from '../../scene/model'
import { useSceneStore } from '../../scene/sceneStore'
import { cameraReadingModel } from '../hardware/cameraReading'
import { useEditorStore } from '../editorStore'
import { useSceneVisibilityStore } from '../sceneVisibility'
import CameraGizmos from './CameraGizmos'
import { tagCornersInField } from './cameraGizmoModel'
import { installR3f, openHarness, type GizmoHarness } from './gizmoTestkit'
import { SENSOR_WARNING_COLOR } from './sensorGizmoModel'

// 씬 뷰 웹캠 기즈모를 진짜 광선(공 가림)으로 그린다(6c 통합). CameraGizmos.test.tsx는 FieldVision.observe를 가로채 연결만 보고, 여기서는
// 렌즈와 태그 가운데 사이에 Preload Slot 공이 실제로 있는 장면에서 그 태그가 다른 가려진 태그처럼 주황 점선 테두리로 그려지고
// (공이 없으면 보이는 태그의 실선 테두리) 다른 보이는 태그는 그대로인지를 본다.

const BIOBUZZ = resolveSeason('biobuzz')

let kit: GizmoHarness
let scene: SceneObjects
beforeAll(() => {
  installR3f()
  scene = cameraBaseScene()
})
afterAll(() => vi.restoreAllMocks())

beforeEach(async () => {
  usePlayStore.setState({ run: null, simPose: null, ghostPose: null })
  usePlayStore.setState((state) => ({
    settings: { ...state.settings, gameElements: true, hiveState: { red: 'start', blue: 'start' } }
  }))
  useEditorStore.setState({ selectedId: null, selectedIds: [] })
  useSceneVisibilityStore.setState({ hidden: new Set(), isolated: null, fieldHidden: false })
  kit = await openHarness()
})
afterEach(async () => {
  await kit.unmount()
})

const select = async (id: string | null): Promise<void> => {
  await act(async () => {
    useEditorStore.setState({ selectedId: id, selectedIds: id ? [id] : [] })
  })
}

// 인스펙터 줄(공 층 없음)로 렌즈 자세와 보이는 태그를 읽는다
function lensAndSeen(objects: SceneObjects): {
  lens: { x: number; y: number; z: number }
  seen: number[]
} {
  const model = cameraReadingModel({
    objects,
    objectId: 'webcam',
    component: BALL_TEST_WEBCAM,
    season: 'biobuzz',
    hiveTipped: [false, false],
    bounds: (id) => objectLocalBounds(objects, id),
    exclusion: cameraExclusions(objects, 'robot').get(BALL_TEST_WEBCAM.id) ?? null
  })
  if (model?.kind !== 'camera') throw new Error('camera')
  return {
    lens: model.pose.origin,
    seen: model.visible.flatMap((group) => group.ids).sort((a, b) => a - b)
  }
}

// 가려진 태그를 그리는 주황 점선 선분 오브젝트와 보이는 태그를 그리는 실선(절두체·피벗 선과 같은 재질)의 꼭짓점
const isWarningDashed = (object: Object3D): object is LineSegments =>
  object instanceof LineSegments &&
  object.material instanceof LineDashedMaterial &&
  object.material.color.getHexString() === SENSOR_WARNING_COLOR.slice(1)
const warningVertices = (): [number, number, number][] =>
  kit
    .drawn()
    .filter(isWarningDashed)
    .flatMap((object) => kit.vertices(object))
const solidVertices = (): [number, number, number][] =>
  kit
    .drawn()
    .filter(
      (object) =>
        object instanceof LineSegments &&
        object.material instanceof LineBasicMaterial &&
        // LineDashedMaterial은 LineBasicMaterial의 하위 형식이다
        !(object.material instanceof LineDashedMaterial)
    )
    .flatMap((object) => kit.vertices(object))
// 태그의 네 꼭짓점이 모두 그 꼭짓점 목록에 있다
const outlines = (id: number, vertices: [number, number, number][]): boolean => {
  const corners = tagCornersInField(BIOBUZZ, id, [false, false])!
  return corners.every((corner) =>
    vertices.some(
      ([x, y, z]) =>
        Math.abs(x - corner.x) < 1e-5 &&
        Math.abs(y - corner.y) < 1e-5 &&
        Math.abs(z - corner.z) < 1e-5
    )
  )
}

describe('씬 뷰 웹캠 기즈모 + 진짜 광선: 공이 태그를 가리는 장면', () => {
  it('공이 가린 태그는 주황 점선 테두리, 보이는 태그는 실선 테두리로 그리고, 공을 끄면 둘 다 실선이다', async () => {
    const { lens, seen } = lensAndSeen(scene)
    // 빨강 관중석 벽 프리셋의 웹캠이 보는 태그(6개)에서 가운데 하나를 공으로 가린다
    expect(seen.length).toBeGreaterThanOrEqual(4)
    const hiddenId = seen[Math.floor(seen.length / 2)]
    const tag = BIOBUZZ.aprilTags.tags.find((candidate) => candidate.id === hiddenId)!
    const center = tagFieldPose(BIOBUZZ, tag, [false, false]).position
    const objects: SceneObjects = {
      ...scene,
      slot: ballSlotAt('slot', onSightLine(scene, lens, center, 0.0355 + 0.03))
    }
    useSceneStore.setState({ objects, field: { season: 'biobuzz' } })
    await kit.render(<CameraGizmos />)
    await select('robot')

    // 공 때문에 가려진 34는 주황 점선 테두리뿐이고 실선에는 없다. 나머지 보이는 태그는 실선
    expect(outlines(hiddenId, warningVertices())).toBe(true)
    expect(outlines(hiddenId, solidVertices())).toBe(false)
    for (const id of seen.filter((other) => other !== hiddenId)) {
      expect(outlines(id, solidVertices()), `visible ${id}`).toBe(true)
      expect(outlines(id, warningVertices()), `visible ${id}`).toBe(false)
    }

    // 개인 실행 설정에서 경기 요소를 끄면 공이 없다: 34도 보이는 태그의 실선 테두리, 주황 점선(다른 가림)에는 없다
    await act(async () => {
      usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: false } }))
    })
    expect(outlines(hiddenId, solidVertices())).toBe(true)
    expect(outlines(hiddenId, warningVertices())).toBe(false)
    // 다시 켜면 공이 가린다
    await act(async () => {
      usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: true } }))
    })
    expect(outlines(hiddenId, warningVertices())).toBe(true)
  })
})
