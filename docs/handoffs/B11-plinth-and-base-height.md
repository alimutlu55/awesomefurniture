# Handoff B11 · Plinth and base height

## Context in three sentences

Today `plinthHeight` is registered only for kitchen floor units while wardrobes and storage presets hardcode the 8 cm `PLINTH` constant, and plinth front setback is hardcoded as `KITCHEN_PLINTH_SETBACK` (6 cm) across kitchen runs, drawings, and ventilation. B11 makes `plinthHeight` one shared parameter for every floor-standing piece (wardrobes, storage presets, and kitchen floor units), registers `plinthSetback` from `LEG_ENTRY.rules.clearanceMm.frontSetback`, and moves every non-planner `PLINTH` and `KITCHEN_PLINTH_SETBACK` reader onto the piece's resolved values. At 100 mm and 150 mm, a wardrobe and a kitchen run build, draw, set out in Make, keep the worktop aligned, and pass the live check, while the `PLINTH` ratchet reaches zero everywhere outside the planner and `planned:B11` leaves `scripts/fixed-constants.json`.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md) for commands, layers, guards, and how we work.
2. [The plan](../multi-tenant-tasks.md) for D1–D5, D10, D13, **Rules for every task**, **B11**, B17 (planner's `PLINTH` reads), and B28 (base methods: plinth and legs, which build on B11).
3. [B08](B08-board-thickness-domain.md) and [B09](B09-board-thickness-everywhere.md) for how leaf value modules break `carcass.ts` ↔ `parameters.ts` cycles and how `constantUses` ratchets are retired.
4. [Business studios](../business-studios.md) and [Adding a parameter](../adding-a-parameter.md) for parameter declarations, `pieceConstruction`, stamping, and configurability guards.

## Branch

Start from the current plan branch. This handoff was verified against `c5f3bf53` (B09 merged and marked done).

```sh
git fetch origin claude/furnidraw-multitenant-saas-kchlnn
git merge-base --is-ancestor c5f3bf53 FETCH_HEAD
git switch -c claude/biz-B11-plinth-and-base-height FETCH_HEAD
```

Open the PR against `claude/furnidraw-multitenant-saas-kchlnn`. Never push to `develop`, `main`, `feature/business-studios`, or the plan branch. Run `npm ci` if the checkout has no `node_modules`.

**Before coding:** independently trace every `PLINTH`, `plinthOf`, `plinthHeight`, and `KITCHEN_PLINTH_SETBACK` caller against the base commit and verify all interactions (shapes, doors, Sketch, kitchen runs, Make, drawings, viewport, serialization, stamping).

## Scope and compatibility

- **Public app unchanged.** Every golden test, baseline hash (`tests/fixtures/editor-baseline.json`, including `wardrobe-planner.js`, `editor.html`, `editor.css`), buildability test, assembly-plan test, engine test, existing `parameter-baseline.json` / `parameter-saved.json` values, and public app screenshots must stay unchanged without re-recording.
- **Keep `PLINTH` in `src/domain/wardrobe/catalog.js` for the planner only until B17.** `src/domain/planner/*` (`wardrobe-planner.js` is hash-locked in `editor-baseline.json`) still imports `PLINTH` from `catalog.js` until B17 removes both `PANEL` and `PLINTH`. B11 brings `PLINTH` uses to **zero everywhere outside `src/domain/planner/*` and `src/domain/wardrobe/catalog.js`**.
- **Do not change the public Size panel layout.** `plinthHeight` stays `group: 'kitchen'` (so the kitchen Size panel keeps its existing "Plinth height" control in the same order). `plinthSetback` sets `field: false` (business/piece parameter, no new public Size panel row that would alter public screenshots).
- **Do not widen into B28.** Base methods (legs vs plinth on wardrobes, clip-on plinth hardware, leg adjustment ranges) belong to B28. Keep wardrobe plinth rails at their existing 4 cm setback (`cabinet-boards.ts:153`, `frame-geometry.ts:69`) so wardrobe Make/buildability/goldens stay unchanged.
- **Server Worker isolation.** Keep `src/domain/catalog/active-catalog.ts` unreachable from `src/app/worker.ts` and `src/infrastructure/`.

## What exists today, verified at `c5f3bf53`

`scripts/architecture-baseline.json` holds **14 files / 17 lines** under `constantUses.*.PLINTH`: 5 planner files (6 lines) + `catalog.js` (1 line), leaving **8 non-planner files (10 lines)** plus **6 dead `import { PLINTH }` files**, and `scripts/fixed-constants.json` holds one `planned:B11` entry (`KITCHEN_PLINTH_SETBACK` in `src/domain/kitchen/kitchen-units.ts:65`).

| Area | Verified locations at `c5f3bf53` | What B11 must account for |
|---|---|---|
| Plinth parameter & cycle | `src/domain/kitchen/kitchen-parameters.ts:21–43`, `src/domain/wardrobe/carcass.ts:64–67`, `src/domain/hardware/legs-brackets-hardware.ts:7–22` | `PLINTH_HEIGHT` currently sets `appliesTo: d => cabinet(d) && kitchenUnit(d.unit).plinth`, `saved` checks `d.product === 'kitchen'`, and `assign` / `range` read `kitchenUnit(d.unit).sizes.h`. `plinthOf` (`carcass.ts:65`) ignores `design.plinthHeight` for non-kitchens and returns hardcoded `PLINTH`. `kitchen-parameters.ts` imports `plinthOf` from `carcass.ts`, so `carcass.ts` cannot import `parameters.ts` directly without creating a cycle. |
| Wardrobe & storage height limits | `src/domain/wardrobe/wardrobe-module.ts:10`, `src/domain/wardrobe/cabinet-size-limits.ts:4–9`, `src/domain/furniture/piece-presets.ts` | Low storage presets like `tv-unit` (`h: 55` cm) are shorter than `resizeHeightMinimum` (`60` cm). A naive `plinth - (d.h - resizeHeightMinimum(d))` would produce `min = 13 > fallback = 8` and fail `parameters.test.ts`. |
| Wardrobe doors, shapes, Sketch, frame | `src/domain/wardrobe/door-layout.ts:137`, `src/domain/wardrobe/shape/wardrobe-shape.ts:292,389`, `src/domain/sketch/sketch.ts:110`, `src/domain/sketch/sketch-panels.ts:41`, `src/presentation/viewport/frame-geometry.ts:47` | `door-layout.ts:137` hardcodes `y0: PLINTH + fit.showing + fit.reveal` instead of `plinthOf(design)`. `wardrobe-shape.ts:292` (`shapeProblems`) and `:389` (`sectionCeiling`) hardcode `PLINTH`. `sketchInterior` (`sketch.ts:110`) and `baseLine` (`sketch-panels.ts:41`) call `plinthOf({})` instead of reading the piece's plinth height. `frame-geometry.ts:47` defaults `base: lift = PLINTH` (and `cabinet-layout-renderer.js:140` passes `{}` for wardrobes, so a 15 cm wardrobe plinth would still render at 8 cm in 3D unless `lift = plinthOf(design)`!). |
| Plinth setback (`KITCHEN_PLINTH_SETBACK`) | `src/domain/kitchen/kitchen-units.ts:65`, `kitchen-runs.ts:115–117`, `ventilation.ts:10`, `src/domain/drawings/unit-detail.ts:201`, `cutting-list.ts:69`, `construction-details.ts:39,96–98`, `src/presentation/viewport/kitchen-run-renderer.ts:102` | `KITCHEN_PLINTH_SETBACK = (LEG_ENTRY.rules.clearanceMm.frontSetback ?? 60) / 10` (6 cm) is hardcoded everywhere. `kitchenSpans` (`kitchen-runs.ts:115`) groups plinth runs by `carcassDecorId` and `plinthOf` but not setback. `kitchen-run-renderer.ts:102` `sync()` cache key includes `u.state.plinthHeight` but not plinth setback. |
| Saved format & mapper | `src/domain/wardrobe/editor-design.ts:44`, `src/domain/wardrobe/wardrobe.ts:70`, `src/application/projects/editor-mapper.ts:46,106`, `src/infrastructure/serialization/project-codec.ts:138`, `src/application/projects/image-design-specification.ts:26` | `plinthHeight` is already persisted on `EditorDesign`, `Wardrobe`, `editor-mapper.ts`, and `project-codec.ts`. There is no saved `plinthSetback` field yet. `image-design-specification.ts:26` hardcodes `wardrobePlinthHeight: PLINTH`. |
| Editor, marketing & dead imports | `src/presentation/editor/kitchen-art.ts:33`, `src/presentation/marketing/home-figures.ts:38,80`; dead `import { PLINTH }` in `inspector-presenter.js:16`, `item-actions.js:3`, `cabinet-layout-renderer.js:12`, `cabinet-renderer.js:19`, `camera-controller.js:3`, `item-dimensions.js:5` | `home-figures.ts:80` reads `PLINTH` instead of `plinthOf(piece.design)`. Six presentation files carry unused `PLINTH` imports. |

## Decisions

### 1. Leaf plinth-values module (acyclic single source)

Create `src/domain/wardrobe/plinth-values.ts` (re-exported by `src/domain/wardrobe/carcass.ts`), importing only `LEG_ENTRY`, `isKitchen`, `isFixture`, and `kitchenUnit` — no parameter-registry or hardware-limit imports, keeping the graph acyclic just like B08's `board-values.ts`:

```ts
export const DEFAULT_PLINTH_CM = (LEG_ENTRY.rules.clearanceMm.bottomGap ?? 80) / 10;       // 8 cm
export const DEFAULT_PLINTH_SETBACK_CM = (LEG_ENTRY.rules.clearanceMm.frontSetback ?? 60) / 10; // 6 cm

export interface PlinthDesign {
  product?: string | undefined;
  unit?: string | undefined;
  plinthHeight?: number | undefined;
  plinthSetback?: number | undefined;
}

export const hasPlinth = (d: Pick<PlinthDesign, 'product' | 'unit'>): boolean =>
  isKitchen(d) ? !isFixture(d) && kitchenUnit(d.unit).plinth : true;

export const hasPlinthSetback = (d: Pick<PlinthDesign, 'product' | 'unit'>): boolean =>
  isKitchen(d) && hasPlinth(d);

export const savedPlinthHeight = (d: PlinthDesign): number | undefined =>
  hasPlinth(d) ? d.plinthHeight : undefined;

export const plinthOf = (d: PlinthDesign): number =>
  hasPlinth(d) ? (d.plinthHeight ?? DEFAULT_PLINTH_CM) : 0;

export const savedPlinthSetback = (d: PlinthDesign): number | undefined =>
  hasPlinthSetback(d) ? d.plinthSetback : undefined;

export const plinthSetbackOf = (d: PlinthDesign): number =>
  hasPlinthSetback(d) ? (d.plinthSetback ?? DEFAULT_PLINTH_SETBACK_CM) : 0;
```

- Classify `DEFAULT_PLINTH_CM` (`{ "reason": { "parameter": "plinthHeight" } }`) and `DEFAULT_PLINTH_SETBACK_CM` (`{ "reason": { "parameter": "plinthSetback" } }`) in `scripts/fixed-constants.json`.
- Remove `KITCHEN_PLINTH_SETBACK` from `src/domain/kitchen/kitchen-units.ts` and remove its `planned:B11` entry from `scripts/fixed-constants.json` and `scripts/architecture-baseline.json` (`plannedConstants`).

### 2. Extend `plinthHeight` to every kind and register `plinthSetback`

- **`PLINTH_HEIGHT`** (`src/domain/kitchen/kitchen-parameters.ts`):
  - Keep `key: 'plinthHeight'`, `unit: 'cm'`, `levels: ['business', 'piece']`, `group: 'kitchen'`, `label: 'Plinth height'`, `belowMin: 'raise'`, `platform: { min: 0, max: 30, step: 0.1 }`.
  - `appliesTo: hasPlinth` (wardrobes, storage presets, and kitchen floor units with a plinth; excludes wall units, end-panels, and fixtures).
  - `saved: savedPlinthHeight`, `fallback: d => plinthOf({ ...d, plinthHeight: undefined })` (so `fallback` always returns the default 8 cm for floor-standing pieces and 0 otherwise, independent of any saved `plinthHeight`).
  - `assign(design, plinthHeight)`:
    - Reject (`null`) when `!hasPlinth(design)`.
    - Compute `delta = round(plinthHeight - plinthOf(design))`, `nextH = round(design.h + delta)`.
    - Shift `h` by `delta` and shift `shape.top` / `shape.back` y-coordinates by `delta` (keeping carcass height, interior fittings, and dividers intact on both kitchens and wardrobes).
    - Validate that `nextH` stays within the piece's buildable height bounds (kitchen: `kitchenUnit(design.unit).sizes.h`; wardrobe/storage: `[Math.min(design.h - plinthOf(design), resizeHeightMinimum(design)), MAX_OUTER_HEIGHT]`).
  - `range(d, platform)`:
    - Kitchen: exact existing formula (`[lowest, tallest] = kitchenUnit(d.unit).sizes.h`, preserving `parameter-baseline.json` bit-for-bit).
    - Wardrobe / storage preset: `const plinth = plinthOf(d), lowest = Math.min(d.h - plinth, resizeHeightMinimum(d)), tallest = MAX_OUTER_HEIGHT;` → `min = Math.max(platform.min, round(plinth - (d.h - lowest)))`, `max = Math.min(platform.max, round(plinth + (tallest - d.h)))`. Verify this gives `[0, 30]` on a 220 cm wardrobe and all storage presets (including `tv-unit` at 55 cm), and narrows cleanly near 300 cm.
- **`PLINTH_SETBACK`** (`src/domain/kitchen/kitchen-parameters.ts`, gathered in `PARAMETERS` in `src/domain/construction/parameters.ts`):
  - `key: 'plinthSetback'`, `unit: 'cm'`, `levels: ['business', 'piece']`, `group: 'kitchen'`, `label: 'Plinth setback'`, `field: false`, `belowMin: 'raise'`.
  - `platform: { min: 0, max: 15, step: 0.1 }` (0 cm = flush plinth, 6 cm = default from `LEG_ENTRY`, up to 15 cm deep toe-kick; narrow per unit in `range` so `max <= Math.min(platform.max, round(d.d / 2))` to guarantee the plinth never crosses the back of a shallow unit).
  - `saved: savedPlinthSetback`, `fallback: d => plinthSetbackOf({ ...d, plinthSetback: undefined })`, `appliesTo: hasPlinthSetback`.
  - `assign(design, plinthSetback)`: returns `hasPlinthSetback(design) ? { ...design, plinthSetback } : null`.
- **Persistence (`editor-design.ts`, `wardrobe.ts`, `editor-mapper.ts`, `project-codec.ts`):**
  - Add optional `plinthSetback?: number | undefined` on `EditorDesign` and `Wardrobe`, copy it in `sceneToProject` / `projectToScene` when defined, and validate with `construction('plinthSetback')` in `project-codec.ts`.
  - In `kitchen-design.ts` (`createKitchenCover`, `createKitchenFiller`), inherit `plinthSetback` alongside `plinthHeight` when copying from an adjacent unit.
  - Note on run-wide edits (D1): kitchen runs stay derived (`kitchenSpans`), joining floor units only when `carcassDecorId`, `plinthOf`, and `plinthSetbackOf` all match; editing a run writes each unit in the run rather than introducing a stored run level.

### 3. Migrate every remaining non-planner `PLINTH` and `KITCHEN_PLINTH_SETBACK` reader

- **`src/domain/wardrobe/door-layout.ts:137`:** replace `PLINTH + fit.showing + fit.reveal` with `plinthOf(design) + fit.showing + fit.reveal`. Verify `cabinetDoorAreas` and `cabinetDoorLeaves` at 10 cm and 15 cm plinth heights (doors start above the plinth, not stuck at 8 cm).
- **`src/domain/wardrobe/shape/wardrobe-shape.ts:292,389`:** add optional `plinth = DEFAULT_PLINTH_CM` to `shapeProblems(shape, w, thickness, plinth)` and `sectionCeiling(pieces, origin, x0, x1, thickness, plinth)`. Pass `plinthOf(design)` from callers (`project-codec.ts`, `cabinet-piece-commands.ts`, `scene-commands.ts`, `wardrobe-rules/ceiling.js`, `shape-handle-editing.ts`, etc.).
- **`src/domain/sketch/` (`sketch.ts`, `sketch-design.ts`, `sketch-read.ts`, `sketch-panels.ts`, `sketch-recognize.ts`, `sketch-edits.ts`, `sketch-rules.ts`) and `src/presentation/sketch/` (`sketch-canvas.ts`, `sketch-sheet.ts`, `sketch-wiring.ts`):**
  - Thread optional `plinth = DEFAULT_PLINTH_CM` through `sketchInterior(s, thickness, plinth)` and `interiorRect` / `layoutSketch` / `sketchBays` / `sketchToDesign` / `designToSketch` / `SketchDrawing.plinthHeight` / `baseLine(t, plinth)`.
  - In `sketch-wiring.ts`, pass `plinthOf(base)` (from `stampNewPiece(createInitialDesign()).design` on `openNew()` and `active().state` on `openRedraw()`).
- **`src/domain/kitchen/kitchen-runs.ts:115–117`:** include `plinthSetbackOf(a.state) === plinthSetbackOf(b.state)` in the plinth run join predicate and compute depth with `- plinthSetbackOf(run[0]!.state)`.
- **`src/domain/kitchen/ventilation.ts:10` & `src/domain/drawings/unit-detail.ts:201`:** replace `KITCHEN_PLINTH_SETBACK` with `plinthSetbackOf(d)`.
- **`src/domain/drawings/cutting-list.ts:69`:** replace `mm(KITCHEN_PLINTH_SETBACK)` with `mm(plinthSetbackOf(design))`.
- **`src/domain/drawings/construction-details.ts:37–40,96–98,105`:** pass `plinthSetback = DEFAULT_PLINTH_SETBACK_CM` into `plinthAndBase`, read `plinthSetbackOf(p.design)` in `constructionDetails`, and include `plinthSetback` in the `plinths` deduplication tuple.
- **`src/application/projects/image-design-specification.ts:26`:** compute `wardrobePlinthHeight` from the first non-kitchen wardrobe's `plinthOf(w.state)` (fallback `DEFAULT_PLINTH_CM`).
- **`src/presentation/viewport/frame-geometry.ts:47`:** default `base: lift = plinthOf(design)` (removing `PLINTH`) so wardrobes with 10 cm or 15 cm plinths render their 3D base, sides, back, and plinth box at the piece's actual plinth height!
- **`src/presentation/viewport/kitchen-run-renderer.ts:102`:** add `plinthSetbackOf(u.state)` to the `sync()` cache key `size` so changing plinth setback rebuilds the 3D plinth span.
- **`src/presentation/editor/kitchen-art.ts:33` & `src/presentation/marketing/home-figures.ts:38,80`:** use `DEFAULT_PLINTH_CM` for static card art / `FIGURE_FACTS` and `plinthOf(piece.design)` in `elevationSvg`.
- **Remove dead `PLINTH` imports** from `inspector-presenter.js`, `item-actions.js`, `cabinet-layout-renderer.js`, `cabinet-renderer.js`, `camera-controller.js`, and `item-dimensions.js`.

### 4. Fixtures, ratchets, and tests

- **`scripts/architecture-baseline.json`:** remove every `PLINTH` entry outside `src/domain/planner/*` and `src/domain/wardrobe/catalog.js`, and remove `KITCHEN_PLINTH_SETBACK` from `plannedConstants` (deleting the empty `src/domain/kitchen/kitchen-units.ts` key only if no other planned constants remain — `WORKTOP` still remains for B15).
- **`tests/fixtures/parameter-limits.json` & `tests/architecture/parameters.test.ts`:** update the registered parameter list in `parameters.test.ts:34,39` to include `plinthSetback`, and record the new `plinthHeight` (wardrobes/presets) and `plinthSetback` (kitchen plinth units) entries in `parameter-limits.json` without changing any existing kitchen `plinthHeight` range.
- **Fixtures:** `joinery.json` already has `plinthHeight: { min: 10, max: 16, defaults: { kitchen: 12 } }` and `kitchen-studio.json` has `plinthHeight: { defaults: { kitchen: 10 } }`. Keep existing fixture expectations green; add explicit profile cases in the new B11 test exercising 100 mm and 150 mm plinths and custom plinth setbacks (e.g. 80 mm) on both wardrobes and kitchen runs.

## Work, in ordered commits

**(a) Leaf plinth values, shared `plinthHeight`, and `plinthSetback` parameter.** Add `src/domain/wardrobe/plinth-values.ts`, update `carcass.ts`, `kitchen-parameters.ts`, `parameters.ts`, `editor-design.ts`, `wardrobe.ts`, `editor-mapper.ts`, `project-codec.ts`, `kitchen-design.ts`, `fixed-constants.json`, and `parameter-limits.json`. Keep `parameters.test.ts` and `parameter-assign.test.ts` green.

**(b) Domain, drawings, Sketch, and kitchen-runs migration.** Migrate `door-layout.ts`, `wardrobe-shape.ts` (+ callers), `sketch/*`, `kitchen-runs.ts`, `ventilation.ts`, `unit-detail.ts`, `cutting-list.ts`, `construction-details.ts`, and `image-design-specification.ts`. Remove `KITCHEN_PLINTH_SETBACK` from `kitchen-units.ts`.

**(c) Presentation, ratchet cleanup, tests, and docs.** Update `frame-geometry.ts`, `kitchen-run-renderer.ts`, `kitchen-art.ts`, `home-figures.ts`, and remove the 6 dead `PLINTH` imports. Remove all non-planner `PLINTH` entries and `KITCHEN_PLINTH_SETBACK` from `scripts/architecture-baseline.json`. Add `tests/architecture/parameter-plinth.test.ts` and update `docs/business-studios.md` and B11 *As built* in `docs/multi-tenant-tasks.md`.

## Acceptance criteria

- [ ] `scripts/architecture-baseline.json` has zero `PLINTH` entries outside `src/domain/planner/*` and `src/domain/wardrobe/catalog.js`, and zero `planned:B11` entries remain in `scripts/fixed-constants.json` or `plannedConstants`.
- [ ] `pieceConstruction(design)` includes `plinthHeight` for wardrobes, storage presets, and kitchen floor units (absent on wall units, end-panels, fixtures), and `plinthSetback` for kitchen floor units with a plinth.
- [ ] **Wardrobe at 100 mm and 150 mm plinth:** `cabinetBoards` places the base at 100 mm / 150 mm (`interiorFloorOf` = `10 + 1.8` / `15 + 1.8`), plinth rails are 100 mm / 150 mm tall, `cabinetDoorAreas` starts doors above the 100 mm / 150 mm plinth, 3D `renderCabinetFrame` renders the plinth and base at 100 mm / 150 mm, `sketchToDesign` ↔ `designToSketch` round-trips cleanly, `makePlacedPiece` + `verifyPiece` pass with zero findings, and save/reload preserves `plinthHeight`.
- [ ] **Kitchen run at 100 mm and 150 mm plinth (and 80 mm setback):** `kitchenSpans` builds one plinth at 100 mm / 150 mm set back 80 mm and raises the worktop by `+2 cm` / `+7 cm` (`88 cm` / `93 cm` under worktop for an 86 cm base unit); `cuttingList` notes `set back 80 from the fronts`; `constructionDetails` D2 draws 100 mm / 150 mm plinth at 80 mm setback; `ventilationGrille` and `unit-detail` sit at `d - 8`; two adjacent units with different plinth heights or setbacks do not merge into one plinth span; `verifyPiece` and the live check pass.
- [ ] **Public app unchanged:** `tests/architecture/golden.test.ts`, `editor-baseline.json`, `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`, `parameter-baseline.json`, and `parameter-saved.json` pass without re-recording; `src/app/worker.ts` still does not reach `src/domain/catalog/active-catalog.ts`.

## Verify

Add `tests/architecture/parameter-plinth.test.ts` (and keep any catalog-installing test in its own file, e.g. `tests/architecture/parameter-plinth-catalog.test.ts`).

```sh
node --import tsx --test tests/architecture/{parameter-plinth,parameters,parameter-assign,parameter-limits,configurability,kitchen,kitchen-runs,door-geometry,technical-drawings,make,sketch,buildability,assembly-plan,golden,engine}.test.ts
npm run check
```

## Report

Give the exact tested commit SHA, the test and check commands run, the remaining `PLINTH` entries in `scripts/architecture-baseline.json` (confirming only `src/domain/planner/*` and `src/domain/wardrobe/catalog.js` remain), and any deviations from this handoff.
