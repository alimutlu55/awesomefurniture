# Handoff B15 · Unit size limits

## Context in three sentences

How wide, tall and deep a wardrobe or a kitchen unit may be is fixed today: `wardrobe-module.ts:12` and
`KITCHEN_UNITS[…].sizes` (`kitchen-units.ts:34-53`). Every size control already asks one place,
`furnitureModule(design).sizes(design)`. B15 turns these limits into **parameters generated from the size kinds**
(the wardrobe and each kitchen cabinet unit), saves a piece's limits as one record on `Construction`, and narrows
`sizes(design)` with it, so a business can keep its base units 30–90 cm wide and every control, drag and builder follows.

This task was split (decided by the orchestrator, 2026-12-10): default unit sizes and the wall unit's height went to
**B51**, the worktop overhang, end panels and vent grille to **B52**. See the plan.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): D3, D5, D10 and D13, **Rules for every task**, then **B15**, **B51**, **B52**,
   and the *As built* notes of B14 and B50.
3. [B50](B50-fitting-size-limits.md), the model to copy: parameters generated from registry entries, one record on
   `Construction` in whole mm, a leaf reader that imports no parameter, `atMost` pairs, the B07 table filter.
4. [Adding a parameter](../adding-a-parameter.md), [Business studios](../business-studios.md),
   [Furniture](../furniture.md).

## Branch

Start from `feature/business-studios` at `03e9f4af` or later. Name the branch `claude/biz-B15-unit-size-limits` and open
the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 03e9f4af HEAD && echo ok
npm run check:architecture   # passes: 917 files, 82 older entries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/business-profile.test.ts tests/architecture/stamp-kitchen-studio.test.ts \
  tests/architecture/kitchen.test.ts tests/architecture/kitchen-runs.test.ts      # 93 pass
