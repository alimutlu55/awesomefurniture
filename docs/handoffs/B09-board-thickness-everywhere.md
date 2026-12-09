# Handoff B09 · Board thickness everywhere else

## Context in three sentences

B08 connected carcass, shelf, and drawer-box board thicknesses (`carcassThickness`, `shelfThickness`, `drawerThickness`) to stock-backed materials, stamping, saved designs, `pieceBoards`, Make drawer boxes, and the engine build model. Every other layer — remaining domain geometry and shapes, technical drawings, Sketch, Studio ceiling fit, application commands, serialization, 3D viewport, editor gestures/guides, and marketing figures — still reads the hardcoded 18 mm `PANEL` constant (or aliases like `PANEL as T`, `SKETCH_BOARD = PANEL`, and literal `1.8`). B09 moves all of those readers onto the piece's resolved board thickness so that at 19 mm (or any hardware-valid stock) drawings, Make, Sketch, 3D boards, dimensions, and editor interactions all agree and the `PANEL` ratchet reaches zero everywhere outside the planner.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md) for commands, layers, guards, and how we work.
2. [The plan](../multi-tenant-tasks.md) for D1–D5, D10, D13, **Rules for every task**, B08 (*As built*), **B09**, and B17 (which removes the planner's `PANEL` reads later).
3. [B08 handoff](B08-board-thickness-domain.md) for `board-values.ts`, `board-stock-selection.ts`, legacy 16 mm kitchen shelf preservation, and `stockBacked` behaviour.
4. [Business studios](../business-studios.md) and [Adding a parameter](../adding-a-parameter.md) for the parameter registry, `pieceConstruction`, and configurability guards.

## Branch

Start from the current plan branch. This handoff was verified against `b2c9a22e` (B08 merged and marked done).

```sh
git fetch origin claude/furnidraw-multitenant-saas-kchlnn
git merge-base --is-ancestor b2c9a22e FETCH_HEAD
git switch -c claude/biz-B09-board-thickness-everywhere FETCH_HEAD
```

Open the PR against `claude/furnidraw-multitenant-saas-kchlnn`. Never push to `develop`, `main`, `feature/business-studios`, or the plan branch. Run `npm ci` if the checkout has no `node_modules`.

**Before coding:** independently trace every file and caller you will touch, confirm all assumptions against the base commit, and check for any other `PANEL`, `SKETCH_BOARD`, or literal `1.8` board-thickness readers in the affected paths.

## Scope and compatibility

- **Public app unchanged.** Every golden test, baseline hash (`tests/fixtures/editor-baseline.json`, including `wardrobe-planner.js`, `editor.html`, `editor.css`), buildability test, assembly-plan test, engine test, B07 range table, and public app screenshot must stay unchanged without re-recording.
- **Do not touch `src/domain/planner/*` or remove `PANEL` from `src/domain/wardrobe/catalog.js`.** `wardrobe-planner.js` is hash-locked in `editor-baseline.json` and imports `PANEL` from `catalog.js` until B17 refreshes that hash and removes `PANEL` and `PLINTH` from `catalog.js`. B09 brings `PANEL` uses to **zero everywhere outside `src/domain/planner/*` and `src/domain/wardrobe/catalog.js`**.
- **Do not add or rearrange Size panel controls.** Existing wardrobe Size controls (`wardrobe-shelf-thickness.ts`) and kitchen Size controls (`kitchen-construction-fields.ts`) stay as they are so public app screenshots do not change.
- **Preserve legacy geometry and saved files.** Keep the 16 mm fallback for legacy kitchens without `materials` or saved `panelThicknessMm` (both shelves and plinth boards), keep the fixed `EditorDivider.y` underside datum (`y0 = y - 0.9` cm) so older saved designs reopen with their horizontal dividers in the exact same position, and keep `active-catalog.ts` unreachable from `src/app/worker.ts` and `src/infrastructure/`.
- **Do not widen into B11–B15.** Plinth height (`PLINTH`), back thickness (`BACK_PANEL`), front thickness (`DOOR` / `kitchenFrontThickness`), rail drop (`RAIL_DROP`), and end-panel split (`B15`) remain in their own tasks. Only replace `PANEL` (and board-thickness `1.8` literals) where carcass, shelf, drawer-box, or plinth-board stock thickness is read.

## What exists today, verified at `b2c9a22e`

`scripts/architecture-baseline.json` currently holds **56 files / 129 lines** under `constantUses.*.PANEL`: 5 planner files (15 lines) + `catalog.js` (1 line), leaving **50 non-planner files (113 lines)** — plus **4 files** using `import { PANEL as T }` that `constant-uses.mjs` currently misses, **3 files** with dead `PANEL` imports, `SKETCH_BOARD = PANEL` propagated through Sketch, and literal `1.8` board thicknesses in drawings.

| Area | Verified locations at `b2c9a22e` | What B09 must account for |
|---|---|---|
| Board stock & divider datum | `src/domain/make/board-stock.ts:6`, `src/domain/wardrobe/carcass.ts:38,57,82,86`, `src/domain/geometry/wardrobe-rules/dividers.js:1,130,155,156`, `src/application/commands/accordion-shelves.ts:12`, `divider-align.ts:1,55`, `divider-commands.ts:1,38,113,164,172`, `src/application/projects/editor-mapper.ts:67,97`, `src/infrastructure/serialization/project-codec.ts:239` | `DEFAULT_BOARD_MM` currently derives from `PANEL * 10`. Horizontal `EditorDivider.y` permanently stores `y0 + 0.9` cm (half of 18 mm) so changing shelf thickness keeps the underside fixed. `editor-mapper.ts:97` currently uses `(w.construction?.shelfThicknessMm === undefined ? d.thickness : PANEL) / 2`, which shifts canonical 19 mm dividers (where `shelfThicknessMm` is unset and `d.thickness === 1.9`) up by 0.5 mm on reload without `editorDivider`. `INTERIOR_FLOOR = PLINTH + PANEL` in `carcass.ts:57` is still referenced by `tests/architecture/millwork-precision.test.ts:95,100`. |
| Core domain geometry, shapes, doors, kitchen, engine | `src/domain/geometry/shared-board-spans.ts:17,85,105,131`, `wardrobe-rules/sliding-access.ts:94,99,113`, `src/domain/wardrobe/door-groups.ts:18`, `drawer-mechanism.ts:46`, `shape/angle-cut.ts:86`, `shape/shape-templates.ts:18,43,60,62,76,84,86`, `shape/wardrobe-shape.ts:127,150,262,367,385`, `src/domain/kitchen/cabinet-lighting.ts:13,15,16`, `end-panels.ts:22,31,63`, `installation-parts.ts:27`, `kitchen-fronts.ts:34`, `kitchen-runs.ts:56`, `src/domain/engine/physics/structure.ts:53` | Most shape and span helpers already accept a `thickness` parameter (called with `wardrobePanelThickness` by `ceiling.js`, `cabinet-layout-renderer.js`, `frame-geometry.ts`, `back-construction.ts`) and only default to `PANEL`; however `shared-board-spans.ts:131`, `sliding-access.ts`, `door-groups.ts:18` (`ACROSS = PANEL + 1`, which breaks joined doors across 25 mm boards), `angle-cut.ts:86`, `shape-templates.ts`, `wardrobe-shape.ts:367` (`addStep`), `cabinet-lighting.ts`, `end-panels.ts`, `kitchen-runs.ts:56`, and `structure.ts:53` (`maxSpanMm`) still hardcode `PANEL`. |
| Drawings & Studio | `src/domain/drawings/appliance-setout.ts:21,29`, `construction-details.ts:18,25,35,48,90`, `cutting-list.ts:63`, `piece-front.ts:65`, `src/domain/studio/studio-fit.ts:23,58,117,119,121,122` | `construction-details.ts` fixes `const T = h(PANEL)` at module scope and hardcodes `p.design.materials ? 1.8 : 1.6` on line 90. `cutting-list.ts:63` hardcodes `design.materials ? 1.8 : PLINTH_BOARD` for kitchen run plinth boards. `studio-fit.ts` computes step margins and partition faces from `PANEL`. |
| Sketch | `src/domain/sketch/sketch.ts:85,98,99,111,121,157,158`, `sketch-read.ts:30,33,35,53,88,91`, `sketch-design.ts:60,63,212`, `sketch-panels.ts:38`, `sketch-recognize.ts`, `sketch-fittings.ts:34,36`, `sketch-edits.ts:38`, `sketch-catalog.ts:21`, `sketch-rules.ts:887`, `src/presentation/sketch/sketch-canvas.ts:3`, `sketch-sheet.ts`, `sketch-wiring.ts` | `SKETCH_BOARD = PANEL` is re-exported as `T` in `sketch-panels.ts` and used across every sketch geometry, snapping, fitting, edit, recognition, and canvas function. In `sketchToDesign` (`sketch-design.ts:212`), horizontal split `node.at` is written straight to `EditorDivider.y`, which differs from `dividerBoardRect`'s centre by `(shelf - 1.8) / 2` (0.5 mm drift at 19 mm). `sketch-wiring.ts` opens a blank drawing with no piece board thickness. |
| Application & serialization | `src/application/commands/design-commands.ts:46`, `kitchen-commands.ts:233`, `kitchen-construction.ts:74`, `kitchen-fit-commands.ts:63`, `layout-commands.ts:68`, `section-change-plan.ts:39,41,48,64`, `src/application/projects/image-design-specification.ts:22` | Commands compute bay heights, narrowed kitchen widths, fridge front top, widest unit width, and section split/merge widths using `PANEL` instead of `wardrobePanelThickness(design)`. |
| Presentation: viewport, editor, marketing | `src/presentation/viewport/fitting-renderer.ts:74,81,83,114`, `furniture-parts.ts:48,53,75,83,89`, `kitchen-fitting-renderer.ts:36,45,135,136,149,154,215`, `kitchen-run-renderer.ts:56,57,72,99`, `camera-focus.ts:32,36`, `movement-overlays.js:123,151`, dead imports in `cabinet-renderer.js:19`, `camera-controller.js:3`, `item-dimensions.js:5`; `src/presentation/editor/accordion-gestures.ts:45`, `add-suggestions.js:2,20,24`, `editor-gestures.js:77,80,83`, `inspector-panels.js:20`, `inspector-presenter.js:117`, `interior-smart-guides.ts:14,67,73`, `item-actions.js:64`, `item-resize.js:97`, `kitchen-art.ts:32`, `kitchen-suggestions.ts:32`, `planner-presenter.js:31,38,42`, `shape-handle-editing.ts:46`; `src/presentation/marketing/home-figures.ts:36,79` | `fitting-renderer.ts:74` hardcodes `shelfThickness: design.materials ? PANEL : 1.6`, does not pass `drawerBoxWallThickness(design)` to kitchen `drawerBox` (`furniture-parts.ts:75`) or wardrobe `drawerMechanism` (`fitting-renderer.ts:114`), and passes `PANEL` for kitchen outer walls/ceiling. `kitchen-run-renderer.ts:99` omits `wardrobePanelThickness(u.state)` from its `sync()` cache key and does not pass plinth board thickness to `spanSlab`. `add-suggestions.js` aliases `PANEL as T, PLINTH as PL`. |
| Architecture guard | `scripts/architecture/constant-uses.mjs` | Skips `ImportDeclaration` without recording aliased local bindings (`import { PANEL as T }`), so `dividers.js`, `divider-align.ts`, `divider-commands.ts`, and `add-suggestions.js` had zero recorded `PANEL` uses. |

## Decisions

### 1. Default board stock constant and horizontal-divider ordinate datum

- **`src/domain/make/board-stock.ts`:** replace `export const DEFAULT_BOARD_MM = Math.round(PANEL * 10);` with `export const DEFAULT_BOARD_MM = 18;` and remove the `PANEL` import. Add `"DEFAULT_BOARD_MM": { "reason": { "parameter": "carcassThickness" } }` under `"src/domain/make/board-stock.ts"` in `scripts/fixed-constants.json`.
- **Horizontal-divider datum helpers in `src/domain/make/board-values.ts` (re-exported by `src/domain/wardrobe/carcass.ts`):**
  ```ts
  const HORIZONTAL_DIVIDER_DATUM_CM = DEFAULT_BOARD_MM / 20; // 0.9 cm: saved EditorDivider.y = underside + 0.9
  export const horizontalDividerUnderside = (y: number): number => y - HORIZONTAL_DIVIDER_DATUM_CM;
  export const horizontalDividerOrdinate = (y0: number): number => y0 + HORIZONTAL_DIVIDER_DATUM_CM;
  export const horizontalDividerCenterOffset = (thicknessCm: number): number =>
    thicknessCm / 2 - HORIZONTAL_DIVIDER_DATUM_CM;
  ```
  Use these pure helpers in `carcass.ts:38` (`dividerBoardRect`), `dividers.js`, `accordion-shelves.ts`, `divider-align.ts`, `divider-commands.ts`, `editor-mapper.ts:67,97`, and `project-codec.ts:239`.
  - In `editor-mapper.ts:97` (`projectToScene` fallback when `d.editorDivider` is absent), always use `y: horizontalDividerOrdinate(d.y)` (`d.y + 0.9`) — the exact inverse of `sceneToProject` (`d.y - 0.9`) and `dividerBoardRect` (`part.y - 0.9`). This fixes the 0.5 mm reload drift on 19 mm stock-backed pieces that have canonical dividers without `editorDivider`.
- **`src/domain/wardrobe/carcass.ts`:** set `export const INTERIOR_FLOOR = interiorFloorOf({});` (preserving `millwork-precision.test.ts` with no `PANEL` or `PLINTH` token), and change default `thickness = DEFAULT_BOARD_MM / 10` on `innerFront` and `besideInnerFrontDepth`.

### 2. Core domain geometry, shapes, doors, kitchen, and engine

- **`shared-board-spans.ts`:** default `thickness = DEFAULT_BOARD_MM / 10` on `fittingBoardSpans`, `drawerStackSides`, and `fittingPanels`; on line 131 use `q.x1 - q.x0 > thickness + .01`.
- **`sliding-access.ts`:** read `const stock = wardrobePanelThickness(design)` and use `stock` on lines 94, 99, 113.
- **`door-groups.ts` and callers (`door-layout.ts`, `door-plans.ts`, `door-shaping.ts`):** replace module-level `const ACROSS = PANEL + 1` with an optional parameter `across = DEFAULT_BOARD_MM / 10 + 1` on `neighbourOpening` and `groupOpenings`. Callers that have `design` pass `Math.max(wardrobePanelThickness(design), wardrobeShelfThickness(design)) + 1` (and when a divider has a per-part `thicknessMm`, include `Math.max(...design.dividers.map(d => wardrobeDividerThickness(design, d)))`) so joined doors keep working across 19 mm and 25 mm boards.
- **`drawer-mechanism.ts`:** default `thickness = DEFAULT_BOARD_MM / 10`.
- **Shapes (`wardrobe-shape.ts`, `shape-templates.ts`, `angle-cut.ts`):**
  - Default `thickness = DEFAULT_BOARD_MM / 10` on `shapeBoards`, `ceilingPieces`, `shapeProblems`, `sectionCeiling`, `addStep` (line 367: `2 * MIN_SEGMENT + 2 * thickness`), `cutBoardLengths` (line 86: `bottom + thickness`), `weightsFor(w, cuts, thickness = DEFAULT_BOARD_MM / 10)`, and `SHAPE_TEMPLATES[k].create({ w, h, maxN, thickness = DEFAULT_BOARD_MM / 10 })`.
  - Pass `wardrobePanelThickness(design)` from callers (`shape-commands.ts`, `sizing-commands.ts`, `studio-fit.ts`, `cabinet-boards.ts`, etc.). In `shape-templates.ts:39`, pass `{ w, n, wt: Array(n).fill(100), construction: { panelThicknessMm: Math.round(thickness * 10) } }` (or a `thickness` parameter on `partitionPositions`) so stepped partition positions match `thickness`.
- **Kitchen (`cabinet-lighting.ts`, `end-panels.ts`, `kitchen-runs.ts`, `kitchen-fronts.ts`, `installation-parts.ts`):**
  - `cabinet-lighting.ts`: read `const stock = wardrobePanelThickness(d)`.
  - `end-panels.ts` and `kitchen-runs.ts:56`: when `endPanelSides` enables a side without an explicit `leftPanelThickness` / `rightPanelThickness` / `endPanelThickness`, fall back to `wardrobePanelThickness(d)` instead of `PANEL` (so a 19 mm kitchen unit's default end panel matches its 19 mm carcass; public 18 mm units stay 18 mm).
  - `kitchen-fronts.ts:34`: default `panel = DEFAULT_BOARD_MM / 10`.
  - `installation-parts.ts:27`: `kitchenFrontThickness` keeps its 18 mm fallback as `DEFAULT_BOARD_MM / 10` (front thickness parameter belongs to B13).
- **Engine (`src/domain/engine/physics/structure.ts`):** pass `boardThicknessMm = carcassThicknessMm(make.piece.design)` from `fittingChecks(make, contents)` into `maxSpanMm(entry, boardThicknessMm)`. When `span` is a thickness map, resolve the thickest listed entry `<= boardThicknessMm` (matching `shelfSpanFor`) before falling back to `Math.max(...Object.values(span))`.

### 3. Drawings and Studio

- **`appliance-setout.ts` & `piece-front.ts`:** read `const stock = wardrobePanelThickness(p.design)` (or `d`).
- **`cutting-list.ts:63`:** introduce one helper (e.g. `plinthBoardThickness(design)` in `cutting-list.ts` or shared with `construction-details.ts`):
  ```ts
  const plinthBoardThickness = (d: PanelStockDesign) =>
    d.materials || savedCarcassThicknessMm(d) !== undefined ? wardrobePanelThickness(d) : PLINTH_BOARD;
  ```
  Legacy unconfigured kitchens stay 16 mm (`PLINTH_BOARD`); configured 18 mm kitchens stay 18 mm; 19 mm kitchens cut 19 mm plinth boards.
- **`construction-details.ts`:** remove module-level `const T = h(PANEL)`. Pass `boardThickness` (and `shelfThickness` for D4) into `frontsAtJoint`, `plinthAndBase`, `worktopEdge`, `shelfAndDoor`, and `backPanel`. In `constructionDetails(pieces)`, read `wardrobePanelThickness(p.design)` (and `wardrobeShelfThickness(p.design)` for D4, `plinthBoardThickness(p.design)` for D2) and include board thickness in each deduplication key so mixed-thickness rooms emit one detail per distinct thickness and 19 mm studios show 19 mm dimensions in D1–D5.
- **`studio-fit.ts`:** accept `thickness = DEFAULT_BOARD_MM / 10` on `fitCeilingProfile` (and internal helpers `END = 2 * thickness + MIN_SEGMENT`, `ceilingPartitions`), passing `thickness` to `weightsFor` and `shapeProblems`. Pass `wardrobePanelThickness(design)` from callers.

### 4. Sketch at any board thickness

- Replace `export const SKETCH_BOARD = PANEL` in `src/domain/sketch/sketch.ts` with `export const SKETCH_BOARD = DEFAULT_BOARD_MM / 10` as the default fallback, and thread `thickness = SKETCH_BOARD` (carcass panel thickness, cm) and where horizontal dividers/shelves apply `shelfThickness = thickness` through:
  - `sketchInterior(s, thickness = SKETCH_BOARD)`, `interiorRect(s, thickness = SKETCH_BOARD)`, `splitRect(r, axis, at, thickness = SKETCH_BOARD)`, `layoutSketch(s, thickness = SKETCH_BOARD, shelfThickness = thickness)`, `sketchBays(s, thickness = SKETCH_BOARD)`, `keptReach(cell, thickness = SKETCH_BOARD, shelfThickness = thickness)`.
  - `sketch-fittings.ts`: `spaceItems` reads `wardrobeShelfThickness(design)` for evenly spaced shelves (`gap = Math.floor((h - n * shelf) * 10 / (n + 1)) / 10`).
  - `sketch-rules.ts`: `fillRange(fill, h, shelfThickness = SKETCH_BOARD)` and `sketchProblems(s, design, leaves)` pass `wardrobePanelThickness(design)` and `wardrobeShelfThickness(design)`.
  - `sketch-edits.ts`: `resizeFrame(s, size, thickness = SKETCH_BOARD, shelfThickness = thickness)`.
  - `sketch-design.ts` (`sketchToDesign`): read `const panel = wardrobePanelThickness(base), shelf = wardrobeShelfThickness(base)`. Use `panel` for `sketchBays`, `sketchInterior`, `hangFronts` (`floor = sketchInterior(s, panel).floor + panel`, `(opening.x0 + opening.x1) / 2 - panel`). For horizontal split dividers (`sketch-design.ts:212`), store `y: mm(horizontalDividerOrdinate(node.at - shelf / 2))` so `dividerBoardRect` places the divider at `[node.at - shelf / 2, node.at + shelf / 2]` — matching `splitRect`'s upper and lower cell boundaries with zero 0.5 mm drift at 19 mm.
  - `sketch-read.ts` (`designToSketch`): read `const panel = wardrobePanelThickness(design), shelf = wardrobeShelfThickness(design)`. Use `panel` for bay origins and `readFronts`. In `readBay`, compute `const r = dividerBoardRect(design, d)` so horizontal splits recover `at = mm((r.y0 + r.y1) / 2)`, `ra.y1 = r.y0`, `rb.y0 = r.y1`, and vertical splits recover `at = mm(d.x!)`, `ra.x1 = r.x0`, `rb.x0 = r.x1`.
  - `sketch-panels.ts`, `sketch-recognize.ts`, `sketch-canvas.ts`, `sketch-sheet.ts`, `sketch-wiring.ts`: add optional `boardThickness?: number` on `SketchDrawing` (defaulting to `SKETCH_BOARD`), read `const boardOf = (d: Pick<SketchDrawing, 'boardThickness'>) => d.boardThickness ?? SKETCH_BOARD` in `sketch-panels.ts`, `sketch-recognize.ts`, and `sketch-canvas.ts` (replacing hardcoded `T`), and pass `boardThickness` in `drawingFromSketch(sketch, boardThickness)` and `emptyDrawing(d, boardThickness)`. In `sketch-wiring.ts`, `openNew()` passes `wardrobePanelThickness(stampNewPiece(createInitialDesign()).design)` and `openRedraw()` passes `wardrobePanelThickness(active().state)`. Preserve `SKETCH_CATALOG` templates at default `SKETCH_BOARD` (and rescale/adapt to `drawing.boardThickness` when dropped on a 19 mm sheet if needed so all catalog templates remain valid in a 19 mm studio).

### 5. Application commands, mapper, image spec, and serialization

- Replace every `PANEL` (and `PANEL as T`) in `accordion-shelves.ts`, `divider-align.ts`, `divider-commands.ts`, `design-commands.ts`, `kitchen-commands.ts`, `kitchen-construction.ts` (also pass `stock` as the `panel` argument to `kitchenFrontRect`), `kitchen-fit-commands.ts`, `layout-commands.ts`, and `section-change-plan.ts` with `wardrobePanelThickness(design)` or the horizontal-divider datum helpers.
- `image-design-specification.ts:22`: use `panelThickness: scene.wardrobes[0] ? wardrobePanelThickness(scene.wardrobes[0].state) : DEFAULT_BOARD_MM / 10`.
- `project-codec.ts:239`: use `horizontalDividerUnderside(hint.y!)` and remove the `PANEL` import.

### 6. Presentation: viewport, editor, and marketing

- **`fitting-renderer.ts`:**
  - Line 74: pass `shelfThickness: wardrobeShelfThickness(design)`, `panelThickness: wardrobePanelThickness(design)`, and `drawerThickness: drawerBoxWallThickness(design)` to `createKitchenFittingRenderer`.
  - Line 81 & 83: use `const stock = wardrobePanelThickness(design)` for `ceiling = h - stock` and `{ left: -design.w / 2 + stock, right: design.w / 2 - stock }`.
  - Line 114: pass `thickness: drawerBoxWallThickness(design, frontStock)` into `drawerMechanism(...)` so 3D wardrobe drawer boxes match Make's `drawer-box.ts`.
- **`furniture-parts.ts`:** accept `frontThickness = DEFAULT_BOARD_MM / 10` and `drawerThickness = DEFAULT_BOARD_MM / 10` in `createFrontParts`; pass `thickness: drawerThickness` to `drawerMechanism` on line 75; accept `plinthThickness = DEFAULT_BOARD_MM / 10` in `spanSlab` (lines 83, 89).
- **`kitchen-fitting-renderer.ts`:** accept `panelThickness = DEFAULT_BOARD_MM / 10` and `drawerThickness = DEFAULT_BOARD_MM / 10`; pass `panelThickness` to `kitchenFrontRect` and `drawerThickness` to `createFrontParts`; define `const frontThickness = materials.front.userData.panelThickness ?? DEFAULT_BOARD_MM / 10` and use it on lines 36, 45, 135, 136, 149, 154, 215.
- **`kitchen-run-renderer.ts`:** `sectionCentres` uses `const stock = wardrobePanelThickness(state)`; `spanSlab` receives `first ? wardrobePanelThickness(first.state) : DEFAULT_BOARD_MM / 10`; include `wardrobePanelThickness(u.state)` in `sync()`'s cache key `size` so changing a kitchen unit's board stock rebuilds its plinth and worktop cutouts.
- **`camera-focus.ts` & `movement-overlays.js`:** use `wardrobePanelThickness(state)`. Remove dead `PANEL` imports from `cabinet-renderer.js`, `camera-controller.js`, and `item-dimensions.js`.
- **Editor & marketing:** replace `PANEL` with `wardrobePanelThickness(state)` in `accordion-gestures.ts`, `editor-gestures.js`, `inspector-panels.js`, `inspector-presenter.js`, `interior-smart-guides.ts` (line 73: `boardAlignTargets(bays, d.i, index, wardrobeDividerThickness(state, d))`), `item-actions.js`, `item-resize.js`, `kitchen-suggestions.ts`, and `shape-handle-editing.ts`. In `add-suggestions.js`, replace `PL + T` with `interiorFloorOf(design)` and `(w - T) / 2` with `(w - wardrobePanelThickness(design)) / 2`, removing both `PANEL as T` and `PLINTH as PL`. In `planner-presenter.js`, use `interiorFloorOf(state)` (lines 31, 42) and `dividerBoardRect(state, d)` (line 38). In `kitchen-art.ts:32`, use `DEFAULT_BOARD_MM / 10`. In `home-figures.ts`, use `DEFAULT_BOARD_MM` in `FIGURE_FACTS` and `mmOf(wardrobePanelThickness(piece.design))` in `elevationSvg`.

### 7. Guard tightening and ratchet cleanup

- **`scripts/architecture/constant-uses.mjs`:** record aliased named imports (`import { PANEL as T }` → local identifier `T` counts as a use of `PANEL` when not shadowed in an inner scope, matching how `constantUseLines` already counts identifier tokens). Add a regression test in `tests/architecture/configurability.test.ts` verifying `import { PANEL as T } from './catalog'; const x = T;` is flagged as a `PANEL` use. (In `wardrobe-planner.js`, `CATALOG_PANEL` only appears on line 14 alongside `PANEL`, so its ratchet count stays `7`.)
- **`scripts/architecture-baseline.json`:** remove every `PANEL` entry outside `src/domain/planner/*` and `src/domain/wardrobe/catalog.js` (and remove `PLINTH` entries that drop to zero, such as `planner-presenter.js` if applicable). Never increase any baseline number.

## Work, in ordered commits

Keep each commit green and reviewable on its own (one commit per layer):

**(a) Board-stock datum helpers and core domain geometry.** Update `board-stock.ts`, `fixed-constants.json`, `board-values.ts`, `carcass.ts`, `shared-board-spans.ts`, `dividers.js`, `sliding-access.ts`, `door-groups.ts` (+ callers), `drawer-mechanism.ts`, `shape/*`, `kitchen/*`, and `engine/physics/structure.ts`. Reduce their `PANEL` ratchet entries.

**(b) Drawings, Sketch, and Studio.** Update `drawings/*` (`appliance-setout.ts`, `construction-details.ts`, `cutting-list.ts`, `piece-front.ts`), `studio-fit.ts`, and `domain/sketch/*` + `presentation/sketch/*` (including the `EditorDivider.y` datum conversion). Reduce their `PANEL` ratchet entries.

**(c) Application commands, mapper, image spec, and serialization.** Update `application/commands/*`, `editor-mapper.ts`, `image-design-specification.ts`, and `project-codec.ts`. Reduce their `PANEL` ratchet entries.

**(d) Presentation (viewport, editor, marketing), guard tightening, tests, and docs.** Update `presentation/viewport/*`, `presentation/editor/*`, and `presentation/marketing/home-figures.ts`; tighten `constant-uses.mjs` for aliased imports; remove all remaining non-planner `PANEL` entries from `scripts/architecture-baseline.json`; add `tests/architecture/board-thickness-everywhere.test.ts`; update `docs/business-studios.md` and the B09 *As built* note in `docs/multi-tenant-tasks.md`.

## Acceptance criteria

- [ ] `scripts/architecture-baseline.json` has zero `PANEL` entries outside `src/domain/planner/*` and `src/domain/wardrobe/catalog.js`; `constant-uses.mjs` flags aliased imports (`import { PANEL as T }`) and is covered by `configurability.test.ts`; `npm run check:boundaries` and `npm run check:architecture` pass; `src/app/worker.ts` still does not reach `src/domain/catalog/active-catalog.ts`.
- [ ] **19 mm drawings & Make:** On a 19 mm stock-backed wardrobe and kitchen base unit (e.g. `b:joinery:oak-19` / `panelThicknessMm: 19`), `cuttingList` reports 19 mm carcass boards and 19 mm kitchen plinth boards, `cutLayout` groups 19 mm sheets, `constructionDetails` draws 19 mm in D1–D5, `applianceAllocations` and `pieceFront` use 19 mm sides/partitions, and `makePlacedPiece` + `verifyPiece` pass with zero findings and 19 mm hole/joint positions.
- [ ] **19 mm Sketch round-trip:** Drawing or redrawing a 120 cm two-bay wardrobe with a horizontal split and fittings at 19 mm produces 19 mm carcass/shelf boards (`571.5` mm or whole-mm bay widths summing with 3 × 19 mm = 57 mm to 1200 mm), `sketchToDesign` → `designToSketch` round-trips with zero 0.5 mm horizontal-divider drift, and `verifyPiece` passes.
- [ ] **19 mm 3D viewport agrees with Make:** A headless Three.js test compares the 3D board boxes built by `renderCabinetFrame` + `createFittingRenderer` (and kitchen `createKitchenFittingRenderer` + `drawerBox` + `spanSlab`) against `pieceBoards` and Make's drawer box at 19 mm (carcass sides, partitions, top, base, shelves, drawer box walls, plinth) within 0.05 cm.
- [ ] **19 mm commands & interactions:** Section split/merge (`section-change-plan.ts`), `accordion-shelves.ts`, `divider-commands.ts`, `studio-fit.ts`, `sliding-access.ts`, and `door-groups.ts` (including a joined door across a 25 mm divider) all use resolved board thicknesses; canonical reload without `editorDivider` preserves a 19 mm horizontal divider's underside with 0 mm drift.
- [ ] **Public app unchanged:** Goldens, baseline hashes (`editor-baseline.json`), buildability, assembly-plan, engine, and legacy 16 mm kitchen shelf/plinth tests pass without re-recording; `scripts/check-add-item-flow.cjs` passes and a Playwright screenshot at 19 mm (`joinery` host or 19 mm piece) visually confirms aligned 3D boards and dimensions.

## Verify

Add `tests/architecture/board-thickness-everywhere.test.ts` (keep any test that installs a business catalog in its own file, e.g. `tests/architecture/board-thickness-everywhere-joinery.test.ts`, since `installCatalog` is once per process).

```sh
node --import tsx --test tests/architecture/{board-thickness-everywhere,configurability,parameter-board-thickness,technical-drawings,make,sketch,sketch-drawing,sketch-fittings,buildability,assembly-plan,door-geometry,door-styles-3d,drawer-mechanism,kitchen,kitchen-runs,golden,engine}.test.ts
npm run check
```

Also run the editor browser checks (use `/opt/node-tools/node_modules/playwright` in cloud sessions):
- `scripts/check-add-item-flow.cjs` (and `scripts/check-businesses.cjs` to confirm `joinery` at 19 mm in the browser, plus a Playwright screenshot at 19 mm).

## Report

Give the exact tested commit SHA, the test and check commands run (including Playwright verification and screenshot notes), any deviations from this handoff, and the remaining `PANEL` entries in `scripts/architecture-baseline.json` (confirming only `src/domain/planner/*` and `src/domain/wardrobe/catalog.js` remain).
