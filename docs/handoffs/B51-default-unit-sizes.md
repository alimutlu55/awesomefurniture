# Handoff B51 · Default unit sizes, preset sizes and the wall unit's height

## Context in three sentences

What size a new wardrobe or kitchen unit starts at is fixed today: `createInitialDesign` (200 × 230 × 60,
`default-design.ts:5-7`), `KITCHEN_UNITS[…].w/h/d` (`kitchen-units.ts:34-39`), each kitchen preset's own `size`
(`kitchen-design.ts:29-37`), and a wall unit hangs at `KITCHEN_UNITS[…].elevation`, 142 cm (`kitchen-commands.ts:99`).
B51 makes these **business values**: each size kind's starting width, height and depth are parameters the B05 stamp
applies to a new piece (a kitchen unit's contents re-shared over its new height), a preset's own size and the wall
unit's height are parameters its creator reads, and the catalog refuses a starting size outside the business's own B15
limits. With no business values nothing changes.

This task was split (decided by the orchestrator, 2026-12-10): the storage pieces' sizes and limits (`PIECE_PRESETS`)
went to **B53**, after B51. See the plan.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): D3, D5, D10 and D13, **Rules for every task**, then **B51**, **B53**, and the
   *As built* notes of B11, B15 and B50.
3. [B15](B15-unit-size-limits.md), the model to copy: parameters generated from the size kinds, `FurnitureModule`
   methods, `CATALOG_CHECKS`, the B07 table filter, the two sample-studio test files.
4. [Adding a parameter](../adding-a-parameter.md), [Business studios](../business-studios.md),
   [Furniture](../furniture.md).

## Branch

Start from `feature/business-studios` at `3a943647` or later. Name the branch `claude/biz-B51-default-unit-sizes` and
open the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 3a943647 HEAD && echo ok
npm run check:architecture   # passes: 921 files, 82 older entries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/parameter-size-limits.test.ts tests/architecture/business-profile.test.ts \
  tests/architecture/stamp-kitchen-studio.test.ts tests/architecture/business-size-limits-joinery.test.ts \
  tests/architecture/business-size-limits-kitchen-studio.test.ts tests/architecture/kitchen.test.ts \
  tests/architecture/kitchen-runs.test.ts      # 114 pass
