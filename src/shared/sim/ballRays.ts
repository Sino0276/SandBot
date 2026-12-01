import { ELEMENT_FLAG_OUT } from './elements/gameState'
import {
  MIN_RAY_T,
  wallNormal,
  type BlockFlag,
  type PanelMirror,
  type RayCaster,
  type RayHit
} from './fieldRaycast'
import type { FieldMaterial, FieldSpec } from './seasons/fieldSpec'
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

// flags의 비트 2: 필드 밖(보이지 않음). gameState.ts 표식과 같은 상수다 [결정: 필드 밖 공은 광선·가림에 보이지 않고 잠든 공은 보인다.
// 필드 밖 공은 물리·표시에서도 빠진 상태라 센서가 그것을 보면 화면과 값이 어긋난다. spec-6c §2.1]
const FLAG_OUT = ELEMENT_FLAG_OUT

// 단위 방향과 법선의 내적이 이보다 작으면 이 값으로 둔다(스치는 광선이 cos 0, 곧 신호 0이 되지 않게) [가정: 최소 입사 코사인.
// 거리 센서 신호 s = w·ρ·cos τ/t²가 0이면 맞은 면이 사라진 것과 같다. 1e-12는 각 1e-12 rad이라 값에는 영향이 없다]
const MIN_COS_INCIDENCE = 1e-12

// 공 종류마다 시즌에서 읽은 광학 값: 재질(가시·근적외 반사율)과 원점이 공 안일 때 허용 깊이의 반지름 비
type KindOptics = {
  kind: SimElementKind
  material: FieldMaterial
  coreDepthRatio: number
}

// FieldSpec(얼린 시즌 상수)마다 한 번 만든 광학 표. 시즌 types 배열 순서 그대로(Map 순서에 기대지 않는다)
const opticsTables = new WeakMap<FieldSpec, readonly KindOptics[]>()

function opticsFor(field: FieldSpec): readonly KindOptics[] {
  let table = opticsTables.get(field)
  if (!table) {
    table = (field.elements?.types ?? []).map((t) => ({
      kind: t.kind,
      material: t.material,
      coreDepthRatio: t.contact.coreDepthRatio
    }))
    opticsTables.set(field, table)
  }
  return table
}

// 종류로 광학 값을 찾는다(배열 순서의 첫 일치, resolveElementType과 같다). 시즌이 모르는 종류면 null
function opticsOf(table: readonly KindOptics[], kind: SimElementKind): KindOptics | null {
  for (const optics of table) if (optics.kind === kind) return optics
  return null
}

// origin에서 단위 방향 dir로 (0, maxT) 안에 보이는 공이 있는지(any-hit 구간 검사). 필드 밖(flags 비트 2) 공은 뺀다(잠든 공은
// 보인다). 원점이 공 안(또는 표면 위)이면 그 공은 가리지 않는다(상자와 같은 규칙: 광선은 자기가 들어 있는 것에 막히며 시작하지
// 않는다) [결정: spec-6c §1.3. 렌즈가 공 안인 웹캠은 그 공을 무시한다]. 종류는 보지 않는다(막는 데 재질이 필요 없다: 시즌이 모르는 종류의 공은 cast는 건너뛰지만 여기서는 막는다. 시뮬레이터와 렌더러는 그런 층을 만들지 않는다 [결정: 6c 리뷰, 보호하지 않고 문서화]). 할당 없음. 4d 태그 가림과 합성 캐스터의 blocked·panelMirrors가 같이 쓴다
export function ballBlocks(
  balls: BallRays | null | undefined,
  origin: Vec3,
  dir: Vec3,
  maxT: number
): boolean {
  if (!balls) return false
  const n = balls.count
  if (!(n > 0)) return false
  const { centers, radii, flags } = balls
  const ox = origin.x
  const oy = origin.y
  const oz = origin.z
  const dx = dir.x
  const dy = dir.y
  const dz = dir.z
  for (let i = 0; i < n; i++) {
    if (flags[i] & FLAG_OUT) continue
    const r = radii[i]
    const px = ox - centers[3 * i]
    const py = oy - centers[3 * i + 1]
    const pz = oz - centers[3 * i + 2]
    // 공이 광선 뒤(또는 스침)면 막지 않는다(비유한 값도 건너뛴다). 맞는 모든 경우가 b < 0이라 q보다 먼저 본다
    const b = px * dx + py * dy + pz * dz
    if (!(b < 0)) continue
    const q = px * px + py * py + pz * pz - r * r
    // 원점이 공 안(q ≤ 0)이면 무시
    if (!(q > 0)) continue
    const disc = b * b - q
    if (!(disc >= 0)) continue
    if (-b - Math.sqrt(disc) < maxT) return true
  }
  return false
}

