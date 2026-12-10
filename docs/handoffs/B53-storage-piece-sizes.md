# Handoff B53 · Storage piece sizes and limits, from the business

## Context in three sentences

A chest of drawers, a sideboard, a TV unit and a shoe cabinet (`PIECE_PRESETS`) start at the size their preset declares
and may take any wardrobe size, whatever the business wants. B15 and B51 gave every **size kind** (the wardrobe, each kitchen
cabinet unit) six limits and three starting sizes as generated parameters. B53 makes each storage piece a size kind of
its own, so the same generators give it the same nine parameters, and it makes a new storage piece get them through the
one stamp every new piece goes through.

This task was split from B15 (decided by the orchestrator, 2026-12-10). The design below is decided by the orchestrator
(2026-12-10) and written into the plan's B53 section.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): D3, D10 and D13, **Rules for every task**, then **B53**, and the *As built*
   notes of B15 and B51.
3. [B15](B15-unit-size-limits.md) and [B51](B51-default-unit-sizes.md): the size kinds, the generated limits and starting
   sizes, `startAt`, `stampNewPiece(design, catalog, own)` and the catalog checks.
4. [Adding a parameter](../adding-a-parameter.md), [Business studios](../business-studios.md),
   [Furniture](../furniture.md).

## Branch

Start from `feature/business-studios` at `ffeb11b4` or later. Name the branch `claude/biz-B53-storage-piece-sizes` and
open the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor ffeb11b4 HEAD && echo ok
npm run check:architecture   # passes: 926 files, 82 older entries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/parameter-size-limits.test.ts tests/architecture/parameter-starting-sizes.test.ts \
  tests/architecture/business-profile.test.ts tests/architecture/business-size-limits-kitchen-studio.test.ts \
  tests/architecture/room-pieces.test.ts tests/architecture/stamp-creators.test.ts   # 96 pass
```
Before you open the PR, merge `origin/feature/business-studios` into your branch, so the PR's diff shows only B53 (the
plan's B53 row in the Overview table belongs to the orchestrator: never edit it).

## Scope and compatibility

In scope:
- **A size kind per storage piece**, generated from `PIECE_PRESETS` (no list of presets anywhere): `chestPiece`,
  `sideboardPiece`, `tvUnitPiece`, `shoeCabinetPiece`. B15's generator then gives each one its six limits
  (`chestPieceMinWidth` … `chestPieceMaxDepth`) and B51's its three starting sizes (`chestPieceDefaultWidth|Height|Depth`).
  36 new parameters: 119 → 155.
- **One creation path**: a new storage piece is a storage piece *before* it is stamped, so the one stamp applies its own
  kind's values. Today it is stamped as a wardrobe, then resized to its preset and named.
- **Reset** (`resetCabinetState`) stamps a storage piece as itself, so it keeps its own limits.
- The catalog checks of B15 and B51 cover the new kinds through `SIZE_KINDS` and `newDesigns()`.
- **The size words in the preset descriptions** ("80 × 90 cm") come out: they copy `size` and would be wrong under a
  business (decided by the orchestrator, 2026-12-10). The Add sheet's hover title then reads "Chest of drawers · Drawers
  for a bedroom". Showing the business size on the card needs the starting size in `CatalogPort`; it is left to B23,
  which makes the Add sheet read the offered presets.

Out of scope (write each one in the plan's B53 *As built*):
- **Which storage pieces a business offers.** The Add sheet lists every `PIECE_PRESETS` entry and ignores the
  `piece-presets` collection. That is B23's ("Add item, the Cabinets panel and starter links show only those").
- **Own storage presets (B23).** The size kinds are generated from the platform's `PIECE_PRESETS`. An own preset has no
  kind of its own. Write in the plan's B23 section that B23 must give it one: the kind of the platform preset it is
  based on, or a kind generated from it.
- **The Sketch catalogue.** `sketch-catalog.ts:44` draws the storage templates at the registry's preset sizes. A business
  size does not reach a Sketch template (B23 owns the Sketch catalogue).
- **Auto design** plans whatever size the piece has. Nothing changes there.

Must not change in the public app:
- A new chest, sideboard, TV unit or shoe cabinet has the same design as before B53 (deep-equal state), from each of the
  three creators (Add sheet, `addPiece`, starter link).
- A wardrobe is unchanged: its kind, limits, starting size and every golden fixture.
- One intended change: **a TV unit may be resized back down to 50 cm**. Today it is made 50 cm high but its range starts
  at 60 (`resizeHeightMinimum`), so a typed 55 becomes 60 and it can never return to 50. See Decisions 2.

## What exists today (verified at `ffeb11b4`)

- **Size kinds** `furniture/size-kinds.ts`:
  - `WARDROBE_KIND` (`:35`), `SIZE_KINDS` (`:41`: the wardrobe, then each kitchen cabinet unit).
  - `sizeKindOf` (`:58`) returns undefined for a design with a `piecePreset`.
  - `SizeKindKey` is `'wardrobe' | \`${CabinetUnit['key']}Unit\``.
