import type { Vec3 as SimVec3 } from '../../../shared/sim/worldSpec'
import { snapRobotToPreset } from '../editor/field/startPresetModel'
import type { HardwareComponent, SceneObject, SceneObjects, Vec3 } from '../scene/model'
import { useSceneStore } from '../scene/sceneStore'

// 6c 통합 시험이 같이 쓰는 웹캠 장면(시험 도구, 앱 코드가 아니다): 임시 상자 로봇 + 웹캠을 빨강 관중석 벽 프리셋에 놓고(4d C9와 같은
// 장면), 렌즈와 태그 가운데 사이의 선 위에 Preload Slot 공을 놓는 도구.

export const BALL_TEST_WEBCAM: HardwareComponent = {
  id: 'w1',
  type: 'webcam',
  name: 'Webcam 1',
  hub: 'controlHub',
  port: 0,
  props: {
    serialNumber: 'SN1',
    cameraModel: 'logitechC920',
    aimYaw: 0,
    aimPitch: Math.PI / 6,
    aimRoll: 0
  }
}

// 임시 씬의 로봇('robot')·웹캠('webcam')에 웹캠 컴포넌트를 붙이고 빨강 관중석 벽 프리셋으로 스냅한 씬(스토어는 되돌린다)
export function cameraBaseScene(): SceneObjects {
  const store = useSceneStore.getState()
  const saved = { objects: store.objects, field: store.field }
  useSceneStore.setState({
    objects: {
      ...store.objects,
      webcam: { ...store.objects.webcam, components: [BALL_TEST_WEBCAM] }
    },
    field: { season: 'biobuzz' }
  })
  try {
    snapRobotToPreset('robot', 'audienceWall', 'default')
    return useSceneStore.getState().objects
  } finally {
    useSceneStore.setState(saved)
  }
}

// Preload Slot 오브젝트(로봇 'robot' 아래 빈 그룹, 중심 = 오브젝트 피벗)
export const ballSlotAt = (id: string, position: Vec3): SceneObject => ({
  id,
  name: id,
  kind: 'group',
  parentId: 'robot',
  transform: { position, rotation: [0, 0, 0] },
  preload: { kind: 'pollen', center: [0, 0, 0] }
})

// 태그 가운데에서 렌즈 쪽으로 fromTag(m) 떨어진 선분 위의 점(z에 lift를 더함)을 로봇 'robot' 좌표로 옮긴 값(Preload Slot 자리)
export function onSightLine(
  objects: SceneObjects,
  lens: SimVec3,
  tagCenter: SimVec3,
  fromTag: number,
  lift = 0
): Vec3 {
  const dx = lens.x - tagCenter.x
  const dy = lens.y - tagCenter.y
  const dz = lens.z - tagCenter.z
  const length = Math.hypot(dx, dy, dz)
  const field = {
    x: tagCenter.x + (dx / length) * fromTag,
    y: tagCenter.y + (dy / length) * fromTag,
    z: tagCenter.z + (dz / length) * fromTag + lift
  }
  const [sx, sy] = objects.robot.transform.position
  const yaw = objects.robot.transform.rotation[2]
  const ex = field.x - sx
  const ey = field.y - sy
  return [
    Math.cos(yaw) * ex + Math.sin(yaw) * ey,
    -Math.sin(yaw) * ex + Math.cos(yaw) * ey,
    field.z
  ]
}
