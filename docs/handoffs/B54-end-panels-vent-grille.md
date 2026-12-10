# Handoff B54 · End panel thickness and the vent grille's size, from the business

## Context in three sentences

A kitchen end panel added with no thickness of its own is as thick as the carcass board (`wardrobePanelThickness`),
in four places, and the vent grille under a fridge has no size until someone types both its width and its height. B54
gives both a **business value**, stamped on each new kitchen unit like B14's and B52's whole-mm values, so a studio that
makes 22 mm end panels and fits 600 × 80 mm grilles gets them without typing. It also folds the two copies of "is there a
panel on this side, and how wide" into one function.

This task was split from B52 (decided by the orchestrator, 2026-12-10). The design below is decided by the orchestrator
(2026-12-10) and written into the plan's B54 section.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): D4, D5, D10 and D13, **Rules for every task**, then **B54**, and the *As built*
   notes of B14, B51 and B52.
3. [B52](B52-worktop-overhang.md): the model for a whole-mm kitchen value on `Construction` with no editor field
   (`worktopOverhang`, `kitchen/worktop-values.ts`, `make/construction-fields.ts`).
4. [Adding a parameter](../adding-a-parameter.md), [Business studios](../business-studios.md),
   [Furniture](../furniture.md).

## Branch

Start from `feature/business-studios` at `33291411` or later. Name the branch `claude/biz-B54-end-panels-vent-grille` and
open the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 33291411 HEAD && echo ok
npm run check:architecture   # passes: 925 files, 82 older entries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts \
  tests/architecture/business-profile.test.ts tests/architecture/kitchen.test.ts tests/architecture/kitchen-runs.test.ts \
  tests/architecture/kitchen-registries.test.ts tests/architecture/room-pieces.test.ts \
  tests/architecture/stamp-kitchen-studio.test.ts tests/architecture/worktop-overhang.test.ts   # 110 pass
