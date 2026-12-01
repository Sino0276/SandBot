import { act } from '@react-three/fiber'
import {
  Color,
  CircleGeometry,
  MeshBasicMaterial,
  LineDashedMaterial,
  LineSegments,
  Mesh,
  type Object3D
} from 'three'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { withBalls } from '../../../../shared/sim/ballRays'
import { readColorSensor } from '../../../../shared/sim/colorSensor'
import { raycasterFor } from '../../../../shared/sim/fieldRaycast'
import { readRangeSensor } from '../../../../shared/sim/rangeSensor'
import { resolveElementType } from '../../../../shared/sim/elements/elementData'
import { resolveSeason } from '../../../../shared/sim/seasons/seasons'
import { sensorPoseFromMatrix, type SensorPose } from '../../../../shared/sim/sensorFrame'
import { usePlayStore } from '../../play/playStore'
import { ballLayerFor } from '../../play/worldElements'
import { defaultJoint } from '../../scene/joint'
import type { SceneObject, SceneObjects, Vec3 } from '../../scene/model'
import { useSceneStore } from '../../scene/sceneStore'
import { useEditorStore } from '../editorStore'
import { clearJointPreview, setJointPreview } from '../joint/jointPreviewStore'
import { useSceneVisibilityStore } from '../sceneVisibility'
import { installR3f, openHarness, type GizmoHarness } from './gizmoTestkit'
import SensorGizmos from './SensorGizmos'
import { mountMatrix, predictedColor, SENSOR_WARNING_COLOR } from './sensorGizmoModel'

// 씬 뷰 센서 기즈모를 진짜 광선 함수(withBalls)로 그린다(6c 통합). SensorGizmos.test.tsx는 withBalls를 가짜 캐스터로 바꿔 연결만 보고,
// 여기서는 공이 실제로 값에 보이는 장면에서 광선이 공에서 끝나고 값 구가 공 거리에 있으며 컬러 발자국 원이 공의 색인지를 본다.

const BIOBUZZ = resolveSeason('biobuzz')
const POLLEN_R = resolveElementType(BIOBUZZ, 'pollen')!.radius
// 로봇 R(1.2, 0)이 +X를 본다. 거리 센서는 하우징이 없어 피벗이 원점이고(필드 (1.4, 0, 0.12)) 앞 10 cm에 Preload Slot 공, 컬러
// 센서는 (1.3, 0.3, 0.2)에서 아래를 보고 그 3 cm 아래에 공이 있다(공 윗면 z 0.17)
const ROBOT_AT: Vec3 = [1.2, 0, 0]
const DIST_ORIGIN = { x: 1.4, y: 0, z: 0.12 }
const COLOR_ORIGIN = { x: 1.3, y: 0.3, z: 0.2 }
const GAP = 0.1
const COLOR_GAP = 0.03

const part = (
  id: string,
  position: Vec3,
  component: NonNullable<SceneObject['components']>[number]
): SceneObject => ({
  id,
  name: id,
  kind: 'part',
  parentId: 'bot',
  transform: { position, rotation: [0, 0, 0] },
  components: [component]
})
const slot = (id: string, position: Vec3): SceneObject => ({
  id,
  name: id,
  kind: 'group',
  parentId: 'bot',
  transform: { position, rotation: [0, 0, 0] },
  preload: { kind: 'pollen', center: [0, 0, 0] }
})

const SCENE: SceneObjects = {
  bot: {
    id: 'bot',
    name: 'Bot',
    kind: 'robot',
    parentId: null,
    transform: { position: ROBOT_AT, rotation: [0, 0, 0] }
  },
  front: part('front', [0.2, 0, 0.12], {
    id: 'dist',
    type: 'distanceSensor',
    name: 'front',
    hub: 'controlHub',
    port: 1,
    props: { aimYaw: 0, aimPitch: 0 }
  }),
  floor: part('floor', [0.1, 0.3, 0.2], {
    id: 'col',
    type: 'colorSensor',
    name: 'floor',
    hub: 'controlHub',
    port: 2,
    props: { gain: 1, aimYaw: 0, aimPitch: -Math.PI / 2 }
  }),
  slotA: slot('slotA', [0.2 + GAP + POLLEN_R, 0, 0.12]),
  slotB: slot('slotB', [0.1, 0.3, 0.2 - COLOR_GAP - POLLEN_R])
}

