# Handoff B14 · Interior: rail drop, hanging depth, cargo frames, kitchen shelves

## Context in three sentences

A wardrobe's hanging rail and a kitchen unit's shelves are built from constants today:
- the rail hangs 6 cm below the space's top (`RAIL_DROP`);
- hangers need 53 cm of clear depth (`MIN_HANGING_DEPTH`), but Add item decides by a literal outer depth of 55 cm;
- a kitchen shelf stops 2 cm from the carcass's rear, 4 cm from its front and 0.5 cm from each side, in two copies (drawings and 3D);
- the cargo pull-out's basket counts and its 100 cm "tall frame" height are retyped in five files.

B14 makes the rail drop, the hanging depth and the three shelf insets parameters a business can set. It moves the rail's and the cargo frame's own geometry onto their hardware entries, as D5 and D7 say. It fixes three bugs found while tracing: Add item hangs a rail that the manufacturing check then fails, a kitchen shelf runs into a thick back, and the cargo picker shows a basket count that is not built.

Each fitting kind's size limits were part of B14. They are now **B50**, a task of their own: they extend the parameter framework with generated entries (decided by the orchestrator, 2026-12-10; see the plan).

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md):
   - D3, D4, D5, D7 and D10, and **Rules for every task**;
   - **B14** and **B50**;
   - the *As built* notes of B12 and B49.
3. [B49](B49-reveals-inner-fronts-handle-height.md), the closest model. It covers:
   - construction values in whole mm on `Construction`;
   - a leaf values module that imports no registry;
   - one parameter module registered in `parameters.ts`;
   - readers moved off constants;
   - the guard files lowered.
4. [Adding a parameter](../adding-a-parameter.md), [Adding hardware](../adding-hardware.md), [Business studios](../business-studios.md).

## Branch

Start from `feature/business-studios` at `7d14bc74` or later. Name the branch `claude/biz-B14-interior` and open the PR
against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 7d14bc74 HEAD && echo ok
npm run check:architecture   # passes: 911 files, 90 older entries
node --import tsx --test tests/architecture/hardware.test.ts tests/architecture/rule-hanging-depth.test.ts \
  tests/architecture/millwork-precision.test.ts tests/architecture/technical-drawings.test.ts
