# Handoff B56 · Registry finish-off: parameter groups, unique labels, values in the studio's unit

## Context in three sentences

The parameter registry (`src/domain/construction/`) holds 159 parameters, but it is not ready for a business to fill
in or for the admin (B42): 144 of them sit in a catch-all `boards` group and 15 in `kitchen`, two share the label
"Panel thickness", and only one has help text. Nothing says which values are lengths that follow the studio's length
unit and which are board stock thicknesses that stay in whole millimetres. B56 makes every entry admin-ready: a group
from a group registry, a unique label, help, and how its value is shown, with one presentation helper that converts a
value to the studio's unit and back.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): "First customer", **Rules for every task** (rule 15, the definition of done),
   then **B56** and **B42** (the admin that will draw its forms from what this task adds).
3. [docs/adding-a-parameter.md](../adding-a-parameter.md) and [Business studios](../business-studios.md), the parameter
   sections.
4. `src/domain/geometry/length-units.ts` and `src/presentation/editor/length-unit-state.ts`,
   `length-inputs.ts`: how the editor already shows lengths in a unit.

## Branch

Start from `feature/business-studios` at `a45ad273` or later. Name the branch `claude/biz-B56-registry-finish-off` and
open the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor a45ad273 HEAD && echo ok
npm run check:architecture   # passes: 929 files, 62 older entries
node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-*.test.ts \
  tests/architecture/business-profile*.test.ts