```

## Scope and compatibility

In scope:
- **`endPanelDefaultThickness`**: the thickness an end panel takes when it is added with no thickness of its own. One
  whole-mm parameter, business and piece level, no editor field. A kitchen unit with a carcass saves it in
  `design.construction.endPanelThicknessMm`. An End/Separator pane unit's thickness is its width, so on that unit the
  parameter reads and writes `w`.
- **`ventGrilleWidth` and `ventGrilleHeight`**: the size a vent grille takes when it is switched on. Whole mm, business
  and piece level, no editor field, saved in `design.construction.ventGrilleWidthMm` / `ventGrilleHeightMm` on a kitchen
  unit with a carcass. The width's platform range is the grille hardware entry's sizes.
- **One panel-side function**: `kitchen-runs.ts`'s `sidePanel` is a second copy of `panelAtSide` (`end-panels.ts`).
  One function, in a leaf both can import.
- The panel and vent parameters keep their `piece` level and their Size fields (`leftPanelThickness`,
  `rightPanelThickness`, `ventilationWidth`, `ventilationHeight`): what a person types still wins.

Out of scope (write each one in the plan's B54 *As built* or Known limits):
- **An end panel's thickness as a board stock (D4).** An end panel takes its unit's carcass material at any width up to
  10 cm (the Size field allows it today; a panel may be laminated or mitred). A business value does not check that the
  carcass material comes in that thickness. Record it as a known gap in the plan, under B54, for a later task.
- **A grille on a unit without a fridge.** The command accepts `ventilationWidth` on any kitchen cabinet today (the
  field shows only on fridge units). B54 does not change that.
- **Adding a grille or a panel by itself.** A business value never adds a panel or a grille: it only sizes one that a
  person adds.
- **Restamping.** A unit made before the business set a value keeps none (the platform's behaviour), as every stamped
  value does.

What must not change: the public app. With no business value:
- an end panel added beside a unit is the carcass board, 1.8 cm;
- a standalone End/Separator pane is 1.8 cm;
- switching a grille on sets only the size that was typed (the other stays 0, so no grille is drawn until both are set).

Golden, buildability, the baseline hashes, B07's table (it gains rows only for the new parameters) and the saved-file
hash pass unchanged.

## What exists today (verified at `33291411`)

**Panels.**
- `src/domain/kitchen/end-panels.ts`:
  - `sidePanelThickness` (`:20-22`) returns a side's explicit width, else a width from the older `endPanelSides` /
    `endPanelThickness` fields, else 0. A listed side with no `endPanelThickness` is `wardrobePanelThickness(d)`.
  - `endPanelThickness` (`:23-24`) is the older "both sides" reading.
  - `panelAtSide` (`:28-34`) gives `{ width, configured }`, with the same carcass fallback.
  - `endPanelDesign(source, side, width = sidePanelThickness(source, side) || wardrobePanelThickness(source))`
    (`:64-72`) is the design of a panel beside `source`. It clones `source`, then clears the panel and vent fields.
- `src/domain/kitchen/kitchen-runs.ts:55-60` `sidePanel` repeats `panelAtSide` as `{ w, cfg }`. It is used by
  `jointReserve`. `end-panels.ts` imports `kitchen-runs.ts` (`unitAxes`, `RUN_TOLERANCE`), so `kitchen-runs.ts` cannot
  import `end-panels.ts`: that would be a cycle.
- Readers of these:
  - `sidePanelThickness`: `installation-layout.ts:35-36, 96`, `kitchen-parameters.ts:93, 100` (the Size fields'
    fallbacks) and `application/commands/kitchen-construction.ts:58-63`.
  - `panelAtSide`: `panel-clearance.ts:27`.
  - `endPanelDesign`: `automatic-installation.ts:30` (a filler, with its own width) and
    `application/commands/kitchen-commands.ts:105`.
- **Adding an End/Separator pane:**
  - With a cabinet selected, `addKitchenUnit('end-panel')` (`kitchen-commands.ts:102-111`) builds
    `endPanelDesign(anchor.state, side)` beside it and returns `add(panel)`. It is **not stamped**: it returns before
    `stampNewPiece` at `:115`.
  - With nothing selected, it is the registry design (`w` 1.8, `kitchen-units.ts:43`), stamped at `:115`.
- **Public baseline, probed:** a base unit, then `addKitchenUnit('end-panel')`, gives a pane at x 30.9, `w` 1.8, d 58,
  h 86. `setKitchenConstruction('rightPanelThickness', 1.8)` on the base unit returns true.
- The panel parameters (`kitchen-parameters.ts`):
  - `END_PANEL` `{ 0–10 cm }` (`:88`);
  - `LEFT_PANEL_THICKNESS` / `RIGHT_PANEL_THICKNESS` (`:90-103`, `piece`, with a field);
  - `END_PANEL_THICKNESS` (`:105-111`, `piece`, `field: false`, the older both-sides value).
  - All three use `appliesTo: isKitchenCarcass` (`make/board-values.ts:42`).
- `application/commands/kitchen-construction.ts:55-160` keeps a unit's panel and its neighbour's shared panel in step
  (`sharedEndPanels`, `syncedPartners`). B54 does not change what it syncs. A typed value is still `requested`.

**Vent grille.**
- `VENTILATION_WIDTH` (`kitchen-parameters.ts:169-177`, 0–150 cm, at most the unit's width) and `VENTILATION_HEIGHT`
  (`:179-187`, 0–30 cm, at most the plinth). Both are `piece` level with fallback 0 and
  `appliesTo: cabinet(d) && hasFridge(d)`.
- They have no `assign`, so `setKitchenConstruction` writes `state[key] = requested`.
- `ventilationGrille(d)` (`kitchen/ventilation.ts`) draws a grille only when both are above 0 and inside the unit and
  plinth.
- `manufacturing-validation.ts:135` flags a grille with one size set.
- **Public baseline, probed:** `addKitchenUnit('fridge-under')` (w 60), then `ventilationWidth` 45, gives width 45,
  height unset and no grille. Then `ventilationHeight` 6 gives a grille `{ width 45, height 6, y0 1, y1 7 }`.
- The hardware entry `VENT_GRILLE_ENTRY` (`hardware/kitchen-hardware.ts:306-325`) has `sizesMm: [450, 600]` (`:312`).
  `kitchen-hardware.ts` imports only types.

**The model to follow.** B52's `WORKTOP_OVERHANG` (`kitchen-parameters.ts:160-167`):
- whole mm on `Construction`, its range in `KITCHEN_CONSTRUCTION_MM` (`make/make-construction.ts:109`, inside
  `MM_RANGES`);
- `saveField` / `savedField` from `make/construction-fields.ts`;
- a codec entry `construction('<key>')` (`project-codec.ts`, beside `worktopOverhangMm`);
- a leaf reader `kitchen/worktop-values.ts`.

## Decisions

1. **The panel's default thickness: `endPanelDefaultThickness`.**
   - Unit mm. Platform `KITCHEN_CONSTRUCTION_MM.endPanelThicknessMm = { min: 1, max: 100, step: 1 }`: END_PANEL's range
     without 0, because a default of "no panel" means nothing.
   - Levels `['business', 'piece']`, `field: false`, group `kitchen`, label "End panel thickness", fallback
     `wardrobePanelThickness(d) * 10`.
   - `appliesTo`: `isKitchenCarcass(d)`, or an End/Separator pane unit (`installationKind(d) === 'end-panel'`).
   - `saved` / `assign`:
     - on a pane unit, `Math.round(d.w * 10)` / `{ ...d, w: mm / 10 }`;
     - on a carcass unit, `savedField` / `saveField('endPanelThicknessMm', isKitchenCarcass)`.
     - Write this one parameter's two meanings in its doc comment: a pane's thickness is its width.
   - Register it right after `END_PANEL_THICKNESS` in `KITCHEN_PARAMETERS`. Leave it out of `KitchenConstructionKey`,
     as B52 did for the overhang.
   - The reader is `endPanelWidthOf(d)` (cm) in a new leaf, `kitchen/panel-values.ts`: the saved mm / 10, else
     `wardrobePanelThickness(d)`. The leaf imports `wardrobe/carcass` and types only.
2. **One panel-side function, in the leaf.**
   - Move `sidePanelThickness`, `endPanelThickness` and `panelAtSide` from `end-panels.ts` to `panel-values.ts`, and
     update their importers (a move-only commit, before decision 1's reader).
   - Then their carcass fallback becomes `endPanelWidthOf(d)`.
   - `kitchen-runs.ts` drops `sidePanel` and calls `panelAtSide` (`{ width, configured }` in `jointReserve`).
   - `endPanelDesign`'s default width becomes `sidePanelThickness(source, side) || endPanelWidthOf(source)`. The panel
     it makes drops `construction.endPanelThicknessMm`, `ventGrilleWidthMm` and `ventGrilleHeightMm`, as it already
     clears the panel and vent fields. The pane's own thickness is its `w`.
3. **Where the panel value reaches a new panel.**
   - The anchored pane (`kitchen-commands.ts:105`) takes `endPanelDesign(anchor.state, side)`. The anchor carries its
     own stamped value, so the pane needs no stamp.
   - The standalone pane is stamped at `:115`, and the parameter sets its `w`.
   - A legacy `endPanelSides` side with no thickness reads `endPanelWidthOf`.
   - The Size fields' fallbacks (`sidePanelThickness`) still show 0 for a side with no panel. A typed width wins
     everywhere.
4. **The grille's size: `ventGrilleWidth` and `ventGrilleHeight`.**
   - Unit mm. Platforms in `KITCHEN_CONSTRUCTION_MM`:
     - `ventGrilleWidthMm`: `{ min: Math.min(...VENT_GRILLE_ENTRY.sizesMm), max: Math.max(...VENT_GRILLE_ENTRY.sizesMm), step: 1 }`
       (450–600). Read from the entry; never retype it.
     - `ventGrilleHeightMm`: `{ min: 10, max: 300, step: 1 }` (`VENTILATION_HEIGHT`'s 30 cm). There is no hardware
       height; write the reason.
   - Levels `['business', 'piece']`, `field: false`, `appliesTo: isKitchenCarcass`. The whole kitchen carcass takes it,
     not only fridge units, so a unit given a fridge later still has the size.
   - Fallbacks are the entry's largest width (600) and 100 mm. No code applies these fallbacks: see decision 5.
   - Register both right after `VENTILATION_HEIGHT`.
5. **Switching a grille on.**
   - In `setKitchenConstruction`, the grille is switched on when the key is `ventilationWidth` or `ventilationHeight`,
     the unit had no grille (both sizes 0 or unset), and the request is above 0.
   - Then the other size takes the unit's **saved** grille size (`savedField`, never `param()`'s fallback), fitted to the
     unit. The width is at most `state.w`; the height is at most `plinthOf(state)`.
   - The typed size stays as typed.
   - A unit that saves none (the public app) behaves as today.
   - Put the rule in one domain function, `grilleSwitchedOn(state, key, requested)` in `kitchen/ventilation.ts`. It
     returns the other size or undefined, and the command calls it.
6. **Joinery fixture:** `endPanelDefaultThickness { kitchen: 22 }` (its carcass is 19 mm, so a test tells them apart),
   `ventGrilleWidth { kitchen: 600 }`, `ventGrilleHeight { kitchen: 80 }`.

Check the cycle probe after decisions 1 and 4:
- `make-construction.ts` importing `kitchen-hardware.ts` must not close a cycle;
- `parameters.ts` has 0 cycles;
- `src/app/worker.ts` does not reach `active-catalog.ts`.

## Work, in order

1. Move `sidePanelThickness`, `endPanelThickness` and `panelAtSide` to `kitchen/panel-values.ts`; `kitchen-runs.ts` uses
   `panelAtSide`. A move only: every test passes unchanged.
2. `endPanelDefaultThickness`: the `Construction` field, its range, the codec entry, the parameter, `endPanelWidthOf`,
   and the fallbacks of decision 2. Update `fixed-constants.json` for any constant it classifies.
3. `ventGrilleWidth` / `ventGrilleHeight`, `grilleSwitchedOn` and the command change.
4. The joinery fixture, tests and docs: `business-studios.md`, `furniture.md` Known limits, the fixtures README,
   `adding-a-parameter.md` if its table names the kitchen `Construction` fields, and the plan's B54 *As built*.

## Acceptance criteria

**Public, in tests:**
- A base unit, then `addKitchenUnit('end-panel')`: a pane at `w` 1.8.
- A standalone pane: `w` 1.8.
- A fridge-under unit, `ventilationWidth` 45: height unset, no grille, as today.
- The new parameters fall back to 18, 600 and 100 mm, and nothing applies the grille fallbacks.

**Joinery installed** (its own test file):
- A new base unit has `construction.endPanelThicknessMm` 22, `ventGrilleWidthMm` 600 and `ventGrilleHeightMm` 80.
- With it selected, `addKitchenUnit('end-panel')` gives a pane `w` 2.2, at x 30 + 1.1 = 31.1.
- A standalone pane is 2.2.
- A unit typed to a right panel of 1.8 keeps 1.8.
- A fridge-under unit: `ventilationWidth` 45 gives height 8 and a grille 45 × 8. Typing `ventilationHeight` 6 first
  instead gives width 60 at most (the unit is 60 wide): a grille 60 × 6.
- A unit that already has a grille keeps its other size when one is changed.

**Inline profile** with only `endPanelDefaultThickness { kitchen: 25 }`: the derived panel of a legacy design with
`endPanelSides: [1]` and no thickness is 2.5 wide.

**Saved project:** `endPanelThicknessMm` and the grille sizes survive a save and load. A project with none reads the
fallbacks.

**Guards:**
- `PARAMETERS` grows by 3 (116 → 119).
- One panel-side function: no `sidePanel` left in `kitchen-runs.ts`.
- `check:architecture` and `check:boundaries` pass.
- The cycle probe and the reach script pass.
- Golden, buildability and the hashes are unchanged.

## Tests to run and what to report

Run the base-check list, the new test files, golden, buildability, `installation-precision`, `millwork-precision`,
`corner-joints`, `corner-widths`, `technical-drawings`, `professional-drawings`, both typechecks, `check:architecture`
and `check:boundaries`.

The PR body must have:
- `Task: B54` and `Worker session: …`;
- every acceptance criterion with its evidence;
- the differences from this handoff, with reasons;
- what was not verified.