```

## Scope and compatibility

In scope:
- **Starting sizes**: `<kind>DefaultWidth|Height|Depth` for every size kind (12), stamped on a new piece.
- **Preset sizes**: `<preset>PresetWidth|Height` for each axis a kitchen preset declares its own size on (10), read by
  the kitchen command.
- **The wall unit's height**: `upperUnitElevation` (1), read by the kitchen command for a new unit's pose.
- **A second catalog check**: starting sizes inside the business's size limits. B15's preset check moves to starting
  sizes.

Out of scope:
- **Storage pieces** (`PIECE_PRESETS`): their sizes and limits are **B53**. A new chest, sideboard, TV unit or shoe
  cabinet keeps today's size and limits.
- **Fillers, end panels, sinks, hobs and wall shelves**: they keep their registry sizes and heights. A wall shelf hangs
  at its own 142 cm (decision 6).
- **The welcome and the Add cards** keep their own sizes. The welcome builds its own wardrobes, and `kitchen-art.ts`
  draws a card's picture at the registry size.
- **Auto design** reads nothing new (B17).

What must not change:
- The public app, with no business profile: every new wardrobe, unit and preset, its size, contents and pose.
- The golden tests, buildability, `tests/fixtures/editor-baseline.json` and the saved-file hash in
  `parameters.test.ts`. B51 saves nothing new on a piece.
- B07's range table (`parameter-limits.json`). The new parameters are generated and filtered out of it, as B15's are.
- The one exception, deliberate: a duplicated wall unit keeps the height of the unit it copies (decision 6).

## What exists today, verified at `3a943647`

- **Creators.**
  - `createInitialDesign()` (`default-design.ts:5-7`) returns an empty wardrobe at 200 × 230 × 60.
    - Every new wardrobe comes through `createEditorState()` (`editor-state.ts:13-16`), which stamps it. This covers
      the first wardrobe of a project (`editor-model.ts:10,13`), `addCabinet` (`cabinet-piece-commands.ts:66-67`,
      through `initialDesign`, `scene-commands.ts:39`) and the design spec (`build-from-spec.ts:89`).
    - Sketch stamps its own (`sketch-commands.ts:27`, `sketch-wiring.ts:67,80`) and then sets the drawn size.
  - `createKitchenDesign(unitKey, presetKey)` (`kitchen-design.ts:89-95`):
    - takes the preset's own `size`, else the unit's;
    - lays the preset's parts over `kitchenInside(h, unitKey)` with the private `shareHeight` (`kitchen-design.ts:77-86`,
      clamped to the fittings' platform heights);
    - plain presets (`base`, `upper`, `tall`) start empty.
- **The kitchen command** `addKitchenUnit` (`kitchen-commands.ts:95-136`):
  - sets the pose's `y` to `kitchenUnit(preset.unit).elevation` (`:99`);
  - creates the design (`:111`);
  - stamps it (`:113`);
  - places it with `placeNear` (`:59-62`) or the caller's `placeAlone`.
  - `placeNearKitchenRun` (`pieces/kitchen-placement.ts:8`) reads `kitchenUnit(cabinet.state.unit).elevation` again for
    every spot it tries, so a duplicate of a raised wall unit lands at 142 cm. `duplicateKitchenUnit` (`:139-147`) goes
    through it.
- **The stamp** `stampNewPiece(design, catalog = activeCatalog())` (`catalog/stamp.ts:37-39`) applies the slots, then
  every parameter with a business default for the piece's furniture kind, in `PARAMETERS` order.
  - It skips a value outside the range (`'outside-range'`) and a refused `assign` (`'does-not-fit'`).
  - Order today (`parameters.ts:12-19`): kitchen, board, back, front and interior parameters (the plinth height and
    the board thickness are among them), B50's fitting heights, then B15's size limits, last.
- **The plinth stamp keeps the carcass**: `PLINTH_HEIGHT.assign` (`kitchen-parameters.ts:41-52`) moves `h` by the
  plinth's rise and leaves the contents alone.
  - Under kitchen-studio (plinth 10), a new drawer unit is 88 tall with `pan 27.9, pan 27.9, cutlery 18.6`, made for
    86 on the platform's 8 cm plinth.
  - Under joinery (plinth 12) it is 90 tall with the same contents, and joinery's `cutleryMaxHeight` 180 is skipped
    (`does-not-fit`, the cutlery is 18.6).
  - A new joinery wardrobe is 200 × 234 × 60.
- **The registry** (`parameter-registry.ts:23-25`) throws for a `business`-level parameter with no `assign`: the stamp
  is today the only reader of business defaults.
- **The size kinds**: `SIZE_KINDS` (`furniture/size-kinds.ts`) holds the wardrobe, `baseUnit`, `upperUnit` and
  `tallUnit`, with their platform ranges. `sizeKindOf(design)` gives none for a storage piece.
- **The catalog checks**: `CATALOG_CHECKS = [offeredPresetsFitSizeLimits]` (`catalog/catalog-checks.ts:28-55`).
  - It checks each offered preset's own size, else its unit's registry size, against the kind's business limits
    for `kitchen`.
  - B15's test "stamping skips a limit…" (`parameter-size-limits.test.ts:176-194`) resolves `baseUnitMinWidth 700` and
    expects the stamp to skip it on a 60 cm unit.
- **The appliance width rule lives in application**: `widestWidth` / `limitWidth` (`kitchen-fit-commands.ts:55-72`).
  - A unit holding an appliance across a whole bay is at most the appliance's `maxWidth` plus its boards: a
    dishwasher, 57 + 3.6 → 60.6 cm.
  - The domain has only `withinMadeWidth` (`kitchen/kitchen-fit.ts:55`), which compares one item with one width.
- **The wall unit's height.** Only two places read `elevation` as a number for a new piece: `kitchen-commands.ts:99`
  and `kitchen-placement.ts:8`.
  - The others ask whether a unit hangs at all (`elevation > 0`): `piece-kinds.ts:11`, `cabinet-lighting.ts:15`,
    `piece-hardware.ts:81`, `inspector-presenter.js:148`, `kitchen-art.ts:32-33`.
  - `kitchen-fitting-renderer.ts:88` compares `elevation + mid` with a 110 cm reach to choose the handle's edge.
  - A wall unit placed alone keeps the `y` it was given (`wall-piece.ts:113`).
- **Public numbers**, from `createKitchenDesign` on the platform:

  | Preset | w × h × d | Contents |
  |---|---|---|
  | `drawers` | 60 × 86 × 58 | pan 27.9, pan 27.9, cutlery 18.6 |
  | `oven-under` | 60 × 86 × 58 | cutlery 14.4, oven 60 |
  | `lift` | 80 × 40 × 35 | flap 36.4 |
  | `corner` | 100 × 86 × 58 | corner 74.4 |
  | `cargo-tall` | 40 × 215 × 58 | cargo 160, cupboard 43.4 |
  | `fridge-tall` | 60 × 190 × 58 | fridge 178.4 |

## Decisions

### 1. Why the stamp, and not the creator, applies a starting size

The plan said a default height "must reach the creator, not be stamped onto a finished design". Tracing showed it has
to go **inside the stamp, between the plinth and the limits** (decided by the orchestrator, 2026-12-10):
- **The plinth.** The stamp's plinth raises the piece and keeps its contents. A height given to the creator before the
  stamp would come out raised. Under joinery a 92 cm start would end at 96.
- **The limits.** A height set after the stamp comes too late for B15. Its limits are stamped against the old height and
  skipped wrongly: a 90 cm start with a 90 cm minimum is refused on the 88 cm piece.

So the starting sizes are stamped parameters registered **after** everything that changes a unit's height or boards and
**before** B15's limits. Their `assign` re-shares a kitchen unit's contents over the new inside height, in the
proportions they were made in.

The creator still decides **which** size a preset starts at: a preset's own size wins over the unit's starting size. It
does that by passing the preset's value for the starting-size parameter into the stamp (decision 4).

### 2. A value read at creation: `readAtCreation`

A preset's size and the wall unit's height are set by a business and read by a creator, but never stamped. A preset's
size cannot be stamped because a kitchen design does not record its preset. The wall unit's height is a pose, not a
design field.
- Add to `ParameterDefinition` (`parameter-types.ts`):
  ```ts
  /** A value a business sets and a piece's creator reads when it makes a new one (a preset's own size, where a wall
   * unit hangs): never stamped, never saved, no editor field (B51). */
  readonly readAtCreation?: true;
  ```
- `defineParameter`: the business level requires `assign` **or** `readAtCreation`. A `readAtCreation` parameter has
  `levels` exactly `['business']`, no `assign` and `field: false`, else it throws (each with its own message).
- The stamp needs no change for these: it already skips a parameter with no `assign`.
- The profile codec and `checkParameterChoice` treat them like any business parameter: `min`, `max`, `defaults` by
  furniture kind, `appliesTo` through `newDesigns()`, and "needs a default".
- `saved` returns `undefined`; `fallback` returns today's value, read from its registry, never retyped.

### 3. Generated parameters: `furniture/starting-size-parameters.ts`

All whole mm, step 1, `group: 'boards'`, `field: false`, `levels: ['business']`.

| Parameters | Count | From | Platform | Fallback | How it is used |
|---|---|---|---|---|---|
| `<kind>DefaultWidth`, `…Height`, `…Depth` (`wardrobeDefaultWidth`, `baseUnitDefaultHeight`, …) | 12 | each of `SIZE_KINDS` | the kind's platform range on that axis | `createInitialDesign()[axis]` for the wardrobe, `kitchenUnit(kind.unit)[axis]` for a unit, × 10 | `assign` (decision 5); `appliesTo`: `sizeKindOf(d)?.key === kind.key` |
| `<preset>PresetWidth` / `…Height` for each axis a `KITCHEN_PRESETS` entry declares in `size`, whose unit is a size kind: `lift` w h, `microwave` w h, `hood` w h, `cargo` w, `corner` w, `cargoTall` w, `fridgeTall` h | 10 | `KITCHEN_PRESETS` | its unit's platform range on that axis | the preset's own size × 10 | `readAtCreation`; `appliesTo`: the preset's unit's kind |
| `<kind>Elevation` for each size kind whose unit hangs (`kitchenUnit(kind.unit).elevation > 0`): `upperUnitElevation` | 1 | `SIZE_KINDS` | 1000–2000 (decided by the orchestrator: from just above a 100 cm base unit with its worktop to the top of a normal room) | `kitchenUnit(kind.unit).elevation` × 10 | `readAtCreation`; `appliesTo`: that kind |

- **Keys.** The preset key is camel-cased from the preset's `key` (`cargo-tall` → `cargoTall`).
  - Give every key a literal type, as B15 does, with a small template-literal camel-case type, so
    `parameter('liftPresetWidth')` typechecks and `parameter('sinkTopPresetWidth')` does not.
- **Labels**, word for word:

  | Parameters | Label |
  |---|---|
  | Starting sizes | `${kind.name}: default width` / `default height` / `default depth` |
  | Preset sizes | `${preset.name}: width` / `height` |
  | Wall unit | `${kind.name}: height above the floor` |

- **Registration.** In `parameters.ts`, put them **after** `FITTING_HEIGHT_PARAMETERS` and **before**
  `SIZE_LIMIT_PARAMETERS`, which stay last (B15's tests read `PARAMETERS.slice(-24)`). `PARAMETERS` grows from 92 to
  115.
- **No runtime cycle through `parameters.ts`.** This file imports `furnitureModule` (decision 5), `KITCHEN_PRESETS`
  and the size kinds. Prove the cycle is absent with the esbuild metafile probe B15 used, and say how many modules
  `parameters.ts` reaches.

### 4. The creators read through `catalog/starting-values.ts`

One domain file, which reads `ResolvedParameters`. The application calls it with the active catalog's parameters, the
way it calls `stampNewPiece`; never call `activeCatalog()` from `src/application`.
- `presetStartingValues(preset, parameters)`: for each axis on which the preset declares its own size, a map from the
  unit kind's `<kind>Default<Axis>` key to the business's preset size for kitchens, else the preset's own size (mm).
  - A plain preset gives `{}`.
  - This is what makes a preset's own size win over the business's unit size.
- `startingElevation(unitKey, parameters)`: the business's `<kind>Elevation` for kitchens, else the unit's registry
  elevation (cm). For a unit with no such parameter (a sink, a shelf), it is the registry value.
- `presetStartingSize(preset, parameters)`: the size a new unit of that preset will have, `{ w, h, d }` in cm.
  - It is built from `createKitchenDesign(preset.unit, preset.key)` and applies, axis by axis, the value the stamp would
    apply (the preset's value from `presetStartingValues`, else the business's unit default), through the module's
    `startAt` (decision 5). A refused axis keeps its size.
  - The catalog check uses it. Do **not** rebuild the rule in the check.

The stamp gains an optional third argument, used only by the kitchen command:
```ts
/** `own`: values this piece starts with instead of the business default for those parameters (a kitchen preset's own
 * size). They are checked and assigned like the business's own. */