```

## Scope and compatibility

- **No behaviour change in the public app** except one label: the shelf/divider field's label changes (decision 3).
  Golden, buildability, baseline hashes and every parameter's key, range, fallback, saved format and stamp stay
  as they are. Profiles and saved designs are unchanged: groups, labels, help and `measure` are not saved anywhere.
- The kitchen Size panel shows exactly the nine fields it shows today, in the same order.
- The board thickness rows (`wardrobe-shelf-thickness.ts`) keep showing whole millimetres in every unit.
- Not here: the admin (B42), any new parameter, any new value in a profile.

## What exists today (verified at `a45ad273`)

- `ParameterDefinition` (`construction/parameter-types.ts:19-55`): `group: 'kitchen' | 'boards'` (line 45, a literal
  union), `label` ("the editor field's label, word for word"), optional `help`, `field?: boolean` (default `true` in
  `parameter-registry.ts:36`), `unit: 'cm' | 'mm'` (`parameter-units.ts`).
- Registration: `construction/parameters.ts` concatenates `KITCHEN_PARAMETERS`, `BOARD_PARAMETERS`, `BACK_PARAMETERS`,
  `FRONT_PARAMETERS`, `INTERIOR_PARAMETERS`, `STOCK_PARAMETERS`, then the generated `FITTING_HEIGHT_PARAMETERS` (B50,
  `make/fitting-size-parameters.ts:60`), `STARTING_PARAMETERS` (B51, `furniture/starting-size-parameters.ts:57,66,77`) and
  `SIZE_LIMIT_PARAMETERS` (B15/B53, `furniture/size-limit-parameters.ts:70`). 40 entries set `group:` literally.
- Counts (159): `boards` 144 (mm; 3 with a field: `carcassThickness`, `shelfThickness`, `drawerThickness`; 11
  `readAtCreation`), `kitchen` 15 (9 cm fields: `plinthHeight`, `cornerStrip`, `leftPanelThickness`,
  `rightPanelThickness`, `frontThickness`, `worktopThickness`, `ventilationWidth`, `ventilationHeight`, `fridgeSplit`;
  2 cm and 4 mm without a field). Help: only `frontThickness` (`kitchen-parameters.ts:144`).
- Duplicate label: `carcassThickness` and `shelfThickness` are both "Panel thickness" (`make/board-parameters.ts`).
  `wardrobe-shelf-thickness.ts:33` shows one or the other (the piece's boards, or one shelf or divider in the
  inspector), and `scripts/check-shelf-thickness.cjs:21,68` finds both by the name "Panel thickness (mm)".
- Readers of `group`: only `presentation/editor/kitchen-construction-fields.ts:15`
  (`PARAMETERS.filter(p => p.group === 'kitchen' && p.field)`), and `tests/architecture/parameters.test.ts:91,138`.
  Nothing in the profile or the codec reads it.
- Lengths in a unit: `LENGTH_UNITS` (mm, cm, in) and `fromCm`/`toCm`/`stepIn` (`geometry/length-units.ts`). The editor
  converts every plain cm number field (`length-inputs.ts:18`, `isLengthField`), except those marked
  `data-fixed-unit` (board stock in whole mm: `wardrobe-shelf-thickness.ts:36`). A studio's `studio.lengthUnit`
  (`business-profile.ts:20`) sets the first-visit unit (`app/editor.ts:58`, `useFirstVisitLengthUnit`). So the kitchen
  fields already follow the studio's unit; the board rows deliberately do not.
- Field descriptors: `numberField(parameter, range?)` (`construction/field-descriptors.ts:24`) gives `{ key, label,
  unit, min, max, step, help }`.

## Decisions

### 1. How a value is shown: `measure`

Add `measure?: 'length' | 'stock'` to `ParameterDefinition` (default `'length'` in `parameterRegistry`, as `field` is).
- `'stock'`: a board thickness that must match a material's stock (D4). Shown and typed in whole millimetres in every
  studio unit, as the board rows do today. Decide it from the board-stock roles (`withStockBackedRole`,
  `make/make-construction.ts`), not from a list. Expected: `carcassThickness`, `shelfThickness`, `drawerThickness`,
  `backThickness`, `endPanelDefaultThickness`. **`frontThickness` stays `'length'`**: it is a cm kitchen field that
  converts today, and changing that is a behaviour change. Say in the PR which parameters came out `'stock'` and why.
- `'length'`: every other parameter, shown in the studio's length unit.
- `numberField` carries `measure` in its descriptor.
- The kitchen Size panel's filter becomes `p.field && p.measure === 'length'` (today it gives the same nine fields:
  the only `field` parameters that are stock are the three board rows). `wardrobe-shelf-thickness.ts` takes its fixed
  unit from the descriptor's `measure`, not a literal.

### 2. Groups are a registry

`src/domain/construction/parameter-groups.ts`: `defineParameterGroup({ key, label, order, help })`, `PARAMETER_GROUPS`,
and a `ParameterGroupKey` type derived from it (never a literal union elsewhere). `ParameterDefinition.group` takes a
`ParameterGroupKey`. The registry test fails on a group with no parameter and on a parameter whose group is unknown.

Proposed groups and members (settle the labels and help; keep the membership unless the code shows a better seam, and
say so):

| Key | Label | Members |
|---|---|---|
| `carcass` | Carcass boards | `carcassThickness`, `shelfThickness`, `drawerThickness` |
| `backs` | Backs and setbacks | `backThickness`, `backGrooveLip`, `partitionSetback`, `fittingSetback` |
| `base` | Plinth | `plinthHeight`, `plinthSetback` |
| `fronts` | Fronts | `frontThickness`, `frontReveal`, `innerFrontGap`, `innerFrontReveal`, `innerFrontSideGap`, `handleHeight` |
| `interior` | Interior | `railDrop`, `minHangingDepth`, `kitchenShelfBackGap`, `kitchenShelfFrontInset`, `kitchenShelfSideGap` |
| `kitchenUnits` | Kitchen units | `cornerStrip`, `leftPanelThickness`, `rightPanelThickness`, `endPanelThickness`, `endPanelDefaultThickness`, `ventilationWidth`, `ventilationHeight`, `ventGrilleWidth`, `ventGrilleHeight`, `fridgeSplit` |
| `worktop` | Worktop | `worktopThickness`, `worktopOverhang` |
| `stockSheet` | Stock sheet and cutting | `stockLength`, `stockWidth`, `sawKerf`, `stockTrim` |
| `fittingHeights` | Fitting heights | the 40 generated `<kind>Min/MaxHeight` |
| `startingSizes` | Starting sizes | the 23 generated starting sizes, preset sizes and `upperUnitElevation` |
| `sizeLimits` | Size limits | the 60 generated `<kind>Min/Max<Width/Height/Depth>` |

The generators (B50, B51, B15/B53) set their group once, in the generator. `order` sets the order a form shows the
groups in; parameters keep registry order inside a group.

### 3. Unique labels

A registry test fails when two parameters share a label, naming both keys. Today it names `carcassThickness` and
`shelfThickness`. `shelfThickness` is set per piece and per part (one shelf or divider: `wardrobe-shelf-thickness.ts`,
inspector), so label it **"Shelf and divider thickness"**; `carcassThickness` keeps "Panel thickness". Update
`scripts/check-shelf-thickness.cjs:68` to the new name and run it (Playwright, `/opt/node-tools/node_modules/playwright`,
Vite on 4173).

### 4. Help for every entry, and a consumer walk

Every parameter has help: one plain sentence a workshop owner understands (what it sets, where it shows on the piece).
Generated parameters take a help template from their generator (for example "The lowest a drawer may be on this
business's pieces."). A registry test walks every parameter: label, unit, help, group, measure present and non-empty.
A test-only parameter (as `parameters.test.ts:199` already builds `wallGap`) reaches every consumer with no other
code: the registry, `numberField`, the stamp, the profile's parameters section and the codec, the group registry, and
the display helper below.

### 5. One display helper, in presentation

`src/presentation/editor/parameter-display.ts`, pure functions (no DOM):
- `parameterDisplay(field: NumberFieldDescriptor, unit: LengthUnit)` returns `{ min, max, step, suffix }` in the unit
  shown: a `'stock'` field always in whole mm; a `'length'` field in `unit` (`fromCm`, `stepIn`; an mm parameter goes
  through `toMillimetres` / `fromMillimetres`).
- `toShown(value, field, unit)` and `fromShown(typed, field, unit)`: a value in the parameter's own unit to the shown
  number and back, rounded to the parameter's platform step (`onStep`, `construction/step-grid.ts`).
- The domain keeps cm and mm; nothing converts in the domain or the profile.

The editor's existing fields keep working as they do (`length-inputs.ts` converts the kitchen fields; the board rows stay
mm). This helper is what B42's forms will call; here it is proven by tests. Do not rewire `length-inputs.ts`.

## Work, in ordered commits

1. `measure` on `ParameterDefinition` and the descriptor; set it for the stock thicknesses; kitchen panel filter and
   board rows read it. Same nine kitchen fields, same board rows.
2. Group registry; `group` takes its keys; regroup every parameter (generators set theirs); `parameters.test.ts:91,138`
   ask the registry instead of `'kitchen'`.
3. Unique labels: rename `shelfThickness`'s label; the duplicate-label test; `check-shelf-thickness.cjs`.
4. Help for every parameter; the admin-ready walk; the test-only parameter consumer walk.
5. `parameter-display.ts` with its tests.
6. Docs: `docs/adding-a-parameter.md` (group, help, measure; the field table at line 52 and the Size panel note at 117),
   `docs/business-studios.md`, the plan's B56 *As built*. Leave ORCHESTRATOR.md to the orchestrator.

## Acceptance criteria

- [ ] Every parameter's group is in `PARAMETER_GROUPS`; no group is empty; `'boards'` and `'kitchen'` are gone as group
      keys; no literal union of group keys outside the registry.
- [ ] No two parameters share a label; the test fails on the base, naming `carcassThickness` and `shelfThickness`.
- [ ] Every parameter has a label, unit, help, group and measure; a test-only parameter reaches every consumer listed in
      decision 4 with no other code.
- [ ] Under `in`: `plinthHeight` 10 cm shows as 3.94 in and reads back as 10 cm; `railDrop` 60 mm shows as 2.36 in and
      reads back as 60 mm; `carcassThickness` 19 mm shows as 19 mm. Under `mm`: `plinthHeight` 10 cm shows as 100.
      Under `cm`: `railDrop` 60 mm shows as 6.
- [ ] The kitchen Size panel shows the same nine fields in the same order; the board rows still show mm
      (`check-shelf-thickness.cjs` passes with the new shelf label).
- [ ] Public app unchanged: golden, buildability and baseline hashes without re-recording.

## Tests to run and what to report

- `node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/parameter-*.test.ts
  tests/architecture/business-profile*.test.ts tests/architecture/golden.test.ts` and the new tests.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`.
- `scripts/check-shelf-thickness.cjs` (Playwright).
- In the PR: the group table as built (key, label, count), which parameters are `'stock'` and why, the label change,
  the evidence for each criterion, and what was not verified.