node --import tsx --test tests/resize-target.test.cjs tests/size-slider-session.test.cjs   # 8 pass
```

## Scope and compatibility

- **The public app does not change.** A piece with no saved record reads exactly today's ranges (the table under
  "What exists today"). Golden tests, editor baseline hashes, buildability, the saved-file hash in `parameters.test.ts`
  and the B07 range table (`tests/fixtures/parameter-limits.json`, no new rows: decision 7) stay as they are.
- **Size kinds** (decided by the orchestrator, 2026-12-10), asked from the registries, never listed by hand:
  - `wardrobe`: a wardrobe piece (`product` wardrobe, **no** `piecePreset`);
  - one per `KITCHEN_UNITS` entry with neither `fixture` nor `installation`: today `base`, `upper`, `tall`, keyed
    `baseUnit`, `upperUnit`, `tallUnit`.

  Left out, and why: **storage pieces** (`piecePreset`: chest, sideboard, TV unit, shoe cabinet) share the wardrobe
  module, so wardrobe limits would bind a 90 cm chest to a wardrobe's heights; they keep today's limits (written into
  B51 for later). **Fillers, end panels, sinks, hobs and wall shelves** are sized to fit what is around them, not chosen
  by a workshop; they keep the entry's sizes.
- **Only limits.** Default sizes of new units, preset sizes, the wall unit's height from the floor (142 cm) are B51's.
  The worktop overhang (`WORKTOP`), end panels and vent grille are B52's. Do not touch them. The orchestrator moved
  `WORKTOP`'s `planned` entry in `scripts/fixed-constants.json` from B15 to B52 in the handoff commit.
- **Limits only narrow.** A saved limit never widens the platform range: the result on each axis is the intersection of
  today's range and the saved one.
- **A cover unit** (`isCoverUnit`, `kitchen-module.ts:11`) keeps its 5 cm minimum width and takes the saved maximum: it
  fills the gap a corner leaves, it is not a unit width the workshop chose.
- **Saved files keep their shape.** One optional field on `Construction`. A file saved before B15 opens and re-saves
  byte for byte.
- **The agent API builds wardrobes only** (CLAUDE.md, Known gaps). Its acceptance here is for wardrobes; kitchen specs
  stay out of scope.

## What exists today, verified at `03e9f4af`

`furnitureModule(d).sizes(d)` for a new piece of each kind (probe at the base):

| Piece | w×h×d | w | h | d |
|---|---|---|---|---|
| Wardrobe (`createInitialDesign`) | 200×230×60 | 20–600 | 180–300 | 15–90 |
| Base unit | 60×86×58 | 15–150 | 70–100 | 30–80 |
| Wall unit (`upper`) | 60×70×35 | 30–150 | 35–130 | 25–70 |
| Tall unit | 60×215×58 | 30–100 | 150–270 | 30–80 |
| Presets with their own size | lift 80×40, microwave 60×48, hood 60×40 (upper); cargo 30, corner 100 (base); cargo-tall 40, fridge-tall h 190 (tall) | as their unit | | |

- **The two modules.**
  - `wardrobe/wardrobe-module.ts:12`: `w [MIN_WARDROBE_WIDTH, MAX_WARDROBE_WIDTH]` (`cabinet-limits.ts:2,4`),
    `h [resizeHeightMinimum(design), MAX_OUTER_HEIGHT]` (`cabinet-size-limits.ts:4-12`: 180, or 60 once the piece is
    below 180 cm or shaped; `wardrobe-shape.ts:35`: 300), `d [MIN_CABINET_DEPTH, MAX_CABINET_DEPTH]` (`cabinet-limits.ts:7,9`).
  - `kitchen/kitchen-module.ts:10-13`: `kitchenUnit(design.unit).sizes`, a cover unit `w: [5, base.w[1]]`.
  - `FurnitureDesign` (`furniture-module.ts:8`) picks `'w'|'h'|'n'|'wt'|'shape'|'product'|'unit'|'piecePreset'`:
    **not** `construction`. Every caller already passes the whole piece:
    `cabinet-piece.ts:61` (`limits()`, used by `setCabinetSize` `cabinet-piece-commands.ts:170`, `place`, `studio-fields.ts:77,89`),
    `place-created-cabinet.ts:24-27`, `scene-commands.ts:68` (shape edit), `fill-commands.ts:34`,
    `cabinet-size-range.ts:20` (fields and sliders), `resize-fields.js:27`, `dimension-scrubber-label.ts:18` (pills).
- **How a size is held to its limits.** A typed value, a slider and a pill drag go through `setCabinetSize`, which
  clamps silently to `piece.limits()` (`cabinet-piece-commands.ts:170-175`); fields and sliders show the range from
  `cabinet-size-range.ts`. A new piece outside its own sizes is refused by `placeCreatedCabinet`
  (`place-created-cabinet.ts:24-27`) with "… does not fit in the available room space." (`cabinet-piece-commands.ts:82-83`).
- **Two builders keep their own copy of the wardrobe limits:**
  - the design spec: `WARDROBE_SPEC_DIMENSIONS` (`build-from-spec.ts:33-37`: width 20–600, height **40**–300, depth
    15–90), message `A wardrobe's ${key} must be ${lo}–${hi} cm.` (`:89`);
  - Sketch: `SKETCH_FRAME` (`sketch-rules.ts:16-18`, the same numbers), message `The ${name} must be ${lo}–${hi} cm.`
    (`sketchProblems`, `:69-70`, which has the base design). `sketch-edits.ts:27` clamps the frame drag to it.

  Both stay the platform range; with a saved record they are narrowed by the same leaf function (decision 3).
- **New pieces are stamped** (B05): `stampNewPiece` (`catalog/stamp.ts:36`) runs every parameter in `PARAMETERS` order
  (`:135`) whose `appliesTo` holds and whose business default lies inside `rangeFor`, through its `assign`.
  Call sites: `editor-state.ts:15,22` (`createEditorState`, the scene commands' `initialDesign`, so Add, reset and
  the design spec), `kitchen-commands.ts:113` (after `createKitchenDesign`), `sketch-commands.ts:27`,
  `sketch-wiring.ts:67,80`. `addCabinet` applies a storage preset's `piecePreset` and size **after** the stamp
  (`cabinet-piece-commands.ts:70-72`).
- **A business default is keyed by furniture kind** (`ParameterChoice.defaults`, `business-profile.ts:25-29`), and
  `checkParameterChoice` (`:64`) refuses a default when the parameter does not apply to `module.newDesign()` (`:79`) and
  asks for one when the range leaves out that new piece's value (`:89-99`). The kitchen's `newDesign()` is a base unit
  (`kitchen-module.ts:16`), so **today a parameter that applies only to wall or tall units cannot take a business
  default.** B15 fixes this generally (decision 5).