export function stampNewPiece(design: EditorDesign, catalog = activeCatalog(), own: OwnStartingValues = {}): StampedPiece
```
In the parameter loop, `value = Object.hasOwn(own, key) ? own[key] : setting.defaultFor(kind)`. Nothing else in the
stamp changes.

`addKitchenUnit` (`kitchen-commands.ts:95-136`):
- `y` = `startingElevation(preset.unit, parameters)`;
- `stampNewPiece(raw, catalog, presetStartingValues(preset, parameters))`;
- keep the rest.

Wardrobes need no new code in a creator: `createEditorState` already stamps, and the wardrobe's starting sizes are
ordinary stamped parameters.

### 5. `FurnitureModule.startAt`: one way to start a piece at a size

Add to `FurnitureModule` (`furniture-module.ts`):
```ts
/** A new piece at a starting size on the given axes (B51; only the stamp calls it). Null when the piece cannot take it. */
startAt(design: EditorDesign, size: Partial<Record<'w' | 'h' | 'd', number>>): EditorDesign | null;
```

**Every module:**
- an axis already at the size is left alone;
- an axis outside `sizes(design)` is refused;
- a shaped piece (`design.shape`) is refused (a new piece has none).

**Wardrobe** (`wardrobe-module.ts`): set the axes. A new wardrobe is empty.

**Kitchen** (`kitchen-module.ts`):
- **Width:** refuse a width above the widest the unit can be for what it holds.
  - Move `widestWidth`'s rule from `kitchen-fit-commands.ts:55-64` into the domain as one pure function in
    `kitchen/kitchen-fit.ts`, and have `limitWidth` call it. This is a move commit; behaviour stays the same.
  - A dishwasher unit is at most 60.6, a hood unit 90.6, a corner unit 120.6.
- **Height:** set `h`, then re-share the first bay's items over the new inside height with
  `kitchenInside(h, unit, design.plinthHeight, wardrobePanelThickness(design))`.
  - Use the proportions the items have now, each clamped by `fittingHeightsOf(design, kind)`.
  - The last item takes the rest, as `shareHeight` does: share the one function, made to take a clamp, and export a
    `reshareKitchenContents(design, h)` beside `createKitchenDesign`.
  - A plain unit has nothing to share.
- **Depth:** set `d`.

The stamped `assign` of `<kind>Default<Axis>` is:
`(d, mm, ctx) => furnitureModule(d).startAt(d, { [axis]: mm / 10 }) ?? (ctx?.onReject?.('does-not-fit', …), null)`.

Because the parameters come after the plinth, the board thickness and B50's heights, the result is the business's size
on the business's plinth, laid out for its real inside. Because they come before B15, the limits are stamped against
it.

### 6. The wall unit's height, and who follows it

- **A new wall unit** hangs at `startingElevation`.
- **`placeNearKitchenRun`** (`kitchen-placement.ts:8`) reads the `y` of the cabinet it places (`cabinet.y ?? 0`), not
  the registry. A new unit carries the starting height; a duplicate carries its original's.
  - This changes one public behaviour, deliberately (decided by the orchestrator, 2026-12-10): a duplicate of a wall
    unit the user moved to 160 cm lands at 160 beside it, where today it drops to 142.
  - With a business height, the registry number would put every copy at the wrong height.
- **The wall shelf** keeps its own 142 cm. It is placed and sized by itself, is not a size kind, and has no parameter.
- **The `elevation > 0` readers** stay as they are: a business height is above 100 cm, so "does it hang" does not
  change.
- **`kitchen-fitting-renderer.ts:88`** keeps the registry height for the handle edge. It only matters near 110 cm, far
  from any wall unit.
- **Sinks and hobs.** A sink or hob is still added at the registry's 90 cm. Whether one stays on top of a taller run's
  worktop is recorded for B52, which owns the worktop.

### 7. Catalog checks: starting sizes inside the limits

The checks run in `CATALOG_CHECKS` order: `startingSizesFitSizeLimits`, then `offeredPresetsFitSizeLimits`.

- **`startingSizesFitSizeLimits`**: for every size kind and axis, the starting size for the kind's furniture kind
  (wardrobe or kitchen) must lie inside the business's limits for that kind. The starting size is the business default,
  else the registry's. Take the furniture kind from the kind's new design (`furnitureModule(…).key`), never a typed
  literal.
  - **The business set a default outside its limits:**
    - path: `parameters.<kind>Default<Axis>.defaults.<furniture>`;
    - message: `<v> cm is outside <Kind name> <widths|heights|depths> <lo>–<hi> cm (parameters.<limit key>): a new one would not fit its own limits`.
  - **The registry start is outside the limits:**
    - path: `parameters.<limit key>.defaults.<furniture>`;
    - message: `a new <Kind name> starts <v> cm <wide|high|deep>, outside <Kind name> <widths|heights|depths> <lo>–<hi> cm: set parameters.<kind>Default<Axis> inside it or widen the limit`.
  - As in B15, `<lo>`/`<hi>` show the platform's end where a side is not set.
- **`offeredPresetsFitSizeLimits`** now reads `presetStartingSize`. It reports a preset only on an axis where that size
  differs from its unit's starting size: its own size, a business preset size, or an appliance that kept its width.
  The unit's own start is reported once, by the check above. B15's message text stays as it is.
- **B15's test** "stamping skips a limit the new piece does not fit" now resolves `baseUnitMinWidth 700` into the second
  message. Change the test to assert that problem. Keep the stamp's `does-not-fit` skip covered: stamp a 50 cm unit
  (`createKitchenDesign` then `startAt`) under a 600 minimum.

### 8. The sample studios

`tests/fixtures/businesses/joinery.json` gains these defaults; update its README:

| Parameter | Default |
|---|---|
| `wardrobeDefaultWidth` | `{ wardrobe: 2400 }` |
| `wardrobeDefaultHeight` | `{ wardrobe: 2400 }` |
| `baseUnitDefaultHeight` | `{ kitchen: 920 }` |
| `upperUnitElevation` | `{ kitchen: 1500 }` |
| `cornerPresetWidth` | `{ kitchen: 900 }` |

- They lie inside joinery's limits (wardrobes at most 300 × 260; no kitchen limits).
- kitchen-studio is not changed: its tests assert today's 88 cm units, and its base width limits stay B15's example.

### 9. Tests

- **`tests/architecture/parameter-starting-sizes.test.ts`** (no catalog installed):
  - the 23 keys, labels, platforms, fallbacks and order (after the fitting heights, before the size limits);
  - the `readAtCreation` rules of `defineParameter`;
  - `startAt` on both modules, with the dishwasher, hood and corner widths and the re-share numbers below;
  - the stamp's `own` argument;
  - every message of decision 7, through `resolveCatalog` with inline profiles;
  - the public table above, unchanged, and a duplicated raised wall unit.
- **`tests/architecture/business-starting-sizes-joinery.test.ts`** (installs joinery): the acceptance rows, through
  `createSceneCommands` and `createEditorState`.
- **The key lists** in `parameters.test.ts`, `parameter-limits.test.ts`, `business-profile.test.ts` and
  `parameter-assign.test.ts` take the new keys from the exported arrays, as B15's do.
  - `parameter-assign.test.ts` may skip a starting size refused with `does-not-fit`, as it does for B50 and B15.
  - Say in the PR which tests changed beyond the key lists, and why.

## Work, in ordered commits

1. **Move `widestWidth`'s rule** into `kitchen/kitchen-fit.ts`, with `limitWidth` calling it. Make `shareHeight` take a
   clamp and export `reshareKitchenContents`. No behaviour change: the kitchen tests and golden pass unchanged.
2. **`readAtCreation`** in the parameter types and registry, with its tests.
3. **`FurnitureModule.startAt`** on both modules, and `placeNearKitchenRun` reading the cabinet's `y`, with the
   duplicate test.
4. **The 23 generated parameters**, registered between the fitting heights and the size limits, and the B07 filter.
5. **`catalog/starting-values.ts`**, the stamp's `own` argument and the kitchen command.
6. **The catalog checks** (decision 7), with B15's test changed as it says.
7. **The joinery values**, the two new test files, and the docs:
   - `docs/business-studios.md` and `docs/furniture.md` (new pieces' sizes);
   - `docs/adding-a-parameter.md` (`readAtCreation`);
   - `CLAUDE.md` "Where a change goes", if a row changes;
   - the fixtures README;
   - the plan's B51 *As built*.

## Acceptance criteria

- [ ] **Joinery, installed** (`business-starting-sizes-joinery.test.ts`):

  | Action | Result |
  |---|---|
  | `createEditorState()` | 240 × 240 × 60, plinth 12; `sizeLimitsMm` still `{ kind: 'wardrobe', w: { max: 3000 }, h: { max: 2600 } }` |
  | `addCabinet()` | a wardrobe at 240 × 240 × 60 |
  | `addKitchenUnit('drawers')` | 60 × 92 × 58, plinth 12; `pan 28.65, pan 28.65, cutlery 19.1` (inside 76.4) |
  | `addKitchenUnit('oven-under')` | 92 high; `cutlery 14.79, oven 60` |
  | `addKitchenUnit('dishwasher')` | 60 × 92; `dishwasher 76.4` |
  | `addKitchenUnit('base')` | 60 × 92 × 58, empty |
  | `addKitchenUnit('corner')` | 90 × 92 × 58; `corner 76.4` |
  | `addKitchenUnit('upper')` | 60 × 70 × 35, hanging at `y` 150 |
  | `addKitchenUnit('lift')` | 80 × 40, at 150: its own size is kept |
  | `addKitchenUnit('tall')` | 60 × 219, as today |
  | `addKitchenUnit('shelf')` | at 142 |

- [ ] **The stamp, inline profiles:**
  - `baseUnitDefaultWidth { kitchen: 900 }`: a new plain base unit is 90 wide; a new dishwasher unit stays 60 with
    `skipped: [{ key: 'baseUnitDefaultWidth', value: 900, reason: 'does-not-fit' }]`.
  - `upperUnitDefaultWidth { kitchen: 900 }`: a new wall unit is 90 wide, a new lift-up unit stays 80, and a new hood
    unit is 60. A hood's width is the preset's own: the unit default does not reach it.
  - Adding `hoodPresetWidth { kitchen: 900 }`: a new hood unit is 90.
  - `baseUnitDefaultHeight 900` with `baseUnitMinHeight 900`: a new drawer unit is 90 high **and** saves
    `sizeLimitsMm.h.min` 900. The limit is stamped after the size.
- [ ] **The catalog**, each through `resolveCatalog`:

  | Profile | Result |
  |---|---|
  | `baseUnitDefaultWidth { kitchen: 1000 }`, `baseUnitMaxWidth { kitchen: 900 }` (only `base` offered) | refused at `parameters.baseUnitDefaultWidth.defaults.kitchen` with `100 cm is outside Base cabinet widths 15–90 cm (parameters.baseUnitMaxWidth): a new one would not fit its own limits` |
  | `baseUnitMinWidth { kitchen: 700 }` (corner offered) | refused at `parameters.baseUnitMinWidth.defaults.kitchen` with `a new Base cabinet starts 60 cm wide, outside Base cabinet widths 70–150 cm: set parameters.baseUnitDefaultWidth inside it or widen the limit` |
  | `cornerPresetWidth { kitchen: 950 }`, `baseUnitMaxWidth { kitchen: 900 }` (corner offered) | refused with `offers Corner pull-out at 95 cm wide, outside Base cabinet widths 15–90 cm (parameters.baseUnitMaxWidth): leave it out or widen the limit` |
  | `cornerPresetWidth { kitchen: 900 }`, `baseUnitMaxWidth { kitchen: 900 }` (corner offered) | resolves |
  | `wardrobeDefaultWidth { kitchen: 2400 }` | `this parameter does not apply to this kind` |

- [ ] **The registry:** `PARAMETERS.length` is 115; the 24 size limits are still last. A `readAtCreation` definition with
      the piece level, with `assign` or with a field throws.
- [ ] **Public app unchanged:**
  - every row of the public table and every `KITCHEN_PRESETS` entry, created and stamped on the platform, is byte for
    byte as at `3a943647`;
  - a new wall unit hangs at 142;
  - golden, buildability, the saved-file hash, the baseline hashes and the B07 table pass.
  - The only difference is the duplicated raised wall unit (decision 6), tested.
- [ ] **Guards:**
  - no runtime cycle through `parameters.ts`;
  - `src/app/worker.ts` does not reach `active-catalog.ts`;
  - no `activeCatalog()` in `src/application`;
  - `check:architecture` passes with no baseline number raised.

## Verify

```sh
npm run typecheck && npm run typecheck:editor
npm run check:architecture && npm run check:boundaries
node --import tsx --test tests/architecture/parameter*.test.ts tests/architecture/business-*.test.ts \
  tests/architecture/stamp-*.test.ts tests/architecture/*-joinery.test.ts tests/architecture/kitchen*.test.ts \
  tests/architecture/sketch-*.test.ts tests/architecture/design-spec*.test.ts tests/architecture/golden.test.ts \
  tests/architecture/buildability.test.ts
node --import tsx --test tests/resize-target.test.cjs tests/size-slider-session.test.cjs
```
The D13 test "Vite dev middleware chain enforces business routing…" fails in cloud sessions with `fetch failed`, on the
base too. Name it if you run the whole suite.

## Report

In the PR body:
- `Worker session: <id>`;
- each acceptance criterion with its evidence (test name, numbers);
- the cycle probe's module count;
- every difference from this handoff, with its reason;
- what was not verified (no browser run is expected: B51 changes no markup).
