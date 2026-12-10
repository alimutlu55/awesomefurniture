# Handoff B50 · Fitting size limits from the fitting entries

## Context in three sentences

Each fitting kind's lowest and highest height (a drawer 15–30 cm, cutlery 10–22 cm) is fixed entry data in
`wardrobe/fittings.ts`, copied into `MODS` and read raw by six editor lines that never look at the piece. B50 turns the
heights a workshop chooses into **parameters generated from the fitting entries**, saved as one record on
`Construction`, so a business can narrow them and a new fitting brings its two parameters with it. It also fixes a bug
found while tracing: Add item and Sketch can give a new fitting a height above its own maximum.

This task was split from B14 (decided by the orchestrator, 2026-12-10).

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): D3, D5, D10 and D13, **Rules for every task**, then **B50** and **B17**, and the
   *As built* notes of B14 and B49.
3. [B14](B14-interior-rail-cargo-kitchen-shelves.md), the closest model: whole-mm values on `Construction`, a leaf values
   module that imports no registry, one parameter module registered in `parameters.ts`, readers moved off raw data.
4. [Adding a parameter](../adding-a-parameter.md), [Adding a fitting](../adding-a-fitting.md),
   [Business studios](../business-studios.md).

## Branch

Start from `feature/business-studios` at `5b93014c` or later. Name the branch `claude/biz-B50-fitting-sizes` and open the
PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 5b93014c HEAD && echo ok
npm run check:architecture   # passes: 915 files, 82 older entries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/fittings.test.ts tests/architecture/business-profile.test.ts \
  tests/architecture/parameter-assign.test.ts tests/architecture/stamp-joinery.test.ts   # 73 pass