- **The model to copy, B50:** `make/fitting-size-parameters.ts` (generation, `pairRange`, `assign` that refuses
  `does-not-fit`, levels `['business','piece']`, `field: false`, `atMost`), the leaf `wardrobe/fitting-size-values.ts`,
  `Construction.fittingHeightsMm` (`make-construction.ts:58,144,155`), the codec's generated sub-schema
  (`project-codec.ts:59`, `:153`), registration last in `parameters.ts:14`, the B07 filter
  (`parameter-limits.test.ts:17,23`) and the ordered key lists in `parameters.test.ts:35-50`.
- **Import graph.** `parameters.ts` reaches `furniture.ts` and both modules (through `parameter-limits.ts` and
  `kitchen-parameters.ts`); nothing on the size side reaches `parameters.ts`. `furniture.ts` already reaches
  `make-construction.ts`. The server Worker (`src/app/worker.ts`) reaches `furniture.ts` but not `active-catalog.ts`.
  So the modules must never import a parameter file or `activeCatalog()`: they read the piece (decision 3).
- **Files near their limit:** `project-codec.ts` 362 lines (limit 400); `make-construction.ts` 164.

## Decisions

### 1. Size kinds: `furniture/size-kinds.ts`

```ts
export type SizeAxis = 'w' | 'h' | 'd';
export interface SizeKind {
  readonly key: string;              // 'wardrobe' | 'baseUnit' | 'upperUnit' | 'tallUnit'
  readonly name: string;             // 'Wardrobe', or the unit's name ('Base cabinet', 'Wall cabinet', 'Tall cabinet')
  readonly platform: { readonly [A in SizeAxis]: readonly [number, number] };   // cm, the widest range of the kind
}
export const SIZE_KINDS: readonly SizeKind[];   // wardrobe first, then the kitchen units in KITCHEN_UNITS order
export function sizeKindOf(design): SizeKind | undefined;
```

- The wardrobe's platform is `w [20, 600]`, `h [60, 300]` (60: the lowest `resizeHeightMinimum` gives),
  `d [15, 90]`, read from the existing constants. A unit's platform is its `sizes`. Keys and names come from the entries:
  `${unit.key}Unit`, `unit.name`. Type the keys as literals, as B50 does (`HEIGHT_SET_KINDS`), so
  `'baseUnitMinWidth'` is a key type and `'sinkTopUnitMinWidth'` is a type error.
- `sizeKindOf`: a kitchen design → the kind of its unit if that unit is a cabinet unit, else `undefined`; a wardrobe
  with a `piecePreset` → `undefined`; any other wardrobe → `wardrobe`.
- This file imports only the registries and constants (`kitchen-units.ts`, `cabinet-limits.ts`, `wardrobe-shape.ts`):
  no parameter, no catalog.

### 2. One record on `Construction`, whole mm

```ts
export interface SizeLimitsMm {
  readonly kind: string;   // the size kind it was written for
  readonly w?: { readonly min?: number; readonly max?: number };
  readonly h?: …; readonly d?: …;
}
// Construction
readonly sizeLimitsMm?: SizeLimitsMm | undefined;
```

- `constructionOf` keeps it when `kind` is a non-empty string and every number is a positive whole mm with
  `min ≤ max` on each axis; it drops empty axes and the whole record when no axis is left. It does **not** import the
  size kinds (keep `make-construction.ts` free of registries); the leaf checks the numbers against the kind.
- The kind is saved so a record never binds a piece of another kind: `addCabinet` stamps a storage piece as a wardrobe
  and only then sets its `piecePreset`; that piece's `sizeKindOf` is `undefined`, so its `wardrobe` record is ignored.

### 3. The leaf: `furniture/size-limit-values.ts`

