# 6d-1 specification — match clock, score, rule notices

Status: stage 6d-1 of the BIOBUZZ game-element work (6a balls, 6b HIVE/CELL/FLOWER, 6c sensors see balls, **6d-1 score + match clock + rule notices**, 6d-2 human-player NECTAR, 6d-3 AUTO→TELEOP continuation).
Decisions (user, 2026-12-06): three sub-stages / three PRs; robot alliance is a personal run setting (red default); human player = automatic schedule (6d-2); continuation = stage 1, default on when valid (6d-3). The defaults listed in `plan-6d1.md` were put to the user and not objected to.
Everything here is the contract for the parallel implementation agents. Where this file and `plan-6d1.md` (Korean) disagree, `plan-6d1.md` wins. Tags: `[확인]` checked against an official source or code, `[가정]` no source (documented in code comment next to the constant and in `docs/assumptions.md`), `[결정]` design decision.

Official sources (all re-read 2026-12-06 after Team Update 12): BIOBUZZ Competition Manual TU12 (G411 text changed only; 10.1, 10.4, 10.5, Table 10-2, Table 10-4, glossary, G403, G407, G410 unchanged since TU11), Q&A 1–66 (62 and 65 answered since 12-02, unrelated; 49, 53, 54, 55, 59, 60, 64, 66 still unanswered).

## 0. What changes and what does not

Changes:

1. A **match observer** (`src/shared/sim/match/matchObserver.ts`) turns per-tick read-only world state into a match clock, an alliance score ledger and an append-only event list.
2. `PhysicsWorld` gains read-only accessors `matchView()` and `atRest()` (they change no simulation state).
3. The main-process session owns the match clock origin (START tick), runs the observer, bounds a post-STOP "come to rest" wait, optionally auto-stops TeleOp at 2:00, and emits a new `match` PlayEvent.
4. The renderer shows it: a "경기 / Match" dock tab, Console lines, a phase badge in the toolbar, personal settings (alliance, score on/off, TeleOp 2:00 auto-stop).
5. Season data `FieldSpec.scoring` (BIOBUZZ only).

Does not change (byte identity is part of the acceptance, §8):