- **Starting sizes** `furniture/starting-size-parameters.ts`:
  - `registryStart` (`:47`) is a new wardrobe's size, or its kitchen unit's.
  - `CamelCase` / `camelCase` (`:25-26`) are private here.
- **Limits** `furniture/size-limit-parameters.ts` gives six parameters per `SIZE_KINDS` entry, saved in one
  `construction.sizeLimitsMm { kind, w?, h?, d? }` record. The reader is `furniture/size-limit-values.ts`
  (`savedSizeLimitMm`, `narrowSizes`), and a record of another kind is ignored.
- **The wardrobe module** `wardrobe/wardrobe-module.ts`:
  - `sizes` (`:13`) is the wardrobe range for every wardrobe-product design, storage pieces included: w 20–600; h from
    `resizeHeightMinimum(design)` (60 under 180 cm, else 180) to 300; d 15–90.
  - `newDesigns` (`:20`) is `[createInitialDesign()]` only.
- **Presets** `furniture/piece-presets.ts`:
  - `PIECE_PRESETS` (`:28`) sizes: chest 80 × 90 × 45, sideboard 180 × 75 × 45, TV unit 200 × 50 × 40, shoe cabinet
    80 × 120 × 35.
  - `presetSize(id)` (`:72`) returns `{ w, h, d, preset }`.
- **Creation** `application/commands/cabinet-piece-commands.ts` `addCabinet`, in this order:
  - `initialDesign()` (`:70`) is `createEditorState()` (`application/projects/editor-state.ts:13`): a new wardrobe,
    **stamped as a wardrobe** (wardrobe starting size, wardrobe limits record).
  - Then the requested `w`/`h`/`d` overwrite it (`:72`).
  - Then it is placed (`placeCreatedCabinet`, which pretends the preset at `place-created-cabinet.ts:25-28` so the
    wardrobe limits it was stamped with do not refuse it).
  - Only then does `applyPiecePreset` (`piece-preset-commands.ts`) set `doors`, `profile`, `piecePreset` and the name
    (`:92`).
- **The three creators** all pass `presetSize(id)`:
  - the Add sheet (`add-menu-presenter.js:70`);
  - the starter link (`build-starter-design.ts:19`);
  - `addPiece` (`piece-commands.ts:318`, for any non-kitchen id; `presetSize` of an unknown id is `{}`).
- **Reset** `resetCabinetState` (`editor-state.ts:19`): the wardrobe module has no `reset`, so a storage piece takes
  `initialDesign()`, a wardrobe-stamped state, including its `construction`. Under B53 that would drop the piece's own
  limits.
- **Business defaults are keyed by furniture kind.** A storage piece is `wardrobe` (`furnitureModule(piece).key`), so
  `chestPieceDefaultWidth` is set under `defaults.wardrobe`. `checkParameterChoice` (`catalog/business-profile.ts:79`)
  refuses a default for a kind whose `newDesigns()` has no piece the parameter applies to. It also checks a business
  range against every new design of a kind (`:92`).
- **Catalog check** `startingSizesFitSizeLimits` (`catalog/catalog-checks.ts`) finds a kind's new piece through
  `module.newDesigns()`.
- **Probe at `ffeb11b4`** (public app; `setCabinetSize` clamps into the range):

  | Preset | Size made | `sizes(state)` | `setCabinetSize('h', 55)` |
  |---|---|---|---|
  | chest | 80 × 90 × 45 | w 20–600, h 60–300, d 15–90 | 60 |
  | sideboard | 180 × 75 × 45 | same | 60 |
  | TV unit | 200 × 50 × 40 | same | 60 |
  | shoe cabinet | 80 × 120 × 35 | same | 60 |

  A value outside the range is clamped into it (`setCabinetSize`, `cabinet-piece-commands.ts:174`). It returns false only
  when the clamped value is the size already there.

## Decisions