```ts
/** The piece's saved limit in mm, if its record is for its own kind and the value lies inside the kind's platform. */
export function savedSizeLimitMm(design, axis: SizeAxis, side: 'min' | 'max'): number | undefined;
/** `range` narrowed by the piece's saved limits, axis by axis (cm). Never wider than `range`; an axis whose
 *  narrowed min would pass its max keeps `range`'s own. */
export function narrowSizes<R extends { readonly [A in SizeAxis]: readonly [number, number] }>(design, range: R): R;
```

Readers, each one line:
- `wardrobe-module.ts` and `kitchen-module.ts`: `sizes: design => narrowSizes(design, <today's range>)`. A cover unit's
  minimum width stays 5 after narrowing.
- `furniture-module.ts:8`: add `'construction'` to `FurnitureDesign`.
- `build-from-spec.ts`: check a spec wardrobe against `narrowSizes(fresh, WARDROBE_SPEC_DIMENSIONS)` (as `[lo, hi]`
  pairs), where `fresh` is the stamped new wardrobe the scene commands' `initialDesign()` gives. The message stays
  `A wardrobe's ${key} must be ${lo}–${hi} cm.` with the narrowed numbers.
- `sketch-rules.ts` `sketchProblems`: `narrowSizes(design, SKETCH_FRAME)`; same message. `sketch-edits.ts:27` keeps the
  platform frame: a sketch may be drawn wider, and is then refused when built, as every sketch problem is.

### 4. Generated parameters: `furniture/size-limit-parameters.ts`

Six per size kind, 24 today, `${kind.key}${Side}${Axis}`:

| Side \ Axis | w | h | d |
|---|---|---|---|
| min | `MinWidth` "narrowest width" | `MinHeight` "lowest height" | `MinDepth` "shallowest depth" |
| max | `MaxWidth` "widest width" | `MaxHeight` "tallest height" | `MaxDepth` "deepest depth" |

e.g. `wardrobeMaxWidth`, `baseUnitMinWidth`, `tallUnitMaxHeight`. Labels `${kind.name}: ${side label}`.

- `unit: 'mm'`, `platform` = the kind's platform × 10, step 1; `levels: ['business', 'piece']`, `group: 'boards'`,
  `field: false` (no editor field: B15 adds no markup).
- `appliesTo: design => sizeKindOf(design)?.key === kind.key`.
- `saved`: `savedSizeLimitMm`; `fallback`: the platform end (`min` → platform min × 10, `max` → platform max × 10;
  wardrobe `MinHeight` → `resizeHeightMinimum(design) × 10`).
- `range`: the B50 pair rule: a minimum may not rise above the piece's maximum, a maximum may not fall below its minimum.
  `atMost: ${kind}Max${Axis}` on each minimum.
- `assign(design, mm)`: refuse `outside-range` as B50 does; refuse **`does-not-fit`** when the piece's own size on that
  axis (× 10, rounded) falls outside the new pair; otherwise write `sizeLimitsMm` with `kind: kind.key`, keeping the
  other axes and sides.
- Generate in `SIZE_KINDS` order, each kind w, h, d, minimum before maximum (so a valid pair always stamps). Register
  them in `parameters.ts` **after** `FITTING_HEIGHT_PARAMETERS`. Export `SIZE_LIMIT_PARAMETERS` and
  `sizeLimitKeys(kind)` as B50 does.

### 5. A business default for any new piece of the kind

`checkParameterChoice` (`business-profile.ts:64-101`) asks `module.newDesign()`. Give `FurnitureModule` a
`newDesigns(): readonly EditorDesign[]`: every piece a new one of this kind can start as. Wardrobe:
`[createInitialDesign()]`. Kitchen: one `createKitchenDesign(unit.key)` per `KITCHEN_UNITS` entry. Then:
- a default is accepted when the parameter applies to **at least one** of `newDesigns()`;
- "needs a default" checks **each** new design the parameter applies to.

`newDesign()` stays as it is for the collections. Do not special-case the size parameters: this is the general rule,
and it is what lets `upperUnitMaxWidth` take `defaults.kitchen`.

### 6. Offered presets must fit the business limits

