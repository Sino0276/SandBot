import type { DeviceValues } from '../../shared/sidecarProtocol'
import type { SimNoticeCode } from '../../shared/play'
import type { GameState } from '../../shared/sim/elements/gameState'
import type { MatchView } from '../../shared/sim/match/types'
import { PhysicsWorld } from '../../shared/sim/world'
import type { SimElementState, SimHiveState, SimPose, WorldSpec } from '../../shared/sim/worldSpec'

// 사이드카 바깥의 세계(시뮬레이터). 틱이 도착할 때마다 그 틱의 장치 출력을 받아, 그 틱 답(tickReply)에 실을 센서
// 값(장치 이름 → 값)을 돌려준다. 구현은 src/shared/sim/world.ts의 PhysicsWorld(2단계)이고, 세계가 없으면 EMPTY_WORLD.
export interface SimWorld {
  // tNanos: 이 틱 경계의 가상 시간(앞으로만 간다). 돌려준 값은 보낸 키만 바꾼다(sidecarProtocol.TickReply.inputs).
  step(tNanos: number, outputs: Record<string, DeviceValues>): Record<string, DeviceValues>
  // 지금 로봇 자세(필드 좌표). 세계에 로봇이 없으면 null.
  pose(): SimPose | null
  // 쌓인 안내를 꺼낸다(호스트가 simNotice 이벤트로 보낸다)
  drainNotices(): { code: SimNoticeCode; params: Record<string, string> }[]
  // 경기 요소(6a): 표시 상태(호스트가 revision이 바뀔 때 gameState 이벤트로 보낸다)와 끝 상태(6d 이어 가기). 공이 없으면 null
  gameState?(): GameState | null
  elementSnapshot?(): SimElementState[] | null
  // 움직이는 HIVE의 끝 상태(6b, 6d 이어 가기, FieldSpec.hives 순서). 움직이는 HIVE가 없으면 null
  hiveSnapshot?(): SimHiveState[] | null
  // 경기 관측기(6d-1)가 틱마다 읽는 읽기 전용 상태(공 층·HIVE 각과 넘어간 횟수·로봇 자세). 세계가 아무것도 바꾸지 않는다.
  // 공이 없는 세계도 pose가 있으면 낼 수 있다. 호스트가 없으면 점수를 세지 않는다.
  matchView?(): MatchView | null
  // 정지 대기(6d-1): 모든 공이 잠들거나 필드 밖이고 HIVE가 쉬고 로봇이 거의 멈췄는지. 있는 세계만 호스트가 STOP 뒤
  // 최대 N초 더 돌려 경기 끝 점수를 "모두 멈춘" 때에 판정한다(없으면 지금처럼 한 틱)
  atRest?(): boolean
  // 사람 선수(6d-2)가 다음 틱 경계에 넣을 공 번호들(부를 때마다 앞의 요청을 바꾼다, 빈 목록이면 넣지 않는다)
  setHumanEntries?(indices: readonly number[]): void
}

export const EMPTY_WORLD: SimWorld = {
  step: () => ({}),
  pose: () => null,
  drainNotices: () => []
}

// 실행마다 세계를 만든다(PlayInitRequest.world를 검증한 값, 없으면 null)
export type WorldFactory = (spec: WorldSpec | null) => SimWorld

// 앱의 세계(index.ts): 실행마다 새 시뮬레이터. 세계 설명은 launch.validateRequest가 parseWorldSpec으로 확인한
// 값이다. 로봇이 없으면 빈 세계(센서는 사이드카 기본값).
export const simulationWorld: WorldFactory = (spec) => (spec ? new PhysicsWorld(spec) : EMPTY_WORLD)
