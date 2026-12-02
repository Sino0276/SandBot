# 6c specification — distance/colour sensors and webcams see the balls

Status: stage 6c of the BIOBUZZ game-element work (6a balls, 6b HIVE/CELL/FLOWER, **6c sensors and webcams see the balls**, 6d scoring/human player/AUTO→TELEOP).
Decisions (user, 2026-11-20): balls only; AprilTag occlusion only for the webcam; inspector lines and gizmos include the start layout and Preload Slot balls, the automatic preload is visible to sensors; 6b is merged first, then 6c.
Everything here is the contract for the parallel implementation agents. Where this file and `plan-6c.md` disagree, `plan-6c.md` (Korean) wins. Values marked `[가정]` have no source, `[결정]` are design decisions, `[확인]` are checked against code or an official source.

## 0. What changes and what does not

Changes:

1. The 4c field ray primitive (`FieldRaycaster`) gains **balls** as one more surface kind, supplied **per call** as a layer (never stored on the shared raycaster).
2. The 4c distance sensor (`readRangeSensor`) and colour sensor (`readColorSensor`) see balls through that layer, including the 4c panel-mirror return being blocked by a ball.
3. The 4d AprilTag occlusion test (`FieldVision.observe`) treats a ball as an opaque sphere.
4. The renderer builds the same layer from the shared start layout (`elementSpawns`) so the inspector edit-pose lines, the sensor/webcam gizmos and the INIT self-hit reach agree with the first tick of a run.

Does not change (byte identity is part of the acceptance, §6):

- `WORLD_SPEC_VERSION` 8, `PROJECT_VERSION` 14, sidecar protocol 4, `MESH_CACHE_TAG` `model-v5`, the sensor catalog, chip emulation (`VL53L0XChip`, `ColorSensorV3Chip`), the sensor input keys and their order.
- Reference ("golden") hashes 1–10 in `worldGolden.test.ts`. A new **eleventh** hash pins sensors + balls.
- FLOWER stays the envelope box in rays/occlusion (`FieldStructure.shape`); HIVE bodies, CELL trays, HIVE pivot parts and the FLOWER cage parts never enter rays or occlusion (user decision "balls only"). Consequence, documented as a limit: the 16 balls inside the FLOWER envelopes are hidden from outside rays (the box face is hit first; a ray whose origin is inside the box sees them), and the 6 CELL NECTAR are visible through the tray walls from anywhere (CELL structures are not `sensed`/`occludes`).
- ColorBlobLocatorProcessor, PredominantColor, Limelight detectors stay unsupported (they throw `SimUnsupportedException` → run error `unsupported`). Only the Console wording is improved: the simulator has no camera images.
- The robot's own bodies still do not block sensor rays or camera sight lines (4c/4d limit); balls held by the robot (preloads, balls pressed on colliders) are seen like any other ball.

## 1. Shared layer type and module (`src/shared/sim/ballRays.ts`, new)

```ts
// A snapshot of the balls rays may hit. Field frame, metres. Arrays are indexed by ball number (the element number).
export type BallRays = {
  readonly count: number
  readonly centers: Float64Array // 3 per ball (x, y, z), length >= 3·count
  readonly radii: Float64Array // length >= count
  readonly kinds: readonly SimElementKind[] // length >= count
  // bit 1: asleep (seen), bit 2: out of the field (NOT seen). Length >= count.
  readonly flags: Uint8Array
}
```

- `ElementTickState` (6a) is a structural subtype (`count`, `centers`, `radii`, `kinds`, `flags`), so tests may hand it in directly.
- The layer is **read only** and may alias live simulator arrays (zero-copy). Consumers must not keep it across ticks or mutate it.
- Materials and the inside-ball depth cap come from the season (`resolveElementType(field, kind)`: `material.rgb`, `material.nir`, `contact.coreDepthRatio`), never from the layer. A ball whose kind is unknown to the season has no material, so it is skipped **by `cast` only**; `ballBlocks` takes no season and never looks at kinds, so such a ball would still block (`blocked`, 4d occlusion). This cannot happen in the simulator (`ElementWorld` takes its kinds from the same season) nor in the renderer (`ballLayerFor` is null when the season has no elements); it is documented, not guarded `[결정: 6c review]`.