The stamp skips a limit whose default leaves the new piece outside it (`does-not-fit`, decision 4), so a corner unit
(100 cm) under a 90 cm base maximum would silently keep the platform limits. Refuse that profile instead: when the
catalog resolves, every **offered** kitchen preset (`kitchen-presets`) whose unit has a size kind must lie inside that
kind's business defaults for `kitchen` on every axis (preset size, else the unit's default). The problem names the
preset, its size, the limit and the parameter, e.g.
`collections.kitchen-presets: offers Corner pull-out at 100 cm wide, outside Base cabinet widths 30–90 cm
(parameters.baseUnitMaxWidth): leave it out or widen the limit`.

Put it where `resolveCatalog` (`resolve-catalog.ts:46-82`) can run it once every section has resolved: one list of
catalog-wide checks, `(catalog) => FieldProblem[]`, this the first entry. Read the preset sizes through
`presetSize` and `kitchenUnit` (no copied numbers). Wardrobes need no such check (one new wardrobe; storage pieces have
no size kind).

### 7. The B07 range table

Filter the generated keys out exactly as B50's are (`parameter-limits.test.ts:17`: one `generated` set built from both
exported lists). The table file stays byte-identical. Add both lists to `parameters.test.ts`'s ordered key list and
business-level list by spreading the exported arrays, not by typing keys.

### 8. Codec

`project-codec.ts`: one optional `sizeLimitsMm` in the construction schema, `kind` a non-empty string, axes optional,
whole positive mm, `min ≤ max` refined. If the file would pass 400 lines, move the construction sub-schemas into
`serialization/construction-schema.ts` in its own commit first (a move only).

### 9. Tests

