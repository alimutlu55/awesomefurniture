# Handoff B52 · Worktop overhang, and sinks and hobs on the worktop they stand on

## Context in three sentences

How far a kitchen worktop stands out past the carcass front is one fixed value today, `WORKTOP.overhang` (2 cm,
`kitchen-units.ts:63`), read in eight places: the run's worktop, the corner returns, the plan, the unit drawing, the
D3 detail and the 3D sink and hob. B52 makes it a **business value** stamped on each new kitchen unit, read through one
function, so a stone-worktop studio can set 30 mm and see it in 3D, plan and drawings. It also fixes a bug found while
writing B51: a sink or hob is added at its registry height, 90 cm, so on a run raised by a business plinth (B11) or
starting height (B51) it floats beside the run instead of standing on the worktop.

This task was split (decided by the orchestrator, 2026-12-10): the end panels' thickness and the vent grille went to
**B54**, after B52. See the plan.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): D3, D5, D10 and D13, **Rules for every task**, then **B52** and **B54**, and
   the *As built* notes of B11, B14 and B51.
3. [B14](B14-interior-rail-cargo-kitchen-shelves.md): the model for a whole-mm value on `Construction` with no editor
   field (`make/interior-parameters.ts`, `kitchen/kitchen-shelves.ts`).
4. [Adding a parameter](../adding-a-parameter.md), [Business studios](../business-studios.md),
   [Furniture](../furniture.md), [Technical drawings](../technical-drawings.md).

## Branch

Start from `feature/business-studios` at `04c7c55b` or later. Name the branch `claude/biz-B52-worktop-overhang` and open
the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 04c7c55b HEAD && echo ok
npm run check:architecture   # passes: 923 files, 82 older entries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/business-profile.test.ts tests/architecture/kitchen.test.ts tests/architecture/kitchen-runs.test.ts \
  tests/architecture/kitchen-registries.test.ts tests/architecture/room-pieces.test.ts \
  tests/architecture/technical-drawings.test.ts tests/architecture/professional-drawings.test.ts \
  tests/architecture/stamp-kitchen-studio.test.ts      # 134 pass