node --import tsx --test tests/item-resize.test.cjs tests/resize-target.test.cjs        # 20 pass
```
The `.cjs` tests need `--import tsx`; plain `node --test` fails with `ERR_MODULE_NOT_FOUND`.

## Scope and compatibility

- **The public app does not change.** With no business values, every limit reads its entry, and no
  entry's default height lies outside its own range (checked: 0 of 28), so the clamp fix changes no public result. These
  must stay as they are: golden tests, the editor baseline hashes, buildability, the saved-file hash in
  `parameters.test.ts`, and the B07 range table (`tests/fixtures/parameter-limits.json`), with **no** new rows (see
  decision 6).
- **Which kinds get parameters** (decided by the orchestrator, 2026-12-10): every fitting that has an Add item `menu`
  and lacks the `appliance` trait, asked from the registry, never listed. That is 20 of the 28 kinds, 40 parameters:
  - wardrobe: drawer, sdrawer, shelf, short, long, shoe, pants, folded, seasonal, basket, lift;
  - kitchen: cutlery, pan, cupboard, flap, niche, cargo, pantry, corner, cover.

  Left out, and why: `void` is free space, not something a workshop makes; the eight appliances (sink, hob, oven,
  fridge, microwave, dishwasher, hood) get their heights from the appliance model, which is B47's. Their limits keep
  reading the entry.
- **Widths and depths stay entry data.** No business case needs them yet.
- **The planner is not touched.** `wardrobe-planner.js` is hash-locked; it, `plannerLimits` / `plannerMin`
  (`fittings.ts:258-265`) and the `MODS` readers in `selection-modules.ts`, `selection-finalize.ts`,
  `selection-planner.ts`, `storage-compartments.ts`, `storage-fitting-limits.ts`, `upper-shelf.ts`,
  `design-archetypes.ts` and `wardrobe-composer.ts` are B17's. Until B17, Auto design plans on the platform limits and
  can propose a 15 cm drawer in a piece whose drawers are 18–25.
  The editor's long-hang minimum stays `max(long min, WardrobePlanner.longMin(longDrop))` (168 cm at the default drop):
  a business that sets the long maximum below it cannot add long hangs. The orchestrator wrote both into B17's section.
- **The move and fit checks keep reading only the lowest height**, as today (`movement.js:84`, `fit.js:25,42`). A move
  never changes an item's height, so it cannot break a highest height. Adding a highest-height check there would refuse
  moving items that are taller than today's editor maximum (the planner makes voids up to 400 cm against the editor's
  200). Do not add one.
- **Saved files keep their shape.** The new record is one optional field on `Construction`. A file saved before B50
  opens and re-saves byte for byte.

## What exists today, verified at `5b93014c`

Re-measure every number below in your own probe. The orchestrator's trace is not in the repository.

**The limits.** `FITTINGS` (`wardrobe/fittings.ts:142-237`), 28 kinds, all whole cm, each with `min`, `max` and a
default `height` inside them. `MODS` copies them as `mn` / `mx` / `h` (`wardrobe/catalog.js:8`). `fittings.test.ts:59-64`
pins `MODS` and `plannerLimits()` to the registry. No kind has `min === max`.

**Raw highest-height readers** (none reads the piece):

| Where | What |
|---|---|
| `presentation/editor/item-resize.js:22` and `:188` | `maxH: MODS[it.k].mx` (the top-edge drag) |
| `presentation/editor/mount-editor-bindings.js:174` | the inspector's height field limit |
| `presentation/editor/inspector-presenter.js:380` | the height field's `max` |
| `application/commands/item-commands.ts:253` (`setItemH`) and `:342` (stretch) | clamps |
| `application/commands/kitchen-fit-commands.ts:46` | `fitting(it.k)?.max`. (`:60` is `maxWidth`, not a height: not in B50.) |
| `domain/kitchen/kitchen-fit.ts:18` `smallestFront(unit)`, `:31-37` `kitchenFitHeight(kind, unit, free)` | pure, no design: they read `def.min`, `def.max`, `def.height` |

**Readers with a design in hand that ignore the highest height (the bug).**
- `item-commands.ts:21` `addHeight`: `min(max(MODS[k].h, effectiveMin(k)), free)`.
- `item-commands.ts:165` `addUnderSlope`: starts at `max(m.h, mn)`.
- `item-commands.ts:297` `editItem` (change kind): `min(max(m.h, mn), f)`.
- `domain/sketch/sketch-fittings.ts:108`: `free <= def.max ? free : max(def.height, least)`.

  Measured with the drawer entry patched to 15–20 (what a business would set): Add item gives **22** and Sketch gives
  **22** in a 60 × 40 and a 60 × 25 space. Both must give 20.

**Other readers that should read the piece.**
- `domain/kitchen/kitchen-design.ts:56` `createKitchenCover` clamps a cover to the cover entry's `min`/`max`.
- `domain/make/board-parameters.ts:39,57` `fitKitchenCarcassThickness` checks fittings against `min`/`max`.
- `domain/kitchen/kitchen-design.ts:83` `shareHeight` runs while a new kitchen is built, before stamping: leave it on the
  entry.

**Lowest-height readers.** All go through `effectiveMin` with the design from `getDesign()`
(`geometry/wardrobe-rules/sizes.js:19-21`, which keeps `long` at `max(min, WardrobePlanner.longMin(longDrop))`):
`sizes.js:30` `fitShortfall`, `movement.js:84`, `fit.js:25,42`, `spaces.js:121`, `add-suggestions.js:36`,
`kitchen-suggestions.ts:21`, `item-actions.js:70`, `inspector-presenter.js:187,386,389`, `sizing-commands.ts:52-53`,
`item-commands.ts:99,124,165,184,297`, `sketch-rules.ts:56,90`, `sketch-fittings.ts:103`. They pick up the piece's
values once `effectiveMin` reads the leaf. `clearances.js`, `costing.js` and `project-codec.ts` read no height limit.

**The parameter framework** (B01–B05, B14).
- `defineParameter<const Key>` (`construction/parameter-registry.ts:20`) keeps keys literal even inside
  `FITTINGS.flatMap(…)` with `` `${f.key}MinHeight` ``: checked with `tsc`, a wrong key such as `'drawerMidHeight'` is a
  type error. No helper is needed.
- `param` is `saved ?? fallback` (`:52-55`). `assign` is range-checked by the registry only for board parameters
  (`:27-34`): a generated `assign` checks its own range and calls `onReject('outside-range' | 'does-not-fit', …)`
  (`parameter-types.ts:12`).
- `rangeForParameter` (`parameter-limits.ts:68-82`) narrows by `range(design, platform)`. No `range` reads another
  parameter today.
- `group` is `'kitchen' | 'boards'` (`parameter-types.ts:39`).
- The B14 model: `make/interior-parameters.ts:34-84`, `saveField` / `savedField` through `constructionOf`.
- **Business profile and stamping are generic:** `businessParameters` (`business-profile.ts:60`), `checkParameters` and
  `resolveParameters` (`parameters-section.ts:22-82`), the profile codec (`business-profile-codec.ts:86-88`), the stamp
  loop (`stamp.ts:135-150`, in `PARAMETERS` order). Two gaps matter here:
  - `checkParameterChoice` (`business-profile.ts:64-100`) checks each choice alone. Defaults of min 280 and max 200 both
    pass; stamping then applies 280 and skips 200. Nothing checks a pair.
  - It refuses a default for a product where `appliesTo(module.newDesign())` is false, and `business-profile.test.ts:19-28`
    requires every business parameter to apply to a new piece. `FURNITURE` holds `wardrobe` and `kitchen`
    (`furniture.ts:13`), and the kitchen's new design is a base unit. So `appliesTo` per kitchen unit would make flap,
    hood, microwave and pantry unsettable.
- `checkFormerKeys` (`former-keys.ts`) and `renameKeys` (`profile-renames.ts:10-32`) handle renamed parameters.
  `FittingDef` has no `formerKeys`.

**Saved format.**
- `Construction` (`make/make-construction.ts:106-145`) has flat optional mm fields, validated by `MM_RANGES` /
  `validMmField` / `constructionOf` (`:175-214`). `isDefaultConstruction` (`:218-221`) counts any defined field.
- The codec's construction object is a hand-listed `z.strictObject` (`project-codec.ts:135-145`) built with
  `construction(key)` = `parameterSchema(parameter(key))` (`:53`; `parameter-schema.ts:7-17`).
- `editor-mapper.ts:44,105` copies construction shallowly (`{ ...s.construction }`). A nested record is shared by
  reference: never mutate it in place.
- An item's kind is checked against `z.enum(FITTING_KINDS)` (`project-codec.ts:45,96`).

**Import graph.** There is **no runtime cycle through `parameters.ts`** at `5b93014c` (an esbuild graph of its 136
modules has none on a cycle through it). The chain the B14 *As built* note gives (`… → front-styles → known-items → … →
parameters`) exists only in the type graph: `front-styles.ts:14` imports `KnownItems` with `import type`, erased under
`verbatimModuleSyntax` (`tsconfig.json:18`). At runtime `parameters.ts` reaches `sizes.js`, `movement.js`, `catalog.js`
and `wardrobe-planner.js` (through `interior-parameters` → `wardrobe-geometry.js` and `board-parameters` →
`panel-thickness`). So **a module imported by `sizes.js` or `kitchen-fit.ts` must not import `parameters.ts` or a
parameter module**, or B50 makes the first runtime cycle through the registry. `fittings.ts` (12 modules at runtime, no
cycle) and `make-construction.ts` are safe to import from the leaf.

**Guards and limits.**
- `mount-editor-bindings.js` is at 399 of 400 lines. `item-commands.ts` is 397 against a baseline of 402,
  `inspector-presenter.js` 437 against 439. The long-line counts of `item-resize.js` (6), `mount-editor-bindings.js` (6),
  `inspector-presenter.js` (11) and `item-commands.ts` (2) are at their caps: edit those lines in place, and drop the
  `MODS` imports that become unused to free room.
- Nothing in `fixed-constants.json`, `closed-lists.json` or `architecture-baseline.json` names B50.
- `parameters.test.ts:35-46` (title "twenty-eight") and `business-profile.test.ts:20-25` list keys verbatim.
- The Worker graph does not reach `active-catalog.ts`.

## Decisions

(Decided by the orchestrator, 2026-12-10.)

### 1. Fitting data

In `wardrobe/fittings.ts`:
- `FittingDef` gains `formerKeys?: readonly string[]` (D10: the old keys a renamed fitting answered to).
- Export `hasHeightSettings(kind)`: `!!fitting(kind)?.menu && !hasTrait(kind, 'appliance')`, and
  `HEIGHT_SET_KINDS` (the kinds where it is true, in `FITTINGS` order).
- Export `fittingHeightPlatformMm(kind)`: `{ min: def.min * 10, max: def.max * 10, step: 5 }`.

### 2. One record on `Construction`, whole mm

```ts
readonly fittingHeightsMm?: Readonly<Partial<Record<FittingKind, { readonly min?: number; readonly max?: number }>>>;
```
`constructionOf` keeps only:
- kinds in `HEIGHT_SET_KINDS`;
- whole-mm values on the step, inside the kind's platform;
- an entry whose min ≤ max, once each side is read with the entry's value for the missing one;
- entries and keys in `FITTINGS` order, `min` before `max` (the codec's order, so a re-save is byte-stable);
- nothing at all when the record ends up empty (so `isDefaultConstruction` needs no change).

It always builds a new record; nothing writes into a record it was given.

### 3. The leaf: `wardrobe/fitting-size-values.ts`

Imports only `fittings.ts` and `make-construction.ts` (types) and nothing that reaches `parameters.ts`.
- `fittingHeightsOf(d, kind)`: `{ min, max }` in cm, the saved value, else the entry's. A kind without height settings
  always reads its entry.
- `fittingMinHeightOf(d, kind)`, `fittingMaxHeightOf(d, kind)`.
- `fittingHeightFallbackMm(kind, side)`: the entry's value in mm, for the parameters' `fallback`.

### 4. Generated parameters: `make/fitting-size-parameters.ts`

`HEIGHT_SET_KINDS.flatMap(kind => [min(kind), max(kind)])`, keys `` `${kind}MinHeight` `` and `` `${kind}MaxHeight` ``,
registered **last** in `parameters.ts` (min before max for each kind, so a valid pair always stamps). Each one:
- `unit: 'mm'`, `levels: ['business', 'piece']`, `group: 'boards'`, `field: false`;
- `platform: fittingHeightPlatformMm(kind)`;
- `label`: `` `${def.name}: lowest height` `` / `` `${def.name}: highest height` `` (the entry's own name);
- `saved` / `fallback` read the leaf;
- `range`: the min parameter's top is the piece's max for that kind; the max parameter's bottom is the piece's min;
- `assign`: null with `onReject('outside-range', …)` outside the range; null with `onReject('does-not-fit', …)` when the
  piece already holds an item of that kind outside the new limits (a new base unit's 74.4 cm cupboard under a cupboard
  max of 60: stamping skips it and says why); otherwise it writes through `constructionOf`;
- `appliesTo`: by the kind's product, never by kitchen unit: a kitchen kind applies to `isKitchenCarcass`, a wardrobe
  kind to `isCabinetPiece` (`make/board-values.ts:40,42`). Ask the entry which product it belongs to (`kitchen` on the
  entry, or the furniture module that allows it); if neither gives it in one call, add one small exported helper in
  `fittings.ts`, not a list;
- `formerKeys`: generated from the fitting's, `def.formerKeys?.map(k => \`${k}MinHeight\`)` (and `MaxHeight`).

Export the generated list (for example `FITTING_HEIGHT_PARAMETERS`) so tests can generate the keys.

### 5. A pair check for business defaults

Add one optional, generic field to `ParameterDefinition`: `atMost?: string`, the key of a parameter this one may not
exceed. The min parameters name their max. `checkParameters` (`parameters-section.ts`) then refuses, with a message
naming both keys:
- a min default above its max default for the same product;
- a `choice.min` above the partner's `choice.max`.

Defaults of min 280 and max 200 for drawers are refused with the profile's other errors. Use the field only through the
registry; nothing names the fitting kinds.

### 6. The B07 range table

The generated parameters stay out of `tests/fixtures/parameter-limits.json` (about 500 rows of the entry's limits):
filter them out of `parameter-limits.test.ts` by the exported list, and check them in the new test instead (decision 9).
The table stays byte-identical.

### 7. Codec

`project-codec.ts`: `fittingHeightsMm` is a `z.strictObject` generated over `HEIGHT_SET_KINDS`, each kind an optional
`z.strictObject({ min: parameterSchema(parameter(minKey)).optional(), max: … })` with a refine for min ≤ max. A file
with `{ drawer: { min: 300, max: 200 } }` or an unknown kind is refused.

### 8. Readers

- **Rules.** `sizes.js` `effectiveMin` reads `fittingMinHeightOf(getDesign(), k)` (the `long` case stays as it is, with
  the planner's `longMin`). Add `effectiveMax(k)` = `fittingMaxHeightOf(getDesign(), k)`, exported through
  `wardrobe-geometry.js` and added to the `Pick`s that need it (`item-commands.ts:14`,
  `inspector-presenter.ports.d.ts`, `editor-gestures.ports.d.ts`, the `Rules` of `kitchen-fit-commands.ts`).
- **Editor.** `item-resize.js:22,188`, `mount-editor-bindings.js:174` and `inspector-presenter.js:380` read
  `effectiveMax(it.k)` from the rules they already hold.
- **Commands.** `item-commands.ts:253,342` read `rules.effectiveMax`. `addHeight`, `addUnderSlope` and `editItem` clamp
  the default height to `[effectiveMin, effectiveMax]` before the free space (the bug).
- **Kitchen fit.** `smallestFront(design)` and `kitchenFitHeight(design, kind, free)` take the design and read the leaf
  (the unit is `design.unit ?? 'base'`); `item-commands.ts:21` and `kitchen-fit-commands.ts:40,46` pass `getDesign()`.
- **Sketch.** `sketch-fittings.ts:108`: when the space is taller than the usual height, clamp it to
  `[least, effectiveMax(kind)]` from the rules.
- **Kitchen cover.** `createKitchenCover` reads `fittingHeightsOf(from, 'cover')`.
- **Carcass thickness.** `fitKitchenCarcassThickness` checks the candidate piece's own limits.
- `movement.js` and `fit.js` do not change; they follow `effectiveMin`.

### 9. Tests

- `parameters.test.ts` and `business-profile.test.ts`: today's 28 keys plus the keys generated from the exported list.
- New `tests/architecture/parameter-fitting-heights.test.ts`:
  - 40 parameters; each platform equals its entry's limits × 10; no appliance and no `void`;
  - the registry and the leaf agree on every design in `parameterDesigns()`;
  - each range at the defaults is the platform, and narrows with the partner (drawer max 250 → drawer min range 150–250);
  - the codec round-trips a record, keeps FITTINGS order, refuses min > max and an unknown kind;
  - `assign` refuses outside the range and on an item that would not fit;
  - the pair check;
  - `formerKeys`, with a test-only registry as `business-profile-migrations.test.ts:98` does;
  - stamping order: min before max for each kind.
- `fittings.test.ts`: walk every height-set kind with narrowed saved limits through `effectiveMin` / `effectiveMax`, Add
  item's height, `itemEdgeSize` (the drag), `setItemH`, the move check (min) and `itemFit` (min).
- One stamp test with the joinery fixture (decision 10), in its own `*-joinery.test.ts` file.

### 10. The joinery sample studio

Add to `tests/fixtures/businesses/joinery.json` and its README table:
- `drawerMinHeight` default (wardrobe) 180, `drawerMaxHeight` default (wardrobe) 250;
- `cutleryMinHeight` default (kitchen) 120, `cutleryMaxHeight` default (kitchen) 180.

## Work, in ordered commits

1. `(a)` Fitting data (decision 1), the leaf (3) and the `Construction` field (2). Nothing reads them yet.
2. `(b)` The generated parameters (4), the pair check (5), the codec (7), the range-table filter (6), with the new
   parameter tests. Public app identical.
3. `(c)` Rules and editor readers (8, first three bullets), with the Add item clamp fix and its test, which fails before
   the fix.
4. `(d)` Kitchen fit, Sketch (with its clamp test), the kitchen cover and the carcass-thickness refit.
5. `(e)` The joinery fixture and its test, and docs:
   - `business-studios.md`: a "Fitting heights (B50)" bullet;
   - `adding-a-fitting.md`: a new fitting with a menu brings two height parameters; `formerKeys` on a rename;
   - `adding-a-parameter.md`: generated parameters and `atMost`;
   - the plan: B50 *As built*, the B17 note on Auto design and the platform limits, and correct the B14 *As built*
     cycle sentence (the chain is type-only; nothing cycles through `parameters.ts` at runtime).

## Acceptance criteria

- [ ] **40 generated parameters**, none for `void` or an appliance, keys literal types; adding a fitting with a menu to a
      test registry adds two (or say why that cannot be tested and show the generation instead).
- [ ] **Joinery, stamped** (measured in a test):

  | Piece | Kind | Add item | Top-edge drag | Inspector field | Move check |
  |---|---|---|---|---|---|
  | Default wardrobe, one empty bay | drawer | 22 | 18–25 | 18–25 | 17 refused, 18 valid |
  | Default base unit, emptied | cutlery | 15 | 12–18 | 12–18 | 11 refused, 12 valid |

- [ ] **Public app, same paths:** drawer 22, drag and field 15–30, move check 14 refused, 15 valid; cutlery in an emptied
      base unit 15, drag and field 10–22, 9 refused; `smallestFront` of a base unit 10.
- [ ] **The clamp bug, by test:** with drawer 15–20 saved on the piece, Add item gives 20 (not 22) and Sketch gives 20 in
      a 60 × 40 space; with 24–28, Add item gives 24.
- [ ] **Pair check:** joinery defaults of drawer min 280 and max 200 are refused, naming both keys.
- [ ] **Stamping:** a cupboard max default of 600 on a new base unit is skipped with `does-not-fit` and reported; a pair
      inside the range always stamps both.
- [ ] **Saved files:** a record round-trips; a file without it re-saves byte for byte; min > max is refused.
- [ ] **Public app unchanged:** golden, editor baseline, buildability, saved-file hash, the B07 table byte-identical.
- [ ] **No runtime cycle through `parameters.ts`**: show the esbuild metafile check (or equivalent) and that each of
      `sizes.js`, `fittings.ts`, `kitchen-fit.ts`, `fitting-size-values.ts`, `fitting-size-parameters.ts` loads first in a
      fresh process with 68 `PARAMETERS`. The Worker graph does not reach `active-catalog.ts`.
- [ ] `check:architecture` passes; no baseline number rises.

## Verify

```sh
npm run typecheck && npm run typecheck:editor && npm run check:architecture && npm run check:boundaries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/parameter-fitting-heights.test.ts tests/architecture/fittings.test.ts \
  tests/architecture/business-profile*.test.ts tests/architecture/parameter-assign.test.ts \
  tests/architecture/stamp-joinery.test.ts tests/architecture/*-joinery.test.ts tests/architecture/golden.test.ts \
  tests/architecture/buildability.test.ts tests/architecture/technical-drawings.test.ts \
  tests/architecture/sketch-*.test.ts tests/architecture/kitchen*.test.ts
node --import tsx --test tests/item-resize.test.cjs tests/resize-target.test.cjs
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