```

## Scope and compatibility

- **The public app does not change, apart from the bug fixes and the rail radius below.** These must all stay as they are:
  - golden tests;
  - the editor baseline hashes;
  - buildability;
  - the B07 range table (`tests/fixtures/parameter-limits.json`), apart from its new rows;
  - the saved-file hash in `parameters.test.ts`.
- **The planner is not touched.** `wardrobe-planner.js` is hash-locked and belongs to B17. That leaves three planner rules as they are until B17:
  - its own `RAIL_DROP = 6` and `FLOOR_CLEAR = 2` (`:14`);
  - the long-hang minimum the editor reads through it (`sizes.js:19`, `WardrobePlanner.longMin`);
  - its own front-facing rule (`:102`).

  Write this down in the plan's B17 section: with a `railDrop` other than 60 mm, Auto design and the long-hang minimum still assume 6 cm.
- **Saved files keep their shape.** The five new values are new optional fields on `Construction`. A file saved before B14 opens exactly as before.
- **Out of scope, written down in the plan:**
  - The 3D view draws five shelves in a pantry pull-out, but the drawings, Make and the cutting list cut none (`kitchen-fitting-renderer.ts:230`; the pantry opens `'pull'`, and `cabinet-boards.ts:182` cuts shelves only for `'side'`). The pantry is a known gap in `CLAUDE.md`.
  - Each fitting kind's size limits are B50.

## What exists today, verified at `7d14bc74`

Re-measure every number below in your own probe script. Earlier probes, for reference, are in `/tmp/claude-0/s/520347622764/scratchpad/b14-trace/` in the orchestrator's session; they are not in the repository.

**Rail.**
- `wardrobe/carcass.ts` defines three constants, all from `RAIL_ENTRY` (`hardware/rails-supports-hardware.ts:7-24`). `hardware.test.ts:242-244` pins them to the entry.
  - `MIN_HANGING_DEPTH` (`:64`) = `minCarcassDepthMm` 530 / 10.
  - `RAIL_DROP` (`:107`) = `clearanceMm.topDrop` 60 / 10.
  - `RAIL_RADIUS` (`:108`) = `clearanceMm.side` 12 / 10. This is a clearance, not the rail's size.
- The 3D rail in Make is `RAIL_ENTRY.display.model3d.primitives[0].sizeMm[0] / 20` = 1.25 cm (`viewport/hardware.ts:92`). The editor's 3D rail uses `RAIL_RADIUS` = 1.2 cm.
- Readers of `RAIL_DROP`:
  - `clearances.js:61` `railDrop(i, j)` (design in hand);
  - `drawings/fronts.ts:96` `piecefronts` (the drawings and Make; Make's rails come from it, `make-hardware.ts:288-291`);
  - `viewport/fitting-renderer.ts:235` (3D, design in hand);
  - `presentation/marketing/home-figures.ts:40` (a static figure, no design);
  - the planner's own copy (`wardrobe-planner.js:14`), out of scope.

  The rail height agreed across the drawings, the clearances and 3D in 95 probed hanging fittings.
- Readers of `MIN_HANGING_DEPTH`:
  - `application/commands/sliding-commands.ts:40,41,43`;
  - `drawings/manufacturing-rules/hanging-depth.ts:18,23`, which flags a side-facing rail (no `it.front`) when the clear fitting depth (`fittingDepthOf(design).depth`) is under 53 cm.
- **Bug 1: the rail's facing is decided by the outer depth.**
  - A rail with the `fixedRail` trait (`short`, `long`; `fittings.ts:40,159,162`) faces front when `design.d < 55`. That literal, with a hand-written `k === 'short' || k === 'long'` list, is in:
    - `sizes.js:17,22,24,29,38`;
    - `spaces.js:120`;
    - `add-suggestions.js:33-34`;
    - `movement.js:83,109`;
    - `sizing-commands.ts:134`;
    - and the planner (out of scope).
  - A front-facing rail needs a space 55 cm wide and a piece 35 cm deep. Both are literals in the same places.
  - On a 55 cm hinged wardrobe:

    | Construction | Clear fitting depth | Add item | Manufacturing check |
    |---|---|---|---|
    | default | 53 | side-facing | none |
    | `fittingSetbackMm` 30 | 51.4 | side-facing | **critical** "hangers need 530 mm, the fitting depth is 514 mm" |
    | grooved back 8 mm, lip 10 | 51.8 | side-facing | **critical** (518 mm) |

  - On the public defaults, "clear fitting depth < 53" and "outer depth < 55" give the same answer at every depth (probed at 53, 54, 54.9, 55, 55.5, 56 and 57 cm, open, hinged and sliding). So the fix changes nothing in the public app.

**Cargo frames** (`kitchen/cargo-pullout.ts`).
- `CARGO_TIERS = {min: 2, max: 6}` (`:100`) and `TALL_CARGO_HEIGHT = 100` cm (`:102`).
- `cargoTierOptions` (`:105-106`) gives tall frames `[3..max]` and base frames `[min..3]`; the 3 is a literal on both sides.
- `cargoTierCount` (`:119-122`) uses `round(hh / 38)`; 38 is the tier pitch, a literal.
- `cargoBracketCount` (`:145`) uses `>= 100` and `>= 180`.
- The literal 100 is retyped in:
  - `kitchen-fitting-renderer.ts:187`;
  - `drawings/fronts.ts:135`;
  - `make/make-fittings-3d.ts:106,131`.
- `make-fittings-3d.ts:130` has its own default tier count `(h >= 100 ? 4 : 2)`.
- `CARGO_MECHANISM_ENTRY` (`hardware/kitchen-hardware.ts:8`) declares nothing about tiers or heights.
- **Bug 3: the picker shows a count that is not built.** `editor/cargo-presenter.ts:15` marks `h >= 190 ? 5 : 4` for a tall frame with no saved tiers, while the geometry builds `cargoTierCount(h)`:
  - at h 100 and 110 it shows 4 and builds 3;
  - at h 180 and 189 it shows 4 and builds 5.

**Kitchen shelves.**
- `drawings/cabinet-boards.ts:33`: `KITCHEN_SHELF = { back: 2, front: 4, side: .5 }` cm, module-private. Its only reader is `:182-184`, which cuts a shelf for a non-appliance kitchen fitting that opens `'side'` (in practice the cupboard).
- The shelf heights come from `shelfHeights` (`kitchen-fronts.ts:89`).
- Thickness is `wardrobeShelfThickness(design)` (B08's `shelfThickness`). The plan's "16 mm" is `LEGACY_KITCHEN_SHELF_MM` (`make/board-values.ts:21,82`), used only by a kitchen with no materials. It is not `KITCHEN_SHELF`.
- The drawings, Make, the engine and the cutting list all derive from `cabinetBoards`.
- The 3D view copies the insets as literals: `viewport/furniture-parts.ts:74`, `box(x1 - x0 - 1, shelfThickness, depth - 6, …, -1)`.
- Measured on the default base unit (60 × 86 × 58): 2 shelves, 55.4 × 52 × 1.8, x 2.3–57.7, z 2–54. The 3D view matches.
- **Bug 2: a thick back runs into the shelf.** The inset is measured from the carcass's rear, not from the back's face:

  | `backThicknessMm` | Back z | Shelf z |
  |---|---|---|
  | default (6) | 0–0.6 | 2–54 |
  | 19 | 0–1.9 | 2–54 (0.1 cm gap) |
  | 25 | 0–2.5 | **2–54, 5 mm inside the back** |

**Guards naming B14.**
- `scripts/fixed-constants.json`, `planned: "B14"`, exactly five entries:
  - `cargo-pullout.ts` `CARGO_TIERS` (`:34-38`) and `TALL_CARGO_HEIGHT` (`:40-44`);
  - `carcass.ts` `MIN_HANGING_DEPTH` (`:280-284`), `RAIL_DROP` (`:286-290`) and `RAIL_RADIUS` (`:292-296`).
- `scripts/architecture/constant-uses.mjs:7-8`: `RAIL_DROP: 'B14'`, `MIN_HANGING_DEPTH: 'B14'`.
- `scripts/architecture-baseline.json`:
  - `constantUses` for `MIN_HANGING_DEPTH`: `sliding-commands.ts` 3, `hanging-depth.ts` 2, `carcass.ts` 1.
  - `constantUses` for `RAIL_DROP`: `carcass.ts` 1, `drawings/fronts.ts` 1, `clearances.js` 1, `home-figures.ts` 1, `fitting-renderer.ts` 1, `wardrobe-planner.js` 2.
  - `plannedConstants`: `cargo-pullout.ts` [2], `carcass.ts` [3].
- No closed list and no `migrationOwners` row names B14.
- The Worker graph reaches `carcass.ts`, `cargo-pullout.ts`, `cabinet-boards.ts`, `clearances.js`, `sizes.js`, `drawings/fronts.ts`, `hanging-depth.ts` and `parameters.ts`, but not `active-catalog.ts`.

## Decisions

(Decided by the orchestrator, 2026-12-10.)

### 1. Five parameters, whole mm on `Construction`

Put them in a new `make/interior-parameters.ts`, registered in `parameters.ts` as `front-parameters.ts` is. All of them are `unit: 'mm'`, `levels: ['business', 'piece']`, `group: 'boards'`, `field: false`:

| Key | Saved at | Platform | Fallback | Applies to |
|---|---|---|---|---|
| `railDrop` | `construction.railDropMm` | 40–100, step 5 | `RAIL_ENTRY` `clearanceMm.topDrop` (60) | wardrobes and storage pieces with a carcass |
| `minHangingDepth` | `construction.minHangingDepthMm` | 450–600, step 10 | `RAIL_ENTRY` `minCarcassDepthMm` (530) | same |
| `kitchenShelfBackGap` | `construction.kitchenShelfBackGapMm` | 0–50, step 1 | 14, **from the back's face** | kitchen units that are not a fixture or an installation |
| `kitchenShelfFrontInset` | `construction.kitchenShelfFrontInsetMm` | 0–80, step 1 | 40, from the carcass's front edge | same |
| `kitchenShelfSideGap` | `construction.kitchenShelfSideGapMm` | 0–10, step 1 | 5, each side | same |

- **The back gap is now measured from the back's face** (`backFaceOf(design)`), not from the carcass's rear. With today's 6 mm back the shelf stays at z 2 (0.6 + 1.4). A thicker back moves the shelf forward, which fixes bug 2.
- The ranges are common practice, chosen here; a business narrows them. Prove both ends of each with `verifyPiece` (see Acceptance). If an end does not build, narrow the platform range to what builds and report it.
- The ranges go in one exported `INTERIOR_CONSTRUCTION_MM`, read by `constructionOf` and `parameterSchema` (the codec) as B49's `FRONT_CONSTRUCTION_MM` is. `isDefaultConstruction` treats the new fields like B12's.
- `assign` writes through `constructionOf`, as `front-parameters.ts` `saveField` does. Reuse B49's `hasFronts`-style predicates where they fit. Do not write a third copy of "a kitchen unit that is not a fixture or an end panel": export one from where it already lives.

### 2. Leaf readers

These import no registry, like `back-values.ts` and `front-values.ts`.

**`wardrobe/interior-values.ts`:**
- `railDropOf(d)` and `minHangingDepthOf(d)`, in cm: saved value, else the rail entry's.
- `railRadius()`, in cm: the rail entry's model, `display.model3d.primitives[0].sizeMm[0] / 20` (1.25). It is the rail's size, never a setting. The 3D view's 1.2 cm becomes 1.25 cm. This is the one stated public change outside the bugs.
- `railFacesFront(d, kind)`: `hasTrait(kind, 'fixedRail') && fittingDepthOf(d).depth < minHangingDepthOf(d)`. It replaces the hand-written `short`/`long` list and the literal 55 (bug 1).
- `frontRailNeeds()`: `{ width, depth }`, which a front-facing rail needs (55 and 35 cm). These become data on `RAIL_ENTRY.rules` (for example `frontFacingMm: { minWidth: 550, minDepth: 350 }`) and are read here, so a business's own rail (B48) brings its own.

If `fittingDepthOf` (door-layout) makes a cycle from where the rules can reach this module, put `railFacesFront` in the lowest module that `sizes.js`, `spaces.js`, `movement.js`, `add-suggestions.js`, `sizing-commands.ts` and `hanging-depth.ts` can all import without one. Say where.

**`kitchen/kitchen-shelves.ts`** (or next to `shelfHeights`):
- `kitchenShelfFit(d)`, in cm: `{ backGap, frontInset, sideGap }`.
- `kitchenShelfSpan(d, x0, x1)`: the shelf's x and z extents.

Both `cabinet-boards.ts` and the 3D view read the span: `fitting-renderer.ts` passes it through `kitchen-fitting-renderer.ts` to `createFrontParts`, so `furniture-parts.ts:74` loses its literals. `KITCHEN_SHELF` goes.

### 3. The cargo frame's numbers are the mechanism's (D5, D7)

They are not parameters: they describe the frame a maker builds, and a business's own frame (B48) brings its own.
- **Move to `CARGO_MECHANISM_ENTRY.rules`:**
  - the tier range (2–6);
  - the tall-frame height (1000 mm);
  - the base frames' most tiers and the tall frames' fewest (3 and 3);
  - the tier pitch (380 mm);
  - the bracket heights (1000 and 1800 mm).
- **Add a typed `cargo` rules field** in `hardware-types.ts`; `hardware.test.ts` walks it.
- **Keep the readers in `cargo-pullout.ts`:**
  - `cargoTierOptions`, `cargoTiersProblem`, `cargoTierCount` and `cargoBracketCount` read the entry;
  - add `isTallCargo(hh)`;
  - every retyped 100 (`kitchen-fitting-renderer.ts:187`, `drawings/fronts.ts:135`, `make-fittings-3d.ts:106,131`) calls `isTallCargo`.
- **Remove:** `CARGO_TIERS` and `TALL_CARGO_HEIGHT`. The codec's `tiers` range (`project-codec.ts:35,69,104`) reads the entry's range.
- **Bug 3:** `cargo-presenter.ts` marks `cargoTierCount(h, it.tiers)`, and `make-fittings-3d.ts:130` uses `cargoTierCount(h, tiers)`. The picker then shows what is built.

### 4. Readers ask the piece; the constants go

| Reader | Change |
|---|---|
| `clearances.js:61` | `railDropOf(getDesign())` |
| `drawings/fronts.ts:96` | `railDropOf(design)` |
| `fitting-renderer.ts:235` | `railDropOf(getRenderDesign())` and `railRadius()` |
| `viewport/hardware.ts:92` | `railRadius()` |
| `home-figures.ts:40` | `railDropOf({})` (the fallback; it is a static figure) |
| `sliding-commands.ts:40-43` | `minHangingDepthOf(d)` |
| `hanging-depth.ts` | `minHangingDepthOf(p.design)` |
| `sizes.js`, `spaces.js`, `add-suggestions.js`, `movement.js`, `sizing-commands.ts` | `railFacesFront` and `frontRailNeeds()` (bug 1) |

- `RAIL_DROP`, `MIN_HANGING_DEPTH` and `RAIL_RADIUS` go from `carcass.ts`.
- `hardware.test.ts:242-244` pins the new readers to the entry instead.
- The planner keeps its own copies (B17). In `constant-uses.mjs`, retarget `RAIL_DROP` to `'B17'` so the planner's two uses stay counted. Remove `MIN_HANGING_DEPTH`.

### 5. Guards

- Remove every `planned: "B14"` entry from `fixed-constants.json`.
- Classify the new exports, as B49 did:
  - `INTERIOR_CONSTRUCTION_MM` is `{ parameter: 'railDrop' }`, with a note naming all five;
  - any rail or cargo number left in code is classified, or reads its entry.
- Lower `architecture-baseline.json`; never raise it.
- `parameters.test.ts`'s key list gains the five keys. The saved-file hash must not change.

### 6. The joinery sample studio

Add `minHangingDepth` to `tests/fixtures/businesses/joinery.json` and its README table:
- range 500–560;
- default 500 (a maker with slim hangers).

A stamped joinery wardrobe 53 cm deep with hinged doors (clear depth 51) then:
- takes side-facing rails in Add item;
- gets no hanging-depth finding.

A public wardrobe of the same depth gets front-facing rails, as today.

## Work, in ordered commits

1. `(a)` Leaf readers, the rail and cargo entry data, `hardware-types.ts`. Nothing reads them yet. No behaviour change.
2. `(b)` The five parameters, the `Construction` fields and the codec, with parameter tests. No reader changes yet.
3. `(c)` The rail drop and radius readers. The radius moves from 1.2 to 1.25 cm in the editor's 3D view (stated).
4. `(d)` Hanging depth and facing: bug 1, with a test that fails before it. Behaviour change only off the public defaults.
5. `(e)` Cargo frames: bug 3, with a test, and the retyped 100s.
6. `(f)` Kitchen shelves: one span for drawings and 3D, and bug 2, with a test.
7. `(g)` Guards, baseline, the joinery fixture and docs:
   - `business-studios.md`: an "Interior (B14)" bullet;
   - `adding-hardware.md`, if it lists rule fields;
   - `docs/furniture.md` or `make.md`, where they state the shelf insets;
   - the plan's B14 *As built* note, and the B17 note on the planner's 6 cm.

## Acceptance criteria

- [ ] **Ratchet.**
  - Zero uses outside the planner of `RAIL_DROP`, `MIN_HANGING_DEPTH`, `RAIL_RADIUS`, `CARGO_TIERS`, `TALL_CARGO_HEIGHT` and `KITCHEN_SHELF`.
  - No `planned: "B14"` entry left.
  - `check:architecture` passes with the baseline lowered.
- [ ] **Bug 1**, by test, on a 55 cm hinged wardrobe:
  - default: side-facing, no finding;
  - `fittingSetbackMm` 30: Add item hangs a **front-facing** rail, no hanging-depth finding;
  - grooved back 8 mm, lip 10: front-facing, no finding.

  On the public defaults the facing is unchanged at 53, 54, 54.9, 55, 55.5, 56 and 57 cm, open, hinged and sliding: a table in the PR.
- [ ] **Bug 2**, by test: base unit with `backThicknessMm` 25:
  - the shelf starts 1.4 cm in front of the back's face (z 3.9 – 54), not inside it;
  - the default unit's shelves stay 55.4 × 52 × 1.8 at x 2.3–57.7, z 2–54, in the drawings and in 3D.
- [ ] **Bug 3**, by test: with no saved tiers, the cargo picker marks the count `cargoTierCount` builds at h 60, 100, 110, 180, 189 and 200. The 3D view and Make build that count.
- [ ] **`parameterRange` on the default wardrobe:**
  - `railDrop` 40–100, `minHangingDepth` 450–600;
  - on the default base unit, the three shelf values 0–50, 0–80 and 0–10;
  - or the narrowed ends, reported.
- [ ] **Both ends of each range:**
  - `railDrop` and `minHangingDepth` on a 100 cm wardrobe, two bays, hinged doors, a short hang in bay 1 and a long hang in bay 2;
  - the shelf values on the default base and tall units;
  - each end gives `verifyPiece` `[]` and an open assembly gate.

  With `railDrop` 80, the rail is 8 cm below its space's top in the drawings, Make, the clearances and 3D.
- [ ] **Joinery:** decision 6's case, by test.
- [ ] **Public app:**
  - golden, editor baseline and buildability unchanged;
  - the parameter-limits table unchanged apart from new rows;
  - saved-file hash unchanged;
  - the Worker graph does not reach `active-catalog.ts`.

## Verify

```sh
npm run typecheck && npm run typecheck:editor && npm run check:architecture && npm run check:boundaries
node --import tsx --test tests/architecture/hardware.test.ts tests/architecture/rule-hanging-depth.test.ts \
  tests/architecture/millwork-precision.test.ts tests/architecture/construction-audit.test.ts \
  tests/architecture/technical-drawings.test.ts tests/architecture/buildability.test.ts tests/architecture/golden.test.ts \
  tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts tests/architecture/configurability.test.ts \
  tests/architecture/stamp-joinery.test.ts tests/architecture/kitchen*.test.ts tests/architecture/cargo*.test.ts \
  tests/architecture/fittings.test.ts tests/architecture/manufacturing-validation.test.ts
node --test tests/item-resize.test.cjs tests/resize-target.test.cjs
```

Then run `npm test` once before the PR; use `--test-concurrency=2` if the container runs out of memory. In cloud sessions the D13 business-routing test fails with `fetch failed`; it fails on the base too.

No Playwright is needed unless the cargo picker's markup changes. If it does, run the one phone script that covers it.

## Report

Put this in the PR body, which starts with the `Worker session:` line. Send it with `gh api … -F body=@file` (capital F).
- each commit;
- every acceptance criterion with its numbers;
- the ranges you narrowed, if any;
- every place where the code differed from this handoff, and why;
- what you did not run.