- `tests/architecture/parameter-size-limits.test.ts`: generation (24, literal keys, order, labels, units, platforms
  from the registries), `appliesTo` per kind (storage pieces, fillers, sinks: none), `assign` (`outside-range`,
  `does-not-fit`, the pair rule), the leaf (`narrowSizes` never widens; the cover's 5; a record of another kind
  ignored; a value outside the kind's platform ignored), `newDesigns` defaults (a `upperUnitMaxWidth` default under
  `kitchen` is accepted; a wardrobe parameter's default under `kitchen` is still refused), the preset check, and the
  saved-file round trip.
- `tests/architecture/business-size-limits-kitchen-studio.test.ts` (installs `kitchen-studio`; one catalog per file)
  and `tests/architecture/business-size-limits-joinery.test.ts` (installs `joinery`): the acceptance tables below,
  driven through the real commands (`createSceneCommands`, `setCabinetSize`, the fill command from
  `createFillCommands`, `buildFromSpec`, `sketchProblems`).

### 10. The sample studios

- `kitchen-studio.json`: `baseUnitMinWidth` `{ "defaults": { "kitchen": 300 } }`, `baseUnitMaxWidth`
  `{ "defaults": { "kitchen": 900 } }`. It offers `base`, `drawers`, `upper`, `tall`: all inside.
- `joinery.json`: `wardrobeMaxWidth` `{ "defaults": { "wardrobe": 3000 } }`, `wardrobeMaxHeight`
  `{ "defaults": { "wardrobe": 2600 } }`.
- Describe both in `tests/fixtures/businesses/README.md`. Both files still round-trip byte for byte.

## Work, in ordered commits

1. `(a)` Size kinds (decision 1), the `Construction` field (2), the leaf (3, functions only). Nothing reads them yet.
2. `(b)` The generated parameters (4), `newDesigns` and the default checks (5), the codec (8), the B07 filter and key
   lists (7), with `parameter-size-limits.test.ts`. Public app identical.
3. `(c)` Readers: both modules and `FurnitureDesign` (3), the spec builder and Sketch.
4. `(d)` The preset check (6) and its tests.
5. `(e)` The two sample studios and their tests (10), and docs:
   - `business-studios.md`: a "Unit size limits (B15)" bullet;
   - `furniture.md`: size limits come from the module, narrowed by the piece's saved limits; fix the stale base width
     (`furniture.md:138` says 30–150; the code is 15–150);
   - `adding-a-parameter.md`: a second generated family, and `newDesigns`;
   - CLAUDE.md "Where a change goes": add the size kinds and their parameters to the furniture module row;
   - the plan: B15 *As built*.

## Acceptance criteria

- [ ] **24 generated parameters**, keys literal types, in kind, axis, side order; none for a filler, end panel, sink,
      hob, shelf or storage piece. Adding a cabinet unit to a test registry adds six (or show the generation).
- [ ] **Kitchen studio, stamped** (measured in a test, through the commands):

  | Piece | Action | Result |
  |---|---|---|
  | New base unit (60 wide) | `sizeLimitsMm` | `{ kind: 'baseUnit', w: { min: 300, max: 900 } }` |
  | New base unit | `furnitureModule(d).sizes(d)` | w 30–90, h 70–100, d 30–80 |
  | New base unit | `setCabinetSize('w', 120)` / `('w', 20)` | 90 / 30, no message |
  | New base unit | size field and slider range (`cabinet-size-range.ts`) | 30–90 |
  | New drawer unit | sizes | w 30–90 |
  | New wall unit, tall unit | sizes | unchanged: 30–150 / 30–100 |
  | An 80 cm base unit centred between two walls 110 cm apart (15 cm each side: a kitchen fills gaps up to `FILL_REACH`) | `fillableSpace()` / `fillSpace()` (`fill-commands.ts`) | 10 / 90 wide (the public app: 30 / 110) |
  | A profile that also offers `corner` | resolve | refused, naming `corner`, 100 cm and `baseUnitMaxWidth` |

- [ ] **Joinery, stamped:** a new wardrobe's sizes are w 20–300, h 180–260, d 15–90; typing 350 gives 300; a spec
      wardrobe of width 320 is refused with `A wardrobe's width must be 20–300 cm.`; a sketch 320 wide has the problem
      `The width must be 20–300 cm.`; a new chest (storage piece) keeps 20–600 × 60–300 × 15–90 (its `resizeHeightMinimum`
      at 90 cm is 60).
- [ ] **Defaults for every unit:** `upperUnitMaxWidth` `{ defaults: { kitchen: 1200 } }` resolves; `wardrobeMaxWidth`
      `{ defaults: { kitchen: 3000 } }` is refused with "this parameter does not apply to this kind"; a
      `tallUnitMinHeight` range of 2000–2700 with no default is refused with "needs a default: a new kitchen starts at 1500
      mm". Business-profile tests that passed before still pass.
- [ ] **Stamping:** a `baseUnitMinWidth` default of 700 on a new 60 cm base unit is skipped with `does-not-fit`; a pair
      inside the range always stamps both.
- [ ] **Saved files:** a record round-trips; a file without one re-saves byte for byte; a record with `min > max` is
      refused; a record of kind `baseUnit` on a wall unit is ignored by the leaf.
- [ ] **Public app unchanged:** every row of the table under "What exists today" read through `sizes`; golden, editor
      baseline, buildability, the saved-file hash and the B07 table byte-identical.
- [ ] **No runtime cycle through `parameters.ts`:** show the esbuild metafile check (or equivalent), and that
      `size-kinds.ts`, `size-limit-values.ts`, `size-limit-parameters.ts`, `furniture.ts` and `kitchen-module.ts` each load
      first in a fresh process with 92 `PARAMETERS`. The Worker graph does not reach `active-catalog.ts`.
- [ ] `check:architecture` passes; no baseline number rises; no `planned: "B15"` entry is left.

## Verify

```sh
npm run typecheck && npm run typecheck:editor && npm run check:architecture && npm run check:boundaries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/parameter-size-limits.test.ts tests/architecture/business-size-limits-*.test.ts \
  tests/architecture/business-profile*.test.ts tests/architecture/stamp-*.test.ts tests/architecture/*-joinery.test.ts \
  tests/architecture/kitchen*.test.ts tests/architecture/sketch-*.test.ts tests/architecture/design-spec*.test.ts \
  tests/architecture/golden.test.ts tests/architecture/buildability.test.ts
node --import tsx --test tests/resize-target.test.cjs tests/size-slider-session.test.cjs
```

Then run `npm test` once before the PR; use `--test-concurrency=2` if the container runs out of memory. In cloud sessions
the D13 business-routing test fails with `fetch failed`; it fails on the base too. No Playwright is needed: no markup
changes.

## Report

Put this in the PR body, which starts with the `Worker session:` line. Send it with `gh api … -F body=@file` (capital F).
- each commit;
- every acceptance criterion with its numbers;
- every place where the code differed from this handoff, and why;
- what you did not run.