const LAYER_OPTIONS = { season: 'biobuzz', hiveTipped: [false, false] as [boolean, boolean] }
const layer = ballLayerFor(SCENE, 'bot', { ...LAYER_OPTIONS, gameElements: true })!
const noBalls = withBalls(raycasterFor(BIOBUZZ), BIOBUZZ, null)
const withLayer = withBalls(raycasterFor(BIOBUZZ), BIOBUZZ, layer)
// 센서 틀(원점, ZYX (0, −올려본각, 감음)) — 기즈모가 그리는 표시 행렬과 같은 자세
const poseOf = (
  origin: { x: number; y: number; z: number },
  yaw: number,
  pitch: number
): SensorPose =>
  sensorPoseFromMatrix(
    mountMatrix({ position: origin, rotation: { x: 0, y: -pitch, z: yaw } }).elements
  )

let kit: GizmoHarness
beforeAll(() => installR3f())
afterAll(() => vi.restoreAllMocks())

beforeEach(async () => {
  useSceneStore.setState({ objects: SCENE, field: { season: 'biobuzz' } })
  useEditorStore.setState({ selectedId: null, selectedIds: [] })
  usePlayStore.setState({ run: null, simPose: null, ghostPose: null })
  usePlayStore.setState((state) => ({
    settings: { ...state.settings, gameElements: true, hiveState: { red: 'start', blue: 'start' } }
  }))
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
const near = (a: number, b: number, tolerance = 1e-5): boolean => Math.abs(a - b) <= tolerance

// 필드 점 근처의 꼭짓점이 있는 선분 오브젝트
const lineEndsAt = (at: { x: number; y: number; z: number }): boolean =>
  kit
    .drawn()
    .some((object) =>
      kit.vertices(object).some(([x, y, z]) => near(x, at.x) && near(y, at.y) && near(z, at.z))
    )
const meshesAtX = (x: number, radius: number): Mesh[] =>
  kit
    .drawn()
    .filter(
      (object): object is Mesh =>
        object instanceof Mesh &&
        near(object.position.x, x, 1e-4) &&
        near(object.scale.x, radius, 1e-9)
    )
const farthestAlongAxis = (): number =>
  Math.max(
    ...kit.drawn().flatMap((object) =>
      kit
        .vertices(object)
        .filter(([, y, z]) => near(y, 0, 1e-6) && near(z, DIST_ORIGIN.z, 1e-6))
        .map(([x]) => x)
    )
  )

describe('씬 뷰 센서 기즈모 + 진짜 광선: 공이 값에 보이는 장면', () => {
  it('거리 센서: 축 광선이 공 앞면(앞 10 cm)에서 끝나고 값 구가 공 거리에 있다', async () => {
    await kit.render(<SensorGizmos />)
    await select('bot')
    const pose = poseOf(DIST_ORIGIN, 0, 0)
    const reading = readRangeSensor(withLayer, pose)
    expect(reading.distance).not.toBeNull()
    expect(reading.surface?.kind).toBe('ball')
    // 축 광선의 맞은 자리: 공 앞면 정확히(t = 앞 10 cm)
    expect(lineEndsAt({ x: DIST_ORIGIN.x + GAP, y: 0, z: DIST_ORIGIN.z })).toBe(true)
    // 공 뒤(벽 쪽)까지 이어진 실선·점선이 축 위에 없다: 가장 먼 축 위 꼭짓점이 공 앞면이다
    expect(farthestAlongAxis()).toBeLessThan(DIST_ORIGIN.x + GAP + 1e-4)
    // 값 구(반지름 6 mm)는 보고하는 거리(약 10.2 cm: 곡률 편향 + 1 mm 반올림)에 있다
    const value = meshesAtX(DIST_ORIGIN.x + reading.distance!, 0.006)
    expect(value.length).toBe(1)
    expect(reading.distance!).toBeGreaterThanOrEqual(GAP)
    expect(reading.distance!).toBeLessThan(GAP + 0.005)
  })

  it('공을 끄면 같은 기즈모가 벽까지 그려지고 값 구가 벽 거리로 옮겨진다', async () => {
    usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: false } }))
    await kit.render(<SensorGizmos />)
    await select('bot')
    const wall = readRangeSensor(noBalls, poseOf(DIST_ORIGIN, 0, 0))
    expect(wall.distance).not.toBeNull()
    expect(wall.surface?.kind).toBe('panel')
    expect(wall.distance!).toBeGreaterThan(GAP + 0.2)
    // 축이 공 자리를 지나 벽까지 이어진다
    expect(farthestAlongAxis()).toBeGreaterThan(DIST_ORIGIN.x + wall.distance! - 0.01)
    expect(meshesAtX(DIST_ORIGIN.x + wall.distance!, 0.006)).toHaveLength(1)
    // 켜면 다시 공에서 끝난다
    await act(async () => {
      usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: true } }))
    })
    expect(farthestAlongAxis()).toBeLessThan(DIST_ORIGIN.x + GAP + 1e-4)
  })

  it('컬러 센서: 발자국 원이 공 윗면(아래 3 cm)에 반경 0.6·d로 놓이고 색은 공의 값에서 정한 예측 색이다', async () => {
    await kit.render(<SensorGizmos />)
    await select('bot')
    const pose = poseOf(COLOR_ORIGIN, 0, -Math.PI / 2)
    const reading = readColorSensor(withLayer, pose)
    expect(reading.surface?.kind).toBe('ball')
    const discs = kit
      .drawn()
      .filter(
        (object): object is Mesh =>
          object instanceof Mesh && object.geometry instanceof CircleGeometry
      )
    expect(discs).toHaveLength(1)
    const disc = discs[0]
    // 원의 가운데: 센서 축이 공 윗면을 맞은 자리
    expect(near(disc.position.x, COLOR_ORIGIN.x)).toBe(true)
    expect(near(disc.position.y, COLOR_ORIGIN.y)).toBe(true)
    expect(near(disc.position.z, COLOR_ORIGIN.z - COLOR_GAP, 1e-6)).toBe(true)
    // 반경 0.6·d, 색 = 공의 r·g·b에서 정한 예측 색(POLLEN은 노랑: r·g가 크고 b가 작다)
    expect((disc.geometry as CircleGeometry).parameters.radius).toBeCloseTo(0.6 * COLOR_GAP, 9)
    const expected = new Color(predictedColor(reading))
    expect((disc.material as MeshBasicMaterial).color.equals(expected)).toBe(true)
    expect(reading.red).toBeGreaterThan(reading.blue)
    expect(expected.r).toBeGreaterThan(expected.b)
  })

  it('공을 끄면 컬러 센서 축이 6 in 안에서 아무것도 맞지 않아 발자국 원이 없다', async () => {
    usePlayStore.setState((state) => ({ settings: { ...state.settings, gameElements: false } }))
    await kit.render(<SensorGizmos />)
    await select('bot')
    expect(
      kit
        .drawn()
        .filter((object) => object instanceof Mesh && object.geometry instanceof CircleGeometry)
    ).toHaveLength(0)
  })

  it('경고 점선(자기 가림)은 공을 맞은 축에는 없다', async () => {
    await kit.render(<SensorGizmos />)
    await select('bot')
    const warnings = kit
      .drawn()
      .filter(
        (object: Object3D) =>
          object instanceof LineSegments &&
          object.material instanceof LineDashedMaterial &&
          object.material.color.getHexString() === SENSOR_WARNING_COLOR.slice(1)
      )
    expect(warnings).toHaveLength(0)
  })
})