```

## Scope and compatibility

In scope:
- **`worktopOverhang`**: one whole-mm parameter, business and piece level, no editor field, saved in
  `design.construction.worktopOverhangMm`, stamped on each new kitchen unit that carries a worktop. Every reader of
  `WORKTOP.overhang` reads it through one function.
- **One worktop thickness fallback**: `worktopThickness`'s literal `4` (`configured-materials.ts:117`) reads
  `WORKTOP.thickness`.
- **Sinks and hobs stand on the worktop under them**, when added, duplicated and moved.
- The `planned: B52` entry in `scripts/fixed-constants.json` is gone.

Out of scope:
- **End panels and the vent grille**: **B54**.
- **A Size field for the overhang**: none, as for B14's values (a business sets it; B42's admin will show it).
- **A sink or hob following the worktop afterwards**: when the run under it later changes height (a plinth edit), the
  sink keeps its height until it is moved. Write it in Known limits.
- **The Add cards** (`kitchen-art.ts`) keep drawing the registry worktop.

What must not change: the public app. With no business value every unit's overhang is 2 cm, every run, plan, drawing,
detail and 3D view is as today, and golden, buildability, the baseline hashes, B07's table and the saved-file hash pass
(a refreshed hash or table needs a stated reason in the PR). A saved project with no `worktopOverhangMm` loads as 2 cm.

## What exists today (verified at `04c7c55b`)

- **The constant**: `WORKTOP = { thickness: 4, overhang: 2 }` (`kitchen/kitchen-units.ts:63`, a file with no imports).
  `scripts/fixed-constants.json:46-52` lists it as `planned: B52`.
- **Readers of `WORKTOP.overhang`**:
  - `kitchen/kitchen-runs.ts:104`: the worktop span's depth is the run's depth plus `WORKTOP.overhang`. The join test on
    line 102 splits a run where units differ in height, worktop decor or `worktopThickness`.
  - `kitchen/corner-widths.ts:48`: a return's allowance is `RUN_TOLERANCE + overhang` for a unit with a worktop.
  - `kitchen/corner-widths.ts:123`: a join's reach is `RUN_TOLERANCE + WORKTOP.overhang`, for any unit `other`.
  - `drawings/plan-dimensions.ts:52`: `top = deepest + WORKTOP.overhang` when **any** floor piece on the wall has a
    worktop. `deepest` (line 33) is the deepest floor piece, worktop or not.
  - `drawings/plan-dimensions.ts:82`: an end piece's dimension stops at `endDepth + WORKTOP.overhang`.
  - `drawings/construction-details.ts:57`: D3 draws the overhang (`worktopEdge`, line 55). Its call (line 117) takes
    one tuple per distinct `[worktop thickness, front thickness, board, reveal]` (lines 108-111).
  - `drawings/unit-detail.ts:199-200`: the unit section's worktop rectangle and its depth stop.
  - `presentation/viewport/kitchen-run-renderer.ts:88`: a sink or hob fitting inside a unit is set `overhang / 2`
    forward.
- **Thickness**: `worktopThickness(design)` (`materials/configured-materials.ts:116-117`) falls back to the decor's
  thickness, else a literal `4`. `kitchen-art.ts:30,37,62` reads `WORKTOP.thickness` for the card pictures.
- **The B14 pattern**: whole-mm fields on `Construction` (`make/make-construction.ts:18-61`) with their ranges in
  `*_CONSTRUCTION_MM` objects gathered in `MM_RANGES` (line 104), which `constructionOf` checks. The codec lists each
  field (`project-codec.ts:150-170`, `construction('…')`). A parameter's `saved`/`assign` use
  `savedField`/`saveField` (`interior-parameters.ts:16-22`).
- **`WORKTOP_THICKNESS`** (`kitchen/kitchen-parameters.ts:144-152`): business and piece level, `appliesTo` a cabinet
  (not a sink or hob) whose unit has a worktop. `KITCHEN_PARAMETERS` (line 184) lists the kitchen parameters in the
  Size panel's order.
- **Sinks and hobs**: units `sink-top` and `hob-top` (`kitchen-units.ts:46-49`), `elevation: 90` (the top of an 86 cm
  unit's 4 cm worktop), mobility `on-worktop` (`pieces/piece-kinds.ts:10-13`), class `WorktopPiece`
  (`pieces/cabinet-piece.ts:128`), which moves as a floor piece (`floor-piece.ts:60`: `aim`, then `resolveMove`).
  `addKitchenUnit` (`kitchen-commands.ts:99-131`) poses a new one at `start.elevation` (90) and places it through
  `placeNearKitchenRun` (`pieces/kitchen-placement.ts`), which since B51 keeps the pose's `y`.
- **The bug, measured** (probe at `04c7c55b`): a drawer unit, then a sink and a hob added with it selected.
  - Public: the run is 86 high plus 4 of worktop; the sink lands at `{ x: 0, y: 90 }`, on the worktop over the unit.
  - Joinery (base units 92 high on a 12 cm plinth, worktop top 96): the sink lands at `{ x: 85, y: 90 }` and the hob
    at `{ x: 155, y: 90 }`. Stacked over the unit they would sit inside the worktop slab (92–96), which the worktop
    solid forbids, so they are put beside the run, floating 90 cm up.
- **Today's spans**: a drawer unit and a base unit side by side give a worktop span 120 long, **60 deep** (58 + 2), at
  86, 4 thick, and a plinth 120 × 52 × 8.

## Decisions

### 1. `worktopOverhang`: a whole-mm business value on `Construction`

- **Saved:** add `worktopOverhangMm` to `Construction` (`make-construction.ts`), with
  `KITCHEN_CONSTRUCTION_MM = { worktopOverhangMm: { min: 0, max: 60, step: 1 } }` gathered into `MM_RANGES`. 0 is a
  flush worktop; 60 mm is a deep stone edge (decided by the orchestrator: a breakfast bar is a separate top, not an
  overhang). Add it to the codec beside `kitchenShelfSideGapMm`.
- **The parameter** `WORKTOP_OVERHANG` in `kitchen/kitchen-parameters.ts`, listed in `KITCHEN_PARAMETERS` right after
  `WORKTOP_THICKNESS`:
  ```ts
  key: 'worktopOverhang', unit: 'mm', platform: KITCHEN_CONSTRUCTION_MM.worktopOverhangMm, levels: ['business', 'piece'],
  group: 'kitchen', label: 'Worktop overhang', field: false,
  saved / assign: the construction field, only where it applies,
  fallback: () => WORKTOP.overhang * 10,
  appliesTo: the same rule as WORKTOP_THICKNESS (a cabinet, not a sink or hob, whose unit has a worktop)
  ```
  Share `WORKTOP_THICKNESS`'s `appliesTo` as one named predicate; do not write it twice. The saved/assign helpers are
  B14's: if they stay private to `interior-parameters.ts`, move them to one shared place first (a move commit) rather
  than copying them.
- **The reader:** `worktopOverhangOf(design)` (cm) in a new leaf `kitchen/worktop-values.ts`:
  `design.construction?.worktopOverhangMm` / 10, else `WORKTOP.overhang`. Import only types and `kitchen-units.ts`
  there, so every reader below can use it without a cycle (`kitchen-runs.ts` and `corner-widths.ts` sit under
  `kitchen-parameters.ts`). Nothing else reads `WORKTOP.overhang`.
- **`scripts/fixed-constants.json`:** `WORKTOP`'s reason becomes `{ "parameter": "worktopOverhang" }`, with a note that
  its thickness is `worktopThickness`'s fallback.

### 2. Every reader reads the unit's own overhang

| Place | Today | B52 |
|---|---|---|
| `kitchen-runs.ts:102` (join) | height, decor, thickness | also equal `worktopOverhangOf`: units that differ split the run, as unequal thicknesses do |
| `kitchen-runs.ts:104` (depth) | `+ WORKTOP.overhang` | `+ worktopOverhangOf(run[0].state)` (all equal after the join) |
| `corner-widths.ts:48` | `WORKTOP.overhang` | `worktopOverhangOf(box.state)` |
| `corner-widths.ts:123` | `WORKTOP.overhang` | `worktopOverhangOf(other.state)` (a wall unit falls back to 2, as today) |
| `plan-dimensions.ts:52` | `deepest + WORKTOP.overhang` if any worktop piece | `deepest +` the largest `worktopOverhangOf` of the worktop pieces, if any. **Not** the deepest worktop piece's own front: a 60 cm tall unit beside 58 cm base units keeps today's `deepest + 2` |
| `plan-dimensions.ts:82` | `endDepth + WORKTOP.overhang` | `endDepth + worktopOverhangOf(endPiece.design)` |
| `construction-details.ts:108-117` (D3) | `WORKTOP.overhang` | add the overhang to the tuple, pass it to `worktopEdge`; the title names it only when the kitchens use more than one, as `revealNote` does |
| `unit-detail.ts:199-200` | `d.d + WORKTOP.overhang` | `d.d + worktopOverhangOf(d)` |
| `kitchen-run-renderer.ts:88` | `WORKTOP.overhang / 2` | `worktopOverhangOf(unit.state) / 2` |

`worktopThickness`'s literal fallback becomes `WORKTOP.thickness` (`configured-materials.ts:117`; `kitchen-units.ts`
has no imports, so no cycle). `kitchen-art.ts` keeps `WORKTOP.thickness`.

### 3. One way to seat a sink or hob

Add `worktopTopAt(poses, point)` to `kitchen/worktop-solids.ts`: the top (`y + height`) of the highest worktop span
from `kitchenSpans(poses)` whose footprint contains `point` (`{ x, z }`, the fixture's centre; the span's footprint is
`length` along its angle and `depth` across it, centred on `x, z`), or `undefined` when none does.

- **Adding and duplicating:** in `placeNearKitchenRun`, a cabinet whose unit's mobility is `on-worktop`
  (`kitchenMobility`) takes, at each candidate pose, `y = worktopTopAt(room.cabinets, pose) ?? y` before `fits` is
  asked. A new sink over a 92 cm joinery unit then stands at 96 over the unit.
- **Moving:** `WorktopPiece` seats its aimed pose the same way, through the piece hooks (override `aim` and seat the
  returned pose), never by writing its own `move` (`piece.ts:7`). Off any worktop it keeps its `y`.
- No other code sets a sink's or hob's height. The registry `elevation` (90) stays the height of one added with no
  worktop under it.

### 4. The sample studio

`joinery.json` sets `worktopOverhang { kitchen: 30 }`. Update its README line.

## Work, in ordered commits

1. (If needed) move B14's construction-field helpers to one shared place. A move only.
2. `worktopOverhangMm`, `KITCHEN_CONSTRUCTION_MM`, the codec, `worktop-values.ts`, `WORKTOP_OVERHANG`, the
   fixed-constants entry, and the `WORKTOP.thickness` fallback.
3. The readers in decision 2.
4. `worktopTopAt`, `placeNearKitchenRun` and `WorktopPiece`.
5. Joinery, tests and docs: `business-studios.md`, `furniture.md` (Known limits: a sink does not follow a later height
   change), `technical-drawings.md` if it names the 2 cm, `adding-a-parameter.md` if its list of kitchen values needs it,
   the plan's B52 *As built*.

## Acceptance criteria

- **Inline profile `worktopOverhang { kitchen: 30 }`** (a new test file, one catalog per file):
  - a new drawer unit has `construction.worktopOverhangMm` 30; a sink-top or hob-top unit has none;
  - a drawer unit and a base unit side by side give a worktop span 120 long and **61 deep** (58 + 3);
  - the unit detail's worktop depth stop is at 61; D3 draws a 30 mm overhang; the plan's front chain stops at the
    deepest front + 3;
  - a sink fitting inside a sink unit is set 1.5 forward in 3D (assert the value the renderer reads, not pixels).
- **Mixed runs:** a 2 cm unit and a 3 cm unit side by side are two worktop spans (60 and 61 deep); two 3 cm units are one.
- **A saved project** with a unit carrying `worktopOverhangMm: 25` saves and loads it; one with none reads 2 cm.
- **Joinery installed** (its own file): a drawer unit's worktop top is 96. A sink added with it selected stands at
  `y` 96 over the unit (`x` 0), and a hob likewise; moving the sink along the run keeps it at 96; moving it off the
  worktop keeps its last height. The run's worktop is 61 deep.
- **Public, in a test:** the spans above are 120 × 60 at 86; a sink added over a drawer unit stands at 90; the plan,
  unit detail and D3 give today's numbers (the existing drawing tests pass unchanged).
- **Guards:** `PARAMETERS` grows by one; `planned:B52` is gone; `check:architecture` (no number raised),
  `check:boundaries`; no runtime cycle through `parameters.ts` (an esbuild metafile probe, as in B51's PR); the Worker
  graph (`src/app/worker.ts`) does not reach `active-catalog.ts`; no `activeCatalog()` added in `src/application`.

## Tests to run and what to report

- Typecheck, `typecheck:editor`, `check:architecture`, `check:boundaries`.
- The base-check list above, plus your new files, `golden.test.ts`, `buildability.test.ts`, `installation-precision`,
  `millwork-precision`, `appliance-drawings`, `corner-joints` (they read the overhang).
- In the PR: each criterion with its evidence, the tests changed beyond key lists and why, and what was not verified
  (no browser run is needed: no markup changes).