// 합성 캐스터: 바탕 캐스터(바닥·벽·구조물) 다음에 공을 본다. 공 층은 호출마다 새로 만들어 쥐지 않고(withBalls가 틱·읽기마다
// 만든다) 공유 FieldRaycaster에는 아무것도 붙이지 않는다
class BallCaster implements RayCaster {
  constructor(
    private readonly base: RayCaster,
    private readonly balls: BallRays,
    private readonly optics: readonly KindOptics[]
  ) {}

  // 바탕 결과와 공의 가장 가까운 교차를 비교한다(spec-6c §1.2). 공은 바탕보다 엄격하게 가까울 때만 바꾸고(같으면 정적 면:
  // 바닥에 놓인 공과 바닥 높이 원점이 같은 t에 닿으면 바닥을 본다), 공끼리는 가장 가까운 것(같으면 낮은 번호) [결정: spec-6c §1.2 5·6]
  cast(origin: Vec3, dir: Vec3, maxT: number): RayHit | null {
    const base = this.base.cast(origin, dir, maxT)
    const { count, centers, radii, kinds, flags } = this.balls
    const ox = origin.x
    const oy = origin.y
    const oz = origin.z
    const dx = dir.x
    const dy = dir.y
    const dz = dir.z
    let bestT = base === null ? Infinity : base.t
    let best = -1
    let bestOptics: KindOptics | null = null
    let bestInside = false
    for (let i = 0; i < count; i++) {
      if (flags[i] & FLAG_OUT) continue
      const r = radii[i]
      const px = ox - centers[3 * i]
      const py = oy - centers[3 * i + 1]
      const pz = oz - centers[3 * i + 2]
      // 밖에서 들어가는 광선도 안에서 중심을 향하는 광선도 b < 0이다(공이 광선 앞): q보다 먼저 거른다(비유한 값도 여기서 건너뛴다)
      const b = px * dx + py * dy + pz * dz
      if (!(b < 0)) continue
      const pp = px * px + py * py + pz * pz
      const q = pp - r * r
      let t: number
      let optics: KindOptics | null = null
      const inside = !(q > 0)
      if (!inside) {
        // 원점이 공 밖: 공이 앞에 있고 광선이 닿을 때 들어가는 면
        const disc = b * b - q
        if (!(disc >= 0)) continue
        t = -b - Math.sqrt(disc)
        if (t < MIN_RAY_T) t = MIN_RAY_T
      } else {
        // 원점이 공 안(q ≤ 0, 비유한 값은 건너뛴다): 공 중심 쪽을 보는 광선만(b < 0), 깊이가 심 깊이 안일 때만 "닿음"으로
        // MIN_RAY_T에 맞는다. 더 깊으면 그 공을 무시한다(구조물의 solidHit 규칙과 같은 쪽: 걸친 시작을 밀어내지 않는다)
        // [결정: spec-6c §1.2 4. 공은 collider에 최대 coreDepthRatio·r(POLLEN 10.7 mm)까지 눌려 센서 원점을 품을 수 있고, 그
        // 깊이를 넘는 겹침은 물리 상태가 아니다]
        if (!(q <= 0)) continue
        optics = opticsOf(this.optics, kinds[i])
        if (optics === null) continue
        if (r - Math.sqrt(pp) > optics.coreDepthRatio * r) continue
        t = MIN_RAY_T
      }
      if (t > maxT || !(t < bestT)) continue
      if (optics === null) {
        optics = opticsOf(this.optics, kinds[i])
        // 시즌이 모르는 종류는 재질이 없어 건너뛴다(이 공이 더 먼 공을 가리지 않는다)
        if (optics === null) continue
      }
      bestT = t
      best = i
      bestOptics = optics
      bestInside = inside
    }
    if (best < 0 || bestOptics === null) return base
    // 맞은 면의 바깥 법선 n과 입사 코사인
    const r = radii[best]
    let nx: number
    let ny: number
    let nz: number
    if (!bestInside) {
      nx = (origin.x + bestT * dir.x - centers[3 * best]) / r
      ny = (origin.y + bestT * dir.y - centers[3 * best + 1]) / r
      nz = (origin.z + bestT * dir.z - centers[3 * best + 2]) / r
    } else {
      const px = origin.x - centers[3 * best]
      const py = origin.y - centers[3 * best + 1]
      const pz = origin.z - centers[3 * best + 2]
      const length = Math.sqrt(px * px + py * py + pz * pz)
      if (length > 0) {
        nx = px / length
        ny = py / length
        nz = pz / length
      } else {
        // 중심 위(깊이 r는 심 깊이를 넘어 여기 오지 않지만 방어): 법선은 광선 반대쪽
        nx = -dir.x
        ny = -dir.y
        nz = -dir.z
      }
    }
    const cos = Math.abs(dir.x * nx + dir.y * ny + dir.z * nz)
    return {
      t: bestT,
      cosIncidence: Math.min(1, Math.max(cos, MIN_COS_INCIDENCE)),
      rgb: bestOptics.material.rgb,
      nir: bestOptics.material.nir,
      surface: { kind: 'ball', index: best, element: bestOptics.kind }
    }
  }