// 관절 미리보기 슬라이더(문서를 바꾸지 않는 보기 상태): 리프트(직선 관절 +Z)를 올리면 그 하위의 센서와 자리가 함께 움직이고 기즈모가 그 자세를 따른다.
// 인스펙터 값 줄은 미리보기를 보지 않는다(편집 자세 q = 0)
describe('센서 기즈모 + 진짜 광선: 관절 미리보기가 센서와 하위 Preload Slot을 옮긴다', () => {
  const LIFT: SceneObjects = {
    bot: SCENE.bot,
    lift: {
      id: 'lift',
      name: 'Lift',
      kind: 'group',
      parentId: 'bot',
      transform: { position: [0.1, 0, 0.05], rotation: [0, 0, 0] },
      joint: { ...defaultJoint('prismatic'), axis: 'z' }
    },
    // 리프트 하위 센서(로봇 좌표 (0.2, −0.3, 0.12), +X)가 섀시 자리 공(앞 10 cm)을 본다
    onLift: {
      ...part('onLift', [0.1, -0.3, 0.07], {
        id: 'd1',
        type: 'distanceSensor',
        name: 'onLift',
        hub: 'controlHub',
        port: 1,
        props: { aimYaw: 0, aimPitch: 0 }
      }),
      parentId: 'lift'
    },
    chassisBall: slot('chassisBall', [0.2 + GAP + POLLEN_R, -0.3, 0.12]),
    // 섀시 센서(로봇 좌표 (0.2, 0.3, 0.12), +X)가 리프트 하위 자리 공(앞 10 cm)을 본다
    onChassis: part('onChassis', [0.2, 0.3, 0.12], {
      id: 'd2',
      type: 'distanceSensor',
      name: 'onChassis',
      hub: 'controlHub',
      port: 2,
      props: { aimYaw: 0, aimPitch: 0 }
    }),
    liftBall: { ...slot('liftBall', [0.1 + GAP + POLLEN_R, 0.3, 0.07]), parentId: 'lift' }
  }
  const ORIGIN_LIFT = { x: 1.4, y: -0.3, z: 0.12 }
  const ORIGIN_CHASSIS = { x: 1.4, y: 0.3, z: 0.12 }
  // 그려진 선분 꼭짓점 가운데 y가 그 센서 줄(±1 mm)에 있고 z가 그 높이인 것의 가장 먼 x
  const reachOf = (line: { y: number; z: number }): number =>
    Math.max(
      ...kit.drawn().flatMap((object) =>
        kit
          .vertices(object)
          .filter(([, y, z]) => near(y, line.y, 1e-6) && near(z, line.z, 1e-6))
          .map(([x]) => x)
      )
    )

  it('미리보기 전: 두 센서 모두 공 앞면에서 끝난다. 리프트를 올리면 하위 센서는 공을 놓치고 섀시 센서는 올라간 공을 놓친다', async () => {
    useSceneStore.setState({ objects: LIFT, field: { season: 'biobuzz' } })
    await kit.render(<SensorGizmos />)
    await select('bot')
    expect(reachOf(ORIGIN_LIFT)).toBeCloseTo(ORIGIN_LIFT.x + GAP, 5)
    expect(reachOf(ORIGIN_CHASSIS)).toBeCloseTo(ORIGIN_CHASSIS.x + GAP, 5)

    // 리프트를 0.15 m 올린다: 하위 센서(z 0.27)는 섀시 공(z 0.12, 반지름 3.55 cm)을 지나치고, 섀시 센서(z 0.12)는 올라간 공(z 0.27)을 지나친다
    await act(async () => {
      setJointPreview('lift', 0.15)
    })
    // 센서 줄의 z는 센서가 움직인 높이(섀시 센서는 그대로)
    expect(reachOf({ y: ORIGIN_LIFT.y, z: ORIGIN_LIFT.z + 0.15 })).toBeGreaterThan(
      ORIGIN_LIFT.x + GAP + 0.2
    )
    expect(reachOf(ORIGIN_CHASSIS)).toBeGreaterThan(ORIGIN_CHASSIS.x + GAP + 0.2)

    // 미리보기를 지우면 편집 자세로 돌아가 다시 공 앞면에서 끝난다
    await act(async () => {
      clearJointPreview('lift')
    })
    expect(reachOf(ORIGIN_LIFT)).toBeCloseTo(ORIGIN_LIFT.x + GAP, 5)
    expect(reachOf(ORIGIN_CHASSIS)).toBeCloseTo(ORIGIN_CHASSIS.x + GAP, 5)
  })
})