Exports (names are the contract):

| name                                                                                               | purpose                                                                                                                                              |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type BallRays`                                                                                    | above                                                                                                                                                |
| `withBalls(caster: RayCaster, field: FieldSpec, balls: BallRays \| null \| undefined): RayCaster`  | drop-in caster that also sees balls. Returns **the same `caster` object** when `balls` is null/undefined or `count === 0` (identity ⇒ byte identity) |
| `ballBlocks(balls: BallRays \| null \| undefined, origin: Vec3, dir: Vec3, maxT: number): boolean` | any-hit segment test used by `blocked` and by 4d occlusion; false for null/empty                                                                     |

`RayCaster` (new interface in `fieldRaycast.ts`, `FieldRaycaster implements RayCaster`): `cast(origin, dir, maxT): RayHit | null`, `blocked(origin, dir, maxT, flag): boolean`, `panelMirrors(origin, axis): { wall: WallSide; distance: number; angle: number }[]`. `readRangeSensor` and `readColorSensor` take a `RayCaster` (a `FieldRaycaster` still fits). `raycasterFor(field)` stays a shared stateless singleton per frozen `FieldSpec`; ball data is never attached to it.

### 1.1 `SurfaceRef`

New variant `{ kind: 'ball'; index: number; element: SimElementKind }` (`index` = ball number, `element` = its kind so labels need no layer). `rangeSensor.surfaceKey` returns `ball:<index>` (signals of the same ball sum, the face with the largest summed signal is the reported surface). `sensorSurfaceLabel` handles it (§5).

### 1.2 Sphere primitive rules (`withBalls(...).cast`)

Let `o` the origin, `d` the unit direction, ball `c`, `r`. Use only `+ − × ÷ sqrt` (no `acos`/`atan`/`sin`/`cos`/`pow`): `sqrt` is correctly rounded so no new libm dependency enters the reference hashes. `[결정]`

1. Skip balls with `flags & 2` (out of field). Asleep balls are seen. `[결정]`
2. Let `p = o − c`, `b = p·d`, `q = p·p − r²`.
3. **Origin outside** (`q > 0`): hit only if `b < 0` (sphere ahead) and `b² − q ≥ 0`; `t = −b − sqrt(b² − q)`; `t = max(t, MIN_RAY_T)`; require `t ≤ maxT`. Normal `n = (o + t·d − c)/r`, `cosIncidence = |d·n|` (clamped to (0, 1], never 0 — use `max(|d·n|, ε)` with ε = 1e-12 if the ray grazes), `rgb`/`nir` = ball material, `surface = {kind:'ball', index, element}`.
4. **Origin inside** (`q ≤ 0`, depth `δ = r − |p|`): the sensor is squeezed against/into a ball (a ball can be pressed up to `coreDepthRatio·r` = 10.7 mm into a collider). `[결정]` If `δ > coreDepthRatio·r` ignore this ball (deeper than the rigid core ⇒ not a physical state; same spirit as the structure rule at `fieldRaycast.ts` `solidHit`). Otherwise the ball is "touching": a ray hits it **only if it points toward the ball centre** (`d·(c − o) > 0`) at `t = MIN_RAY_T`, normal `n = p/|p|` (if `|p| = 0` use `−d`; cannot happen for `δ ≤ 0.3 r`), `cosIncidence = max(|d·n|, ε)`. Rays pointing away ignore the ball.
5. Compare with the base hit: the ball replaces the static hit **only if strictly closer** (`ball.t < base.t`); ties go to the static surface. `[결정]` (so a ball resting on the floor with the origin exactly on the floor keeps the floor).
6. Among several balls the nearest wins; equal `t` → lower ball number.

### 1.3 `blocked` and `panelMirrors`

- `blocked(origin, dir, maxT, flag)`: static result `||` `ballBlocks(...)`. **Both flags** (`'sensed'`, `'occludes'`) are blocked by balls `[결정]`.
- `ballBlocks`: any non-out ball whose entry point is in the open interval `(0, maxT)` (`t = −b − sqrt(b² − q)`, `b < 0`, origin outside, `q > 0`). An origin inside the ball (`q ≤ 0`) is **ignored** (same rule as boxes: a ray never starts blocked by what it is inside). Allocation-free.
- `panelMirrors`: the composite calls the base `panelMirrors` and then **removes** every candidate whose perpendicular segment (origin → wall normal × distance) is blocked by a ball. This needs the wall normal; export `wallNormal(side: WallSide): Vec3` from `fieldRaycast.ts` (the existing private `WALLS` table). Order of the remaining candidates is unchanged. Without this the +80 mm error at 20 cm (surveyed) appears: a ball in front of a wall-facing ToF would leave the polycarbonate mirror return unblocked.

### 1.4 Optional broad phase

Per sensor/camera a cone/segment pre-filter is allowed (survey: naive 34 balls × 136 casts adds +0.03 ms/tick, pre-filtered +0.005 ms; the 4c budget is 0.2 ms). Results must be identical to the naive loop (the order of balls and the strict `<` rule are fixed). Add a unit test that compares both.

## 2. Simulator wiring (`src/shared/sim/`)

- `elements/elementWorld.ts`: `rayLayer(): BallRays | null` next to `hiveAngles()`/`tickState()`. Returns a **cached object** whose `centers`/`radii` alias the live typed arrays (no per-tick copy) and whose `flags` array is refreshed in place on each call (`bit1 = asleep`, `bit2 = out`). `kinds` aliases the live kind list. Null only when the world has no balls (`count === 0`). `tickState()` and `elementSnapshot()` stay byte-for-byte as they are (goldens 9/10 hash them).
- `fieldSensors.ts`: `FieldSensors.read(frames, tNanos, put, notify = noop, balls?: () => BallRays | null)`. The lazy `balls` is called **once per read** (not per sensor) and only if the world has at least one sensor; the result is wrapped with `withBalls(this.caster, this.field, layer)` once and handed to `models.range`/`models.color` as the `caster` argument. Model call order, put order and input keys are unchanged. `SensorModels` types stay `typeof readRangeSensor/readColorSensor` (test doubles keep working; `FieldSensors` must keep a reference to the `FieldSpec`).
- `fieldCameras.ts`: `FieldCameras.read(..., hiveAngles?, balls?: () => BallRays | null)`. Called lazily only on judged frames (inside `if (out.aprilTag && …)`), then `this.vision.observe(pose, model, w, h, decimation, hive, layer)`.
- `vision.ts`: `FieldVision.observe(pose, model, width, height, decimation, hive = null, balls: BallRays | null = null)`. In the occlusion step (existing `tag.samples.some(...)`, `OCCLUSION_END_MARGIN`) the sample is blocked if the static `blocked(..., 'occludes')` **or** `ballBlocks(balls, o, dir, length − OCCLUSION_END_MARGIN)`. The single `'occluded'` rejection and the any-of-9-samples rule are unchanged. A lens inside a ball ignores that ball (§1.3). `[결정]`
- `world.ts` (`inputs()` sensor block, today `this.sensors?.read(frames, tNanos, put, notify)` and `this.cameras?.read(frames, tPrev, tNanos, this.outputsPrev, put, notify, () => hiveAngles)`): pass `() => this.elements ? this.elements.rayLayer() : null` to both. Ball state at that point is already the tick-boundary state (`integrate()` ran before `inputs()`; the t = 0 step does not integrate, so rays see the spawn state). A world without elements, or without sensors/cameras, runs no new statement.
- The sensors/cameras need **no** new world-spec field, input key, sidecar change or protocol change.

### 2.1 Policies fixed by this stage

| item                             | rule                                                                                                                                                                       | status                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| out-of-field balls (`flags & 2`) | invisible to rays and occlusion                                                                                                                                            | `[결정]`                                                                                                                        |
| asleep balls                     | visible (GARDEN/FLOWER/CELL balls start asleep)                                                                                                                            | `[결정]`                                                                                                                        |
| balls inside the FLOWER envelope | hidden from outside rays (envelope face is hit first)                                                                                                                      | `[결정]` limit                                                                                                                  |
| CELL NECTAR                      | visible through the tray walls (CELL/HIVE are not rays shapes)                                                                                                             | `[결정]` limit                                                                                                                  |
| ball material                    | `FieldElementType.material` (`rgb`, `nir`), unchanged from 6a                                                                                                              | `[가정]` (no source; POLLEN rgb [0.65, 0.55, 0.08] nir 0.7, NECTAR red [0.5, 0.1, 0.08] nir 0.6, blue [0.08, 0.2, 0.5] nir 0.5) |
| colour sensor axis miss          | stays "background" even if footprint rays touch a ball limb                                                                                                                | `[결정]` (4c rule kept)                                                                                                         |
| colour footprint cliff           | with a sphere the 7-ray footprint loses its outer six rays once the gap exceeds `r(1/sin β − 1)` = 0.94 r (POLLEN 3.35 cm, NECTAR 4.31 cm); accepted                       | `[결정]` limit                                                                                                                  |
| ToF on a small sphere            | the 61-ray signal-weighted model is a flat-target model; usable to ~0.3–0.5 m, curvature bias +0.6/+2.3/+5.6 mm at 5/10/20 cm (surveyed), max reading range POLLEN ~0.55 m | `[가정]`                                                                                                                        |
| fast balls                       | sampled at tick boundaries (5 ms); a ball crossing a thin beam at ≳ 6 m/s can alias; no sub-tick sampling                                                                  | `[결정]` limit                                                                                                                  |
| ball holes (26) and gloss        | ignored (solid diffuse sphere)                                                                                                                                             | `[가정]`                                                                                                                        |
| robot body                       | does not block rays to balls                                                                                                                                               | 4c/4d limit kept                                                                                                                |

## 3. Renderer (`src/renderer/src/`)

The simulator builds balls at t = 0 with `elementSpawns` from the world spec. The renderer must build **the same** layer for the edit pose so the inspector value equals the first tick's input.

- `play/worldElements.ts`: `ballLayerFor(objects, robotId, options, jointPreview?) : BallRays | null`, with `options = { season: string; hiveTipped: readonly [boolean, boolean]; gameElements: boolean }`. Returns null when `gameElements` is false, the season is `'none'`/unknown or has no elements, the robot has no usable start, or there are no balls. Positions come from the shared `elementSpawns(resolveSeason(season), { groups, preloads }, start, restBodyFrames, hiveTipped)` (same function `runElementsOf` uses), radii from `resolveElementType`, `kinds` from the spawns, `flags` all 0. Preload slots come from `robotPreloads` (team Preload Slots, otherwise the automatic slots), so the **automatic preload is included** (user decision). With a `jointPreview` the team slots on joint bodies are moved like `editElementLayers` does so the layer matches the drawn balls. Pure; memoise per (FieldSpec, hive key) for the layout part.
- Inspector: `sensorReadingModel` and `cameraReadingModel` get an optional `balls?: BallRays | null` input (omitted ⇒ old behaviour, existing tests unchanged). Sensor line: `readRangeSensor(withBalls(raycasterFor(field), field, balls), …)`, `readColorSensor(…)`; camera line: `observe(…, hive, balls)`. `ComponentCard` (`SensorReadingLines`, `CameraReadingLines`) builds the layer for the sensor's **own** robot (`findRobotId`, not the active one) and subscribes to `settings.gameElements` and `settings.hiveState` with primitive selectors (dependency arrays updated).
- Gizmos: `SensorGizmos` and `CameraGizmos` pass the same layer (rays end on balls, value sphere at the ball distance, colour disc uses the ball colour, ball-occluded tags are drawn like other occluded tags). While a run is active the gizmo rays stay static-field-only (live values are in the Devices tab) `[결정]`.
- INIT: `sensorSelfHitReach` and `withSensorWarnings` (`play/worldSensors.ts`) take an optional trailing ball layer; `playActions.worldFor` builds it from the run's field settings (`PlayRunField`). The order of the existing Console warnings (`withElements` after `withSensorWarnings`) must not change. Optional new Console notices: `worldSensorSeesBall` (a ball is what a distance/colour sensor sees at t = 0) and `worldCameraSeesBall` (a ball hides a tag that would be visible without balls at t = 0). Keys go into ko/en `console.notices` (the key type derives from ko).
- Labels: `field/fieldLabels.ts` `sensorSurfaceLabel` handles `'ball'` with `hardware.sensorReading.surfaces.balls.<element>` (ko: `POLLEN`, `빨강 NECTAR`, `파랑 NECTAR`; en: `POLLEN`, `Red NECTAR`, `Blue NECTAR`).
- i18n: rewrite `hardware.sensorReading.hint` and the webcam hint in ko/en. They currently say game elements are not seen. New text must say: balls (start layout and preload slots) are seen when the personal "game elements" setting is on and the season has them; the value depends on the HIVE start state setting (hiveCell NECTAR); balls inside a FLOWER are hidden behind its box; other robots and the robot's own body are not seen. Also reword the Console text for unsupported ColorBlob/PredominantColor: the simulator has no camera images.
- No new project file field, no new store state besides reading the two existing settings.

## 4. Documents to update at the end (docs agent)

`CLAUDE.md` (현재 상태 paragraph, the 4c/4d/6a/6b limit sentences that say balls are not seen, a new 6c code-structure section, golden hash count eleven), `docs/reference/sensors-vision.md`, `balls-6a.md`, `hive-flower-6b.md` (6c seam rows), `docs/assumptions.md` (new 6c table: ball reflectances still `[가정]`, depth cap, footprint cliff, small-target ToF, fast-ball aliasing), a new reference doc `docs/reference/ball-rays-6c.md`, README index.

## 5. Acceptance

1. `pnpm typecheck`, `pnpm lint`, `npx prettier --check .`, the full suite green.
2. Goldens 1–10 **unchanged** (hashes in `worldGolden.test.ts` and CLAUDE.md untouched); a differential test shows `withBalls(c, f, null) === c`, `withBalls(c, f, {count: 0, …}) === c`, and that casting with a layer whose balls are all out of the cone gives bit-identical readings to no layer.
3. Eleventh hash `ballSensors()` (new, §6) twice in-process identical, no `worldError`, no `null` where a number is expected, plus assertions that a ball is actually seen (distance shorter than the static wall/structure distance on some ticks, colour proximity above the background 27 on some ticks, a tag occluded by a ball on at least one frame and visible without it).
4. Unit tests: sphere hit/miss/grazing/inside-depth cases, tie rule, out-of-field skip, asleep seen, `blocked` for both flags, panel-mirror removal (a ball at z = r in front of a wall-facing ToF gives the ball distance, not the +80 mm mix; table from the survey: 5/10/20 cm → 51/102/206 mm for POLLEN flat-on at height), colour readings at 1/2/3/4 cm vs a flat plate (the 4 cm cliff is asserted as a known behaviour), occlusion by a ball on one and on all nine samples, lens-inside-ball ignored.
5. Renderer first-tick integration (`play/worldSensorsFirstTick.test.ts`, `play/worldCamerasFirstTick.test.ts`): renderer builder → JSON → `parseWorldSpec` → `PhysicsWorld.step(0)`: (a) a team Preload Slot POLLEN directly in front of a front distance sensor: first-tick `distance` equals the inspector line with balls (`toBe` for chassis-mounted, 1 mm for joint-mounted) and is shorter than the same scene with `gameElements` false; (b) a colour sensor inside a preload hopper sees the POLLEN (red/green/blue/proximity differ from the background (79, 85, 55, 27) and equal the inspector); (c) `gameElements` false and the `'none'` season: no `spec.elements`, values equal the old inspector values; (d) HIVE start state tipped/not changes only hiveCell NECTAR visibility; (e) a Preload Slot ball on the lens → tag segment hides that tag in both the inspector reading and the first frame's `tags`.
6. Real-app E2E (built Electron under xvfb): inspector lines react to the "game elements" and HIVE start-state settings; a run with a front distance sensor reaches a GARDEN ball and the Devices tab shows the ball distance; the automatic preload at t = 0 is visible to a front sensor; STOP/INIT cycles produce no console errors.

## 6. Golden 11 (`worldGolden.test.ts` `ballSensors()`)

Same robot, scene and output sequence as golden 9 (`gardenIntake()`: red GARDEN, mecanum + intake roller + basket preloads) **plus** a front distance sensor aimed at the GARDEN row, a colour sensor at the intake roller, and one rear/side webcam on a pose where a held/airborne ball can cross a tag sample segment (the agent may add a short scripted shot). Hash input = golden 9's per-tick bytes (`inputs`, `elementSnapshot()`), which now include the sensor/camera inputs. The agent measures and records the hash; golden 9's own hash must stay unchanged.

## 7. Work split (file ownership, no overlap)

- **Agent A (shared physics)** owns `src/shared/sim/**` (everything under it, including `worldGolden.test.ts` and new tests) and nothing else.
- **Agent B (renderer)** owns `src/renderer/**`. It may read shared code but must not edit it; if it needs a shared change it reports it.
- The contract commit already contains: `RayCaster`, `SurfaceRef 'ball'`, `BallRays`, stub `withBalls`/`ballBlocks` (pass-through / false), `wallNormal`, the extra optional parameters (unused) on `FieldSensors.read`, `FieldCameras.read`, `FieldVision.observe`, the `surfaceKey`/label cases and ko/en label keys. A fills in the behaviour; B uses the types and, until A merges, tests that need real ball hits can only check layer content, not ray results.
- After both finish: an integration pass (first-tick tests, golden 11 consistency), an adversarial review (byte identity, API misuse, policy rules), the real-app E2E, the docs agent, then one Korean PR.

## 8. Implementation notes (added after 6c landed; the code is the source, `docs/reference/ball-rays-6c.md` has the full tables)

What the implementation decided beyond (or differently from) this contract:

- **Composite caster identity rule.** `withBalls(caster, field, balls)` returns the received `caster` object itself when `balls` is null, undefined, or `!(balls.count > 0)` (0, negative or NaN). Identity of the object is what makes "no balls" byte-identical. Otherwise it returns a private `BallCaster` (not exported) that wraps the base caster, a per-`FieldSpec` optics table (`WeakMap`, season `elements.types` order) and the layer. The shared `raycasterFor` singleton never sees balls.
- **Surface identity.** `SurfaceRef` gets `{ kind: 'ball', index, element }`; `rangeSensor.surfaceKey` returns `ball:<index>` so the signals of one ball sum and the strongest summed face is the reported surface. `colorSensor` treats a ball hit as a non-panel surface, so the ball material enters the ambient term (a panel contributes the background instead).
- **`ballBlocks` is kind-agnostic.** The contract signature has no `FieldSpec`, so `ballBlocks` never reads `kinds`. A ball of a kind the season does not know is skipped by `cast` (no material) but still blocks in `blocked`/`ballBlocks`. Not reachable from product paths (`ElementWorld` takes its kinds from the same season; `ballLayerFor` returns null when the season has no elements). Documented, not guarded (6c review).
- **`MIN_COS_INCIDENCE` = 1e-12 `[가정]`.** `cosIncidence = min(1, max(|d·n|, 1e-12))`. Without the floor a grazing ray gets signal 0, which is the same as losing the surface.
- **Ordering inside `cast`.** `b < 0` is tested before `q` (every hit in both the outside and the inside branch needs `b < 0`; non-finite data also drops out there). A ball replaces the base hit only when strictly closer, and `maxT` is a closed bound for `cast` but an open interval for `blocked`/`ballBlocks`.
- **Origin exactly on the surface.** Depth 0 lands in the outside branch (`q > 0` by rounding), so `t` is clamped to `MIN_RAY_T` and the normal is taken at the clamped point; `cos` is up to 0.5 mm/r (about 1.4 %) lower than in the inside branch. Literal §1.2 3, negligible.
- **No pre-filter.** The optional cone/segment broad phase of §1.4 was not implemented; the naive 34-ball loop costs +0.036 to +0.048 ms per `FieldSensors.read` (target ≤ +0.05 ms), +0.009 to +0.012 ms per camera frame. If more margin is wanted, add a `RayCaster` pre-filter and test it against the naive loop.
- **`rayLayer()` aliasing.** `ElementWorld.rayLayer()` caches one object. `centers`, `radii` and `kinds` alias the live arrays; `flags` is refreshed in place on each call from the `asleep` and `out` arrays (using the `gameState` flag constants). The layer must not be kept across ticks. `world.ts` passes `undefined` (not a closure returning null) to `FieldSensors.read` and `FieldCameras.read` when the world has no `ElementWorld`.
- **Lazy callbacks.** `FieldSensors.read` calls the callback once per read (the same composite caster serves every sensor); `FieldCameras.read` calls it only for judged frames, once per camera. Balls are therefore the tick-boundary state; the t = 0 step does not integrate, so the first inputs see the spawn state.
- **Renderer layer.** `editBalls` (new, `play/worldElements.ts`) is the single source of the edit-pose balls; the scene view (`editElementLayers`) and `ballLayerFor` both map it, so what is drawn is what the sensors see. Chassis Preload Slot balls are built from the same input as the simulator (`slot.position`) and are bit-identical to its t = 0 snapshot.
- **Joint-slot placement via `inRobot`.** Slots on joint bodies are placed with identity body frames from `slot.inRobot` (the edit-pose robot-frame point), not through `restBodyFrames`. The simulator builds the same point through joint frame ∘ joint frame⁻¹, so the two agree within ulp (fuzz tests: layer = first tick within 1e-9 m; sensor values within 1 mm / 1 count).
- **Info-level notices.** `worldSensorSeesBall { name, ball }` and `worldCameraSeesBall { name, tags }` are information, not warnings (`WORLD_INFO_NOTICES` in `play/worldSpec.ts`, applied in `playActions`): a team that put a Preload Slot ball in front of a colour sensor on purpose is normal, only the automatic preload is surprising. They are emitted right after the device's own warnings. `withCameraWarnings` takes a callback (`hiddenByBalls`) instead of the layer because `tagsHiddenByBalls` lives in `cameraReading.ts` (importing it from `worldCameras.ts` would create a cycle); `withSensorWarnings` takes a trailing `ballName` callback because the pure module has no i18n.
- **Notice needs a non-null distance.** `worldSensorSeesBall` is only emitted when the reading's surface is a ball and, for a distance sensor, `distance !== null`. The model reports the strongest face even when the signal is below the range threshold (`distance` null, chip value 8190); the notice text says the first value is that ball's distance, so it stays quiet then (6c review; regression test with a ball at 0.1 m versus 0.6 m).
- **Golden 11.** `ballSensors()` = golden 9's scene (`gardenIntake()`, `garden` group only, 8 + 4 balls) plus a front distance sensor (HALF, 0, r), a colour sensor (HALF, −0.07, r) and a webcam at (−0.048, −0.048, 0.18) with rotation (0, −36.7°, 124.2°), decimation 1. Only `"distance":null` (out of range) is allowed in the hashed text. Hash `7e3ffa34921b3ebbe3b3cfb3fe961d6e27b4fd8bae9729951db4625f91fea660`. The input of this hash depends on the 4c/4d sensor and camera models' libm (`cos`, `sin`, `acos`, `atan`, `pow`, `log`), so it is one more hash to recheck when Node or Electron is upgraded (the ray–sphere formula itself adds no libm).
- **Gizmos while a run holds the field.** Rays and tag outlines are static-field only; the self-hit reach of a sensor gizmo still comes from the edit-pose reading built with the run's `gameElements`, season and HIVE start state.

Review findings and their fixes (three adversarial reviews, all on the merge `1ab5d80`):

- Renderer review, major: the first-tick integration tests of §5 item 5 (a, b, d, e) were missing and the merged "integration" tests passed with a stub. Fixed by the integration commits `c5f006a`–`cfd7ea3` (real-ray first-tick tests, real-ray gizmo tests, INIT notice sweep, nested-joint fuzz).
- Renderer review, minor: `worldSensorSeesBall` also fired for a distance sensor reading out of range. Fixed in `290dab7` (see above).
- Determinism review, minor: the golden-11 note claimed "no additional hash to recheck on upgrades". Corrected in `290dab7` (plan, spec and test comment): the input depends on the sensor models' libm.
- Physics review, minor: unknown-kind asymmetry between `cast` and `ballBlocks`. Documented in §1 and in the `ballBlocks` comment (`290dab7`).
- Not verified at the time of writing: the real-app Electron E2E of §5 item 6 and the sidecar (Java) side of the new first-tick values.