  // 정적 구조물 또는 공이 가린다(두 플래그 모두: 'sensed'는 4c 거울 가림, 'occludes'는 4d 카메라 가림) [결정: spec-6c §1.3]
  blocked(origin: Vec3, dir: Vec3, maxT: number, flag: BlockFlag): boolean {
    return this.base.blocked(origin, dir, maxT, flag) || ballBlocks(this.balls, origin, dir, maxT)
  }

  // 바탕 후보에서 수선(원점 → 벽 법선 × 거리)을 공이 가린 것을 뺀다(순서는 그대로). 빼지 않으면 벽을 보는 센서 앞 공 뒤로
  // 투명판 거울 반환이 남아 20 cm에서 +80 mm가 된다(조사로 확인)
  panelMirrors(origin: Vec3, axis: Vec3): PanelMirror[] {
    const candidates = this.base.panelMirrors(origin, axis)
    return candidates.filter((c) => !ballBlocks(this.balls, origin, wallNormal(c.wall), c.distance))
  }
}

// 공을 얹은 합성 캐스터. balls가 null·undefined·count 0이면 caster 자신(같은 객체)을 돌려준다(그래야 공 없는 세계의 바이트가
// 그대로다). 규칙은 spec-6c §1.2·§1.3: 필드 밖 공은 보이지 않고 잠든 공은 보이며, 원점이 공 안이면 심 깊이(coreDepthRatio·r)
// 안에서만 닿음, 공은 바탕 면보다 엄격하게 가까울 때만 바꾼다(같으면 정적 면), 공끼리는 가장 가까운 것(같으면 낮은 번호)
export function withBalls(
  caster: RayCaster,
  field: FieldSpec,
  balls: BallRays | null | undefined
): RayCaster {
  if (!balls || !(balls.count > 0)) return caster
  return new BallCaster(caster, balls, opticsFor(field))
}
