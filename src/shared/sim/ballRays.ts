import type { RayCaster } from './fieldRaycast'
import type { FieldSpec } from './seasons/fieldSpec'
import type { SimElementKind, Vec3 } from './worldSpec'

// 6c: 거리·컬러 센서 광선(4c)과 웹캠 태그 가림(4d)이 보는 경기 요소 공 층(spec-6c §1, 순수·결정적, 사칙연산과 sqrt만).
// 필드 좌표(m). 공 번호가 곧 배열 첨자다. 시뮬레이터는 ElementWorld.rayLayer()로 살아 있는 배열을 그대로 가리키고(복사 없음),
// 렌더러는 시작 배치(elementSpawns)로 같은 꼴을 만든다. 읽기 전용이고 틱을 넘어 쥐지 않는다.
export type BallRays = {
  readonly count: number
  // 공마다 x, y, z (길이 ≥ 3·count)
  readonly centers: Float64Array
  // 길이 ≥ count
  readonly radii: Float64Array
  // 길이 ≥ count. 재질·원점이 공 안일 때 허용 깊이는 시즌 데이터(resolveElementType)에서 종류로 찾는다
  readonly kinds: readonly SimElementKind[]
  // 길이 ≥ count. 비트 1 잠듦(보임), 비트 2 필드 밖(보이지 않음, gameState.ts 표식과 같다)
  readonly flags: Uint8Array
}

// 계약 단계의 빈 구현(6c A가 채운다): 공을 얹은 합성 캐스터. balls가 null·undefined·count 0이면 caster 자신(같은 객체)을
// 돌려줘야 한다(그래야 공 없는 세계의 바이트가 그대로다). 규칙은 spec-6c §1.2·§1.3
export function withBalls(
  caster: RayCaster,
  field: FieldSpec,
  balls: BallRays | null | undefined
): RayCaster {
  void field
  void balls
  return caster
}

// 계약 단계의 빈 구현(6c A가 채운다): origin에서 dir로 (0, maxT) 안에 보이는 공이 있는지. 원점이 공 안이면 그 공은 가리지 않는다
// (상자와 같은 규칙). 4d 태그 가림과 합성 캐스터의 blocked가 같이 쓴다
export function ballBlocks(
  balls: BallRays | null | undefined,
  origin: Vec3,
  dir: Vec3,
  maxT: number
): boolean {
  void balls
  void origin
  void dir
  void maxT
  return false
}