- `WORLD_SPEC_VERSION` 8, `PROJECT_VERSION` 14, sidecar protocol 4, `MESH_CACHE_TAG` `model-v5`, the sensor catalog, `RunRequest`, the sidecar (Java) side entirely.
- Reference ("golden") hashes 1–11 in `worldGolden.test.ts` (the world's stepping, inputs and `elementSnapshot()`/`hiveSnapshot()` bytes). A new **twelfth** hash pins the observer output (§8).
- `simNotice` and its once-per-run rule, the `gameState` event, the ghost/final-pose rules (except the bounded rest wait, §5.3, which only runs when the observer exists).
- The project file, the scene document, undo/redo, generated code, hardware catalog.
- No human-player NECTAR, no continuation, no rank points (SWARM/POLLINATOR/WIN/TIE), no score from any foul but G410.

## 1. Types and season data

### 1.1 `src/shared/sim/match/types.ts` (contract, already written)

Read the file; the names are the contract. Summary:

- `MatchFlavor` = `'autonomous' | 'teleop'` (from the OpMode flavor: `@Autonomous` → autonomous, `@TeleOp` → teleop).
- `MatchPhase` = `'pre' | 'auto' | 'transition' | 'teleop' | 'ended'`.
- `MatchClock { phase, seconds, periodRemaining, finalMinute }`.
- `AllianceScore`: `leave` and `park` are **points** (0 or 3 / 5); every other item has a count (`tipsAuto`, `tipsTeleop`, `cellCount`, `flowersOwned`, `flowerCount`, `bottomNectar`, `gardenCount`) and its points; `foulPoints` is the points this alliance **received** from the opponent's fouls; `total` = `leave + park + tipPoints + cellPoints + flowerPoints + bottomNectarPoints + gardenPoints + foulPoints`.
- `MatchEvent` = `phase | tip | foul | rule | final`; `MatchRule` = `'G407' | 'G410'`.
- `MatchView`: what the world gives the observer each tick (§2).
- `MatchObserver` public API (`matchObserver.ts`): `constructor(field, spec, options)`, `observe(tNanos, startNanos | null, view)`, `stop(tNanos, startNanos | null, view)`, `finish(tNanos, startNanos | null, view)`, `clock()`, `score()`, `drainEvents()`.

### 1.2 `FieldSpec.scoring` (`seasons/fieldSpec.ts`, contract type already added; BIOBUZZ data is written by agent A in `biobuzz.ts`)

`'none'` and unknown seasons: `null` (no observer, no score). BIOBUZZ values:

| field            | value                                                                                                                               | status                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `periods`        | auto 30, transition 8, teleop 120 (s)                                                                                               | `[확인: CM 10.1, 10.4, Table 9-1]`                                                                                                                                                                                                                                                                                                                    |
| `finalSeconds`   | 60                                                                                                                                  | `[확인: CM G410, 9.11 "60 seconds left"]`                                                                                                                                                                                                                                                                                                             |
| `points`         | leave 3, parkAuto 5, parkTeleop 5, tipAuto 20, tipTeleop 20, cell 2, flower 2, bottomNectar 5, garden 1                             | `[확인: CM Table 10-2]`                                                                                                                                                                                                                                                                                                                               |
| `fouls`          | minor 5, major 20                                                                                                                   | `[확인: CM Table 10-4]`                                                                                                                                                                                                                                                                                                                               |
| `flowerVolume`   | zLow 0.133452, zHigh 0.514452, radius 0.0507 (m)                                                                                    | `[가정]`: CM 10.5.2 defines the volume "between the top ring and the middle ring" and refers to CAD Reference 10-4 (Onshape, login required, not read). z range = middle ring top (`FLOWER_RING_MIDDLE_W[1]`) to top ring bottom (`FLOWER_RING_TOP_W[0]`); radius = top-ring hole (`FLOWER_RING_TOP_HOLE`). A Q&A 30 asker's "4.03 in" is unconfirmed |
| `cellCavity`     | xBack `CELL_X_BACK`, xMouth `CELL_X_MOUTH`, yHalf `CELL_Y`, zFloor `CELL_Z_FLOOR`, zApex `CELL_Z_APEX`, roofSlope `CELL_ROOF_SLOPE` | `[확인]` numbers are the 6b CAD values (reference them, do not duplicate literals); `[가정]` a ball is "in the CELL" when its centre is inside this pentagonal cavity                                                                                                                                                                                 |
| `leaveClearance` | 0.001 m                                                                                                                             | `[가정]`: CM 10.5.4 defines LEAVE as "no longer contacting the perimeter wall"; no tolerance is given                                                                                                                                                                                                                                                 |

`checkFieldSpec` (data test) additionally checks: `periods` positive, `finalSeconds` < `periods.teleop`, `flowerVolume` ordered (`zLow < zHigh`, `radius > 0`), `cellCavity` values finite and ordered, `scoring` null iff `elements` is null, and each FLOWER structure has exactly one `flowerRingTop` part (its prism centre is the FLOWER axis).

## 2. World accessors (`src/shared/sim/world.ts`, `src/main/sidecar/world.ts` contract already added)

```ts
// SimWorld (optional members, EMPTY_WORLD has neither)
matchView?(): MatchView | null
atRest?(): boolean
```

`PhysicsWorld.matchView()` (A implements; today a stub returning null):

- `pose`: the same value `pose()` returns for this tick (robot x, y, yaw), null if the world has no robot.
- `balls`: `elements.rayLayer()` (6c; `flags` bit 1 asleep, bit 2 out of the field) or null when the world has no `ElementWorld`.
- `hives`: for each moving HIVE (`FieldSpec.hives` order, `ElementWorld.hiveSnapshot()`): `{ key, angle, tips, asleep }`; empty array when none.
- `robotTouching`: number of distinct balls that touched a robot collider in the **last sub-step** of the tick (`robotTouch` flags; add a read-only counter in `ElementWorld`, it must not alter any computation or any hashed output).
- Allocation: reuse one `MatchView` object per world (like `rayLayer()`); consumers must not keep it across ticks.

`PhysicsWorld.atRest()`: true when **all** hold `[가정: "at rest" has no numeric definition, Q&A 54 unanswered]`:

1. every ball is asleep or out of the field (6a sleep rule: below 5 mm/s for 0.5 s);
2. every moving HIVE is asleep;
3. robot planar speed < 0.005 m/s, |yaw rate| < 0.01 rad/s, every joint speed < 0.01 (rad/s or m/s).

A world without `ElementWorld` (no balls) is at rest when condition 3 holds. Both accessors must be pure reads: calling them any number of times must not change `step` results (test: differential run with and without calls, byte-equal `pose`/`inputs`/`elementSnapshot`/`hiveSnapshot`).

## 3. Observer rules (`MatchObserver`)

The observer is pure and deterministic (no wall clock, no randomness, no `Map` iteration order), allocation-light, and never writes to the world. It is constructed once per run. Time is integer nanoseconds; `startNanos` is the tick time at which START was applied (null before START).

### 3.1 Clock and phase `[확인: CM 10.1, 10.4]`

`seconds = (tNanos − startNanos) / 1e9` (0 before START). Flavor decides the shape:

- `autonomous`: `pre` → `auto` (0 ≤ s < 30) → `transition` (30 ≤ s < 38) → `ended` (s ≥ 38). `periodRemaining` = time left in the current period.
- `teleop`: `pre` → `teleop` (0 ≤ s < 120) → `ended`.

`stop()` moves the phase to `ended` immediately (STOP before the period end). `finalMinute` = flavor `teleop` and `seconds ≥ periods.teleop − finalSeconds` (true while teleop and also in `ended`); always false for `autonomous`. A `phase` event is emitted at every change (`pre`→first period at START).

### 3.2 Which column of Table 10-2 counts `[결정]`

The OpMode flavor picks the points column; the clock only labels events.

- `autonomous`: LEAVE, PARK (`parkAuto`), TIP (`tipAuto`). CELL, FLOWER, Bottom NECTAR and GARDEN **counts are still reported but their points are 0** (Table 10-2 lists them under TELEOP only).
- `teleop`: PARK (`parkTeleop`), TIP (`tipTeleop`), CELL, FLOWER, Bottom NECTAR, GARDEN. LEAVE is 0 (AUTO only).

### 3.3 Items

All geometry is in the field frame, metres. Alliance of a HIVE = its colour (`hiveRed` → red). Balls with `flags & 2` (out of field) are ignored everywhere.

- **HIVE TIP** `[확인: CM 10.5.1; 점수를 받는 쪽은 가정]`: a tip is counted when a HIVE's `tips` is greater than at the previous observation (observed at tick granularity; several tips in one tick count each). The HIVE colour alliance gets `tipAuto`/`tipTeleop` (by flavor, §3.2) `[가정: CM does not say whose HIVE a TIP belongs to; Q&A 59 asks and is unanswered]`. Emit a `tip` event (`hive`, `phase`, `points`, `seconds`). Tips continue to be counted after the match end until `finish` (CM 10.5 A: assessment of TIPS continues until everything has come to rest), phase label `ended`. Per CM 10.5 B, tips completed during `transition` count as AUTO — with the flavor rule of §3.2 this is automatic.
- **LEAVE** (autonomous only) `[확인: CM 10.5.4; 허용 오차는 가정]`: at the START tick record whether the robot footprint touches the perimeter wall (any footprint vertex, rotated by yaw and translated to the pose, with `innerHalf − max(|x|, |y|) ≤ leaveClearance`). At the first observed tick with `seconds ≥ periods.auto` (or at `stop()` if the run stops earlier) assess once: LEAVE = `points.leave` iff the robot touched the wall at START and does not touch it now `[가정: "move so that it is no longer contacting"; a robot that never touched the wall at START cannot have left it]`. Until assessed, `score().<alliance>.leave` shows the live value ("would count now").
- **PARK** `[확인: CM 10.5.4; 자기 쪽 LOADING ZONE은 가정]`: the robot footprint polygon overlaps (at least partially, 2D, no height limit) the robot alliance's own `loadingZone` zone rect. Autonomous flavor: assessed at the same instant as LEAVE (`parkAuto`). Teleop flavor: assessed at the first tick with `seconds ≥ periods.teleop` or at `stop()` (`parkTeleop`). Live value until assessed.
- **CELL contents** (teleop points only): for each moving HIVE, the **upward** CELL is the one on the side `x = −sign(angle)·|x_cell|` of the HIVE body frame (`angle > 0` lowers +X, 6b; `angle === 0` → none). A ball counts when its centre, transformed to the HIVE body frame (`R_y(−angle)·(c − pivot)`), has `|x|` between `xBack` and `xMouth` (on the upward side), `|y| ≤ yHalf`, `z ≥ zFloor` and `z ≤ zApex − roofSlope·|y|`. Credited to that HIVE's colour alliance `[가정: CM 10.5.1 says "that ALLIANCE"]`. `points.cell` per ball. Computed continuously (live) from state, so the value at `finish` is the value at rest.
- **GARDEN** (teleop points only) `[확인: CM 10.5.3]`: a ball counts for the GARDEN's alliance when its horizontal disc (centre, radius) overlaps the GARDEN zone rect (rect expanded by the radius, no height limit `[가정: "infinitely tall volume"]`), regardless of who placed it. `points.garden` per ball. A ball is counted in at most one GARDEN (the first zone in `FieldSpec.zones` order).
- **FLOWER** (teleop points only) `[확인: CM 10.5.2; 부피는 가정]`: for each FLOWER structure (axis `(x, y)` = centre of its `flowerRingTop` part), a ball is "in the scoring volume" when it overlaps the vertical cylinder: `z + r ≥ zLow` and `z − r ≤ zHigh` and `hypot(x − ax, y − ay) ≤ radius + r`. Among the NECTAR balls in the volume: the one with the **greatest centre z** (tie: lowest ball number) gives the FLOWER's owner = that NECTAR's colour alliance; the one with the **least centre z** (tie: lowest number) gives the Bottom NECTAR bonus to its colour alliance `[가정: CM Figure 10-5 suggests the overall bottom-most; the text could mean per colour]`. An owned FLOWER earns `points.flower` for **every** POLLEN and NECTAR in its volume (any colour), credited to the owner. A FLOWER with no NECTAR in the volume has no owner and scores nothing. `flowersOwned`, `flowerCount`, `bottomNectar` count per alliance.
- **Totals**: recomputed from state every observation (no accumulation drift) except the event-sourced items (tips, fouls) which are accumulated; `total` as in §1.1.

### 3.4 Fouls and rule notices

- **G410** `[확인: CM G410, Table 10-4]`: a NECTAR **enters** a FLOWER scoring volume (inside now, not inside at the previous observation; inside at the first observation is not an entry) while the last-60-seconds condition is false: autonomous flavor — always false (a match's last minute is in TELEOP); teleop flavor — `seconds < periods.teleop − finalSeconds`. Each NECTAR is charged at most once per run `[가정: "MAJOR FOUL per NECTAR"]`. Offender = the simulated robot's alliance `[가정: a single robot; any NECTAR entering the volume is attributed to it]`; credit = the other alliance: `score[credit].foulPoints += fouls.major`. Emit a `foul` event (`rule: 'G410'`, `penalty: 'major'`, `points`, `params { structure, nectar }` = structure index and ball number as strings). UI shows these as "상대에게 준 점수" separately from the robot alliance's own total.
- **G407** (notice only, no points) `[가정]`: CONTROL has no numeric definition (CM glossary). Proxy: `view.robotTouching ≥ 5` for ≥ 1.0 s continuously. Emit one `rule` event (`G407`, level `warning`, `params { count }`) per episode (an episode ends when the count drops below 5). At most 20 `rule` events per run.
- Nothing else is scored or noticed in 6d-1 (G402–G404, G408, G409, G411, G417–G421 need intent, a second robot or referee judgement). RP, WIN, TIE are not computed.

### 3.5 Events and the final

The observer appends events in tick order and keeps at most 500 (the oldest are dropped; the list is for display). `drainEvents()` returns and clears them. `finish(tNanos, startNanos, view)` runs a last `observe`, assesses anything not yet assessed (a run that ends before 30 s / 120 s assesses LEAVE/PARK at `stop()`), and appends one `final` event with `score()`.

## 4. Public API contract details

`observe` is called on every tick, including the ticks before START (`startNanos` null: phase `pre`, no points, no events). The first call records the baselines (each HIVE's `tips`, which balls are already inside a FLOWER volume, the robot's wall contact); a tip, an entry or a LEAVE is judged against those baselines. At the tick where START is applied the wall contact is recorded again as the "touched at START" fact (§3.3 LEAVE). `stop` is called once, at the tick on which STOP (the user's, the Autonomous 30 s auto-stop, or the TeleOp 2:00 auto-stop) is applied. `finish` once, after the rest wait. Calling order violations (observe after finish) are ignored. `clock()`/`score()` are cheap (no allocation beyond a returned copy) and may be called every tick.

## 5. Main process (`src/main/**`, agent B)

### 5.1 Wiring

- `PlayInitRequest.match?: PlayMatchOptions` (contract already added: `{ alliance, scoring, stopTeleopAtEnd }`). `controller.ts` `parseCommand` validates it (alliance `'red' | 'blue'`, booleans; unknown keys rejected like the other requests); absent = no observer.
- The session creates a `MatchObserver` iff `match?.scoring` is true, the world has `matchView`, and `resolveSeason(spec.field.season).scoring` is non-null. Flavor from `SessionOptions.flavor` (`'Autonomous'` → `autonomous`, else `teleop`).
- `SessionOptions` gains `match?` (observer inputs + `stopTeleopAtEnd`); `index.ts` builds it from the request and the world spec the same way it builds `simulationWorld`.
- Each tick, after the world step and before the tick reply is built: `observer.observe(tNanos, startNanos, world.matchView())`. `startNanos` is the tick time at which START was applied (session.ts, where `loops`/START are handled).

### 5.2 `match` event

Contract already in `PlayEvent`: `{ type: 'match'; runId; tNanos; clock; score; events; final? }`.

- Sent when the clock phase changes, when events exist, and otherwise at most every 100 ms wall time when the clock second or the score changed; events are **buffered** until the next send (never dropped by the throttle); sent immediately on phase change, on any event and at the end. Same `runId` rules as the other events. Paused sessions send on pause and after Step.
- `final: true` is on the last `match` event of a run (after the rest wait).
- Cost: nothing is sent when no observer exists.

### 5.3 STOP, rest wait, TeleOp 2:00

- Autonomous 30 s auto-stop (existing) is unchanged. New: TeleOp flavor with `stopTeleopAtEnd` sends STOP at the first tick with `seconds ≥ periods.teleop`.
- When the observer exists and the run ends (finished/stopped), after the existing `settleWorld` tick the session continues stepping the world with the last outputs (same tick spacing as the last run tick) until `world.atRest?.()` is true or **10 s** of simulated time `[가정: "at rest" bound]` have passed, calling `observer.observe` each tick, then `observer.finish`. The run end time reported to the renderer (`finished.tNanos`, clock display) stays the STOP time; the final pose, ghost, `final` game state and match score use the state after the wait.
- The wait is done in batches (e.g. 100 ticks per batch) yielding to the event loop between batches so the main process stays responsive. The `match` event carries `judging?: boolean` (contract field, already in `src/shared/play.ts`): true on every `match` event sent between the STOP tick and the final one, so the renderer shows "판정 중" (judging) until the `final: true` event arrives.
- If the world throws during the wait, report `worldError` once as today, run `finish` with what exists.

## 6. Renderer (`src/renderer/**`, agent C)

- `playStore`: `match` slice `{ clock, score, events (last 200), final, judging }`, reset at INIT, kept after the run (like the ghost) until the next INIT or project open; a flat selector for the toolbar so 10 Hz updates do not re-render the dock.
- **Dock tab "경기" / "Match"** (fifth tab): phase and clock line, "예상 점수 / Estimated score" two-column table (red | blue; the robot's alliance highlighted; rows LEAVE, PARK, HIVE TIP (n), CELL (n), FLOWER (owned n, elements n), Bottom NECTAR (n), GARDEN (n), penalties received), the opponent's "상대에게 준 점수" line, a note that CELL/FLOWER/GARDEN are TELEOP-only (autonomous flavor), the event log (tip, foul, rule, final) with times. Help text states: official judging is by people (CM 10.5), this is an estimate, assumptions are in `docs/assumptions.md`.
- **Console**: `tip` → info, `foul` → warning ("G410 …, +20 to <alliance>"), `rule` → its level, `final` → info summary line. Typed bodies like the existing 6a/6b notices (the renderer formats; events carry only keys and params).
- **Toolbar**: next to the clock, a phase badge (AUTO / 전환 / TELEOP / 종료 / 판정 중) from `match.clock.phase`. The existing clock (Autonomous counts down 30 s, TeleOp counts up) is not changed.
- **Personal settings** (`RendererPlaySettings`, `sandbot:playSettings`, not sent through `runSettings`): `alliance: 'red' | 'blue'` (default `'red'`), `matchScore: boolean` (default true), `autoStopTeleop: boolean` (default false). Settings dialog (simulation) and a Field-inspector line for alliance (same value, like `hiveState`). INIT builds `PlayInitRequest.match` from them only when the world spec has a robot and `gameElements` is on or the season has scoring (the scoring flag follows `matchScore && season has scoring`).
- All strings i18n (ko default, en), keys typed from `ko.ts`.

## 7. Work split (file ownership, no overlap)

- **Agent A (shared sim)**: `src/shared/sim/**` only — observer, BIOBUZZ `FieldScoring` data (+ `checkFieldSpec` rules), `PhysicsWorld.matchView()`/`atRest()`, the `ElementWorld` read-only counter, tests, golden 12, perf test. May read everything, edits nothing outside `src/shared/sim/`.
- **Agent B (main)**: `src/main/**` and `src/shared/play.ts`/`src/shared/sidecarProtocol.ts` only if the contract file must change (tell the lead). Session wiring, `match` event, rest wait, TeleOp auto-stop, controller validation, tests.
- **Agent C (renderer)**: `src/renderer/**`, including i18n and tests. Reads shared types, does not edit shared files.
- The contract commit already has: `match/types.ts`, `MatchObserver` stub, `FieldScoring` type and `scoring?` on `FieldSpec`, `SimWorld.matchView?/atRest?`, `PhysicsWorld` stubs, `PlayMatchOptions`, `PlayInitRequest.match?`, the `match` PlayEvent, a no-op `playStore` case. Until A merges, B and C test with a fake observer/world.
- Implementers do not edit `CLAUDE.md` or `docs/`. They commit early in their worktree branch and do not push.

## 8. Acceptance

1. `npm run typecheck`, lint, prettier, the full suite green (`SANDBOT_TEST_LIBRARIES_REQUIRED=1`).
2. Goldens 1–11 **unchanged** (hashes in `worldGolden.test.ts`); a differential test: stepping a world with `matchView()`/`atRest()` called every tick is byte-equal to not calling them.
3. Golden **12** `matchObserver()` (new, `worldGolden.test.ts`): the `hiveTip()` scene (golden 10) plus a short scripted teleop with a NECTAR entering a FLOWER before 1:00 (G410), a robot parked in its LOADING ZONE, balls in a GARDEN; hash input = per-tick `clock()`, `score()` and drained events (stable JSON). Assertions beside the hash: at least one `tip`, one G410 `foul`, a non-zero CELL/GARDEN/FLOWER count, and twice-in-process identical.
4. Unit tests: clock phases for both flavors incl. stop before period end; LEAVE (touching at START, not touching at 30 s, never touched), PARK partial overlap, tip counting (several per tick, phase labels, credit by HIVE colour, flavor column), CELL upward-side rule at ±angle and the cavity edges, GARDEN rect expansion by radius and the out-of-field skip, FLOWER volume edges (z, radius), ownership by top-most NECTAR (tie rule), Bottom NECTAR, POLLEN-only FLOWER scores 0, G410 once per NECTAR / entry-only / last-minute exemption / autonomous always, G407 episode and cap, autonomous flavor TELEOP-only points = 0 with counts, `'none'` season null, event cap, `finish` assessing unassessed items.
5. Main tests: `parseCommand` accepts/rejects `match`; session with a fake observer: `observe` every tick, `stop` once, `finish` once, `match` throttle/buffering, no `match` events without an observer, rest wait ends at `atRest` or 10 s, batches yield, TeleOp auto-stop at 120 s, existing session tests unchanged.
6. Renderer tests: store slice, selector isolation, dock tab rendering (both flavors), Console formatting for each event, toolbar badge without changing the existing clock, settings persistence and defaults, INIT request building, i18n key parity (ko/en), localStorage migration of old `sandbot:playSettings`.
7. Integration: renderer builder → JSON → `parseWorldSpec` → `PhysicsWorld` + `MatchObserver` first ticks (alliance, pose, zones); a session driven against a real `PhysicsWorld` produces a `match` event stream whose final score equals the observer's `score()`.
8. Real-app E2E (built Electron under xvfb): the Match tab shows phase and clock during a run; a scripted run that tips a HIVE shows TIP points; STOP shows "판정 중" then the final line; the alliance setting changes which column is highlighted; TeleOp 2:00 auto-stop works when enabled; INIT/STOP cycles produce no console errors.

## 9. Open values (all `[가정]`, listed in `docs/assumptions.md` 6d-1 table)

FLOWER scoring volume (z, radius), CELL cavity as a centre test, "at rest" thresholds and the 10 s bound, TIP/CELL credit to the HIVE colour, Bottom NECTAR as overall bottom-most, LEAVE contact tolerance 1 mm and the "touching at START" requirement, PARK in the own LOADING ZONE, G407 proxy (5 balls, 1.0 s), G410 "once per NECTAR" and "attributed to the robot", GARDEN without a height limit, event/list caps. Each has a measurement or source that would replace it (Onshape FLOWER Scoring Volume element, FIRST Q&A 54/59/64, a field-referee ruling).