1. **The kinds, generated from `PIECE_PRESETS`**, appended to `SIZE_KINDS` after the kitchen cabinet units, in preset order.
   - Key: `${camelCase(preset.id)}Piece`. Move `CamelCase` / `camelCase` from `starting-size-parameters.ts` to
     `size-kinds.ts` and import them back: one copy.
   - Name: the preset's name.
   - New optional field `preset: PiecePresetId` on `SizeKind`.
   - `SizeKindKey` gains `` `${CamelCase<PiecePresetId>}Piece` ``.
   - `sizeKindOf(design)`: a wardrobe-product design with a `piecePreset` gets the kind whose `preset` matches. An
     unknown preset gets undefined, as today.
2. **A storage kind's platform** is the wardrobe's, except its lowest height. That is the lower of `MIN_FITTED_HEIGHT`
   (60) and the preset's own height, so the TV unit's platform starts at 50. The other three keep 60.
   - In `WARDROBE_MODULE.sizes`, a storage piece's lowest height is `resizeHeightMinimum(design)`, replaced by its kind's
     platform minimum only when that reading is `MIN_FITTED_HEIGHT`. A storage piece taller than 180 keeps 180 as today;
     only the TV unit gains 50–60.
   - Keep the wardrobe's own expression for a wardrobe, unchanged.
   - Read the platform from the kind, never a second copy of the numbers.
3. **The starting size** of a storage kind is its preset's `size` (`registryStart`: `kind.preset ?
   piecePreset(kind.preset)!.size[axis] : …`). The fallbacks are then 800/900/450 mm for the chest, and so on.
4. **One creation path.**
   - Add a domain function `createPresetDesign(id: PiecePresetId): EditorDesign`, next to `createInitialDesign`. It is
     `createInitialDesign()` with the preset's `size`, `doors`, `profile` (`presetProfile`) and `piecePreset`.
     `applyPiecePreset` keeps only the naming (`cabinet.name`), and its design part goes into this function.
   - `createEditorState(preset?: PiecePresetId)` stamps `createPresetDesign(preset)` when a preset is given.
   - The scene commands' `initialDesign` option becomes `(preset?: PiecePresetId) => EditorState`.
   - `addCabinet` builds `initialDesign(size.preset)`: the stamp starts the piece at its kind's business size through
     `WARDROBE_MODULE.startAt` and saves its kind's limits record.
   - The creators pass only the preset: replace `presetSize(id)` with `presetChoice(id)`, returning `{ preset }` for a
     known preset, else `{}`. Nothing then overwrites the stamped size.
   - To keep today's placement (a preset's size is exact, never shrunk to the room), `addCabinet` treats a preset piece's
     stamped `w`/`h`/`d` as the requested size it hands to `placeCreatedCabinet`.
   - Remove the pretend-preset in `place-created-cabinet.ts:25-28`: the piece already is one.
   - **No second stamp**, and no stamp in the presentation.
5. **Reset** stamps the piece as itself: `resetCabinetState` calls `initialDesign(current.piecePreset)`.
6. **`WARDROBE_MODULE.newDesigns()`** returns the new wardrobe, then one `createPresetDesign(id)` per preset.
   - The B51 catalog check then finds each storage kind's new piece.
   - `checkParameterChoice` accepts `chestPiece…` defaults under `defaults.wardrobe`.
   - Check that no existing fixture or profile becomes invalid: a wardrobe parameter's business range is now also checked
     against the four storage pieces' values. Those values are the same as a new wardrobe's for every parameter that
     applies to both.
7. **Descriptions**: take the size words out of the four `description` strings (see Scope). Nothing else reads them.

## Work, in order

1. **Move only**: `CamelCase` / `camelCase` from `starting-size-parameters.ts` to `size-kinds.ts`, with the same names and
   no behaviour change.
2. **`createPresetDesign`**, and `applyPiecePreset` reduced to the naming.
   - Creation: `presetChoice` in place of `presetSize` at the three creators; `initialDesign(preset?)`; the stamped size
     as the requested size; the placement special case removed.
   - Reset: `initialDesign(current.piecePreset)`.
   - The public app must be unchanged at this commit. Add the test that compares each preset's new design, from each
     creator, with the design before B53.
   - Update `stamp-creators.test.ts` for the changed creation lines.
3. **The storage kinds** (Decisions 1–3, 6):
   - generated in `size-kinds.ts`, the TV unit's floor in `WARDROBE_MODULE.sizes`;
   - 36 new parameters, with the counts asserted in `parameters.test.ts` / `parameter-starting-sizes.test.ts`;
   - the public range table (`tests/fixtures/parameter-limits.json`) gains only the new rows.
4. **Descriptions** without size words.
5. **Joinery and docs.**
   - Joinery (`tests/fixtures/businesses/joinery.json`, under `defaults.wardrobe`): `chestPieceDefaultWidth` 1000,
     `chestPieceMaxWidth` 1200 and `tvUnitPieceDefaultHeight` 550. Describe them in its README.
   - Docs: `docs/business-studios.md` (the size kinds paragraph), `docs/furniture.md` (Known limits: the Sketch
     catalogue's sizes, offered presets), the plan's B53 *As built*, and B23's note on own presets' kinds.
   - Run the cycle probe below and report its numbers.

## Acceptance criteria

**Public app** (`tests/architecture/storage-piece-sizes.test.ts`):
- [ ] `SIZE_KINDS` keys end with `chestPiece`, `sideboardPiece`, `tvUnitPiece`, `shoeCabinetPiece`, and
      `sizeKindOf({ piecePreset: 'chest' })` is `chestPiece`.
- [ ] `PARAMETERS.length` is 155.
- [ ] The fallbacks: `param(chest, 'chestPieceDefaultWidth')` 800, `param(tv, 'tvUnitPieceDefaultHeight')` 500,
      `param(tv, 'tvUnitPieceMinHeight')` 500, `param(chest, 'chestPieceMinHeight')` 600, `param(chest,
      'chestPieceMaxWidth')` 6000.
- [ ] The kinds keep to themselves: `wardrobeDefaultWidth` does not apply to a chest, and `chestPieceDefaultWidth` does
      not apply to a wardrobe or a sideboard.
- [ ] From the Add sheet path (`addCabinet(false, 'regular', undefined, presetChoice(id))`), `addPiece({ family:
      'cabinet', id })` and `buildStarterDesign`, each preset's new design is deep-equal to the one at `ffeb11b4`.
      Record those four designs in the test, not a golden file. The sizes are chest 80 × 90 × 45, sideboard
      180 × 75 × 45, TV unit 200 × 50 × 40, shoe cabinet 80 × 120 × 35, with `construction.sizeLimitsMm` absent.
- [ ] The TV unit: `setCabinetSize('h', 55)` gives 55 (60 before B53), then `setCabinetSize('h', 45)` gives 50 (clamped
      to its lowest).
- [ ] The others: `setCabinetSize('h', 55)` on a chest still gives 60. A shoe cabinet resized to 200 still has 180 as its
      lowest height.
- [ ] A wardrobe is unchanged: `sizes` 20–600 / 180–300 / 15–90 at 230 cm high, and the golden tests pass unchanged.

**Joinery installed** (`storage-piece-sizes-joinery.test.ts`):
- [ ] A new chest is 100 × 90 × 45, with `construction.sizeLimitsMm` `{ kind: 'chestPiece', w: { max: 1200 } }`.
- [ ] `setCabinetSize('w', 130)` on it leaves w at 120.
- [ ] A new TV unit is 55 cm high; a new sideboard is 180 × 75 × 45.
- [ ] A new wardrobe is still 240 × 240 and is held to 300 cm wide.
- [ ] Reset on the chest keeps 100 wide and its `chestPiece` record.

**Catalog check** (inline profile, own file):
- [ ] `chestPieceDefaultWidth` 1300 with `chestPieceMaxWidth` 1200 is refused by `startingSizesFitSizeLimits`, naming
      `parameters.chestPieceDefaultWidth.defaults.wardrobe`.
- [ ] `chestPieceDefaultWidth` under `defaults.kitchen` is refused ("does not apply to this kind").

**Saved project:**
- [ ] A chest with its `chestPiece` record survives save and load.
- [ ] A project saved before B53 (a chest with a `wardrobe` record, or none) loads, and its chest takes the platform's
      storage range.

**Guards:**
- [ ] `check:architecture`, `check:boundaries`, `typecheck`, `typecheck:editor`.
- [ ] Golden, buildability, assembly-plan and engine unchanged; no hash refreshed.
- [ ] Cycle probe: esbuild metafile with packages external, on `src/domain/construction/parameters.ts` and
      `src/application/commands/scene-commands.ts`. Report the module counts before and after, with 0 new cycles.
      `size-kinds.ts` will import `piece-presets.ts`: check that this closes no cycle through `wardrobe/possessions.ts`
      or the furniture modules.
- [ ] The Worker graph (`src/app/worker.ts`) does not reach `active-catalog.ts`.

## Tests to run and what to report

- The base-check list above.
- The new files.
- `stamp-*`, `room-pieces`, `golden`, `buildability`, `assembly-plan`, `engine`, `sketch-*`, `business-profile*`,
  `parameter-*`, `configurability`, `piece-presets`, `features` (the starter links) and `stamp-joinery`.

In the PR body (`Task: B53`, `Worker session: session_…`):
- each criterion with its evidence;
- every difference from this handoff with its reason;
- what was not verified.
