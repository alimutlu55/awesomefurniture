# Handoff: B01 Parameter registry

You are picking up the first task of the business studios plan. Read this handoff completely before you start.

## Context in three sentences

FurniDraw (this repository) will serve many woodwork businesses. Each business sets its own construction details,
materials and accessories, and everything that differs between businesses must be configuration, never code written
for one business. This task builds the first framework for that: **one registry in which every construction dimension
is declared once**, so that the saved design, the editor fields, the codec and, later, the business profile, the admin
and certification all follow from that one declaration.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: the plan. Read "What this delivers", "How everything becomes configurable",
   "Decisions" (D1–D3 shape this task), "Rules for every task" and the B01 section. Skim the rest so you know what
   B02–B17 expect from your registry.
3. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at the plan's commit, but code moves. Before you change a
reader, read it. If the code disagrees with this handoff, follow the code, write down the difference, and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from `claude/furnidraw-multitenant-saas-kchlnn` (it holds the plan documents):
  `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b claude/biz-B01-parameter-registry FETCH_HEAD`
- Commit on `claude/biz-B01-parameter-registry` and push there. Never push to `develop` or `main`. Open a pull request
  only if you are asked to.

## What it must not change

**Behaviour.** This is a refactor with no visible change. Every saved file opens and saves exactly as before. Every
field, range, message and value in the editor stays the same. These must pass **without re-recording**:
- `tests/architecture/golden.test.ts`;
- the hashes in `tests/fixtures/editor-baseline.json` (do not touch `wardrobe-planner.js`, `editor.html`, `editor.css`);
- `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`.

**Storage.** Values stay where they are saved today (see "Where the values live"). Do not add a new design field in
this task.

## What exists today (verified on the branch)

The parameters are scattered across several places, and each place repeats the same facts:

| Where | What it holds |
|---|---|
| `src/domain/kitchen/construction-limits.ts` | `KITCHEN_CONSTRUCTION_LIMITS`: ten kitchen settings in **centimetres** (`plinthHeight`, `cornerStrip`, `leftPanelThickness`, `rightPanelThickness`, `endPanelThickness`, `frontThickness`, `worktopThickness`, `ventilationWidth`, `ventilationHeight`, `fridgeSplit`) with `min`, `max` and an optional `upTo` (`width`, `height`, `plinth`). `kitchenConstructionRange(key, unit)` narrows the range for one unit, with a special rule for the plinth (the unit must stay a height it is made in) |
| `src/presentation/editor/kitchen-construction-fields.ts` | Writes the key list **twice** by hand, the labels once, `currentConstructionValue` (which function reads each key's current value), and the visibility rule per key in `syncKitchenConstruction` |
| `src/application/commands/kitchen-construction.ts` | `setKitchenConstruction(key, value)`: checks the range, rounds to 0.1 cm, reports `Choose a–b cm here: anything else cannot be built...`, then applies the special effects per key (plinth shifts the height and shape; side panels; end panels) |
| `src/infrastructure/serialization/project-codec.ts` (around line 47) | `construction(key)`: reads the kitchen limits; an old value below `min` is raised to `min`; `cornerStrip` 0 means "not set" and stays 0. `panelThicknessMm` (line 56) reads `SHELF_THICKNESS_MM` |
| `src/domain/make/make-construction.ts` | `SHELF_THICKNESS_MM {min 18, max 40, default 18}`, `WARDROBE_STOCK_MAX_MM` 28, `validShelfThickness`, and `Construction.panelThicknessMm` / `shelfThicknessMm`, saved under `design.construction` in **whole millimetres** |
| `src/presentation/editor/wardrobe-shelf-thickness.ts` | The wardrobe "Panel thickness" field: 18–28 mm for the whole wardrobe, 18–40 mm for one shelf or divider |
| `src/application/commands/make-commands.ts`, `src/domain/wardrobe/carcass.ts` | Readers of those thicknesses |

Readers of the kitchen values: `plinthOf` (`domain/wardrobe/carcass.ts`), `cornerStripWidth`
(`domain/kitchen/corner-widths.ts`), `sidePanelThickness` (`domain/kitchen/end-panels.ts`), `kitchenFrontThickness`
(`domain/kitchen/installation-parts.ts`), `worktopThickness` (`domain/materials/configured-materials.ts`), and
`d[key] ?? 0` for the rest.

## What to build

### 1. `src/domain/construction/parameter-registry.ts`

The types and the lookup functions, with no entries in this file:

```ts
defineParameter({
  key,            // 'plinthHeight', 'carcassThickness'...
  unit,           // 'cm' | 'mm': the unit the value is SAVED in today. Kitchen settings 'cm', board stock 'mm'.
  platform,       // { min, max, step }: what the saved format and the domain accept today. step .1 for cm, 1 for mm.
  levels,         // where it may be set: ('business' | 'piece' | 'part')[] (plan, D1). Twelve entries here: 'piece';
                  // shelfThickness also 'part' (a shelf's or divider's thicknessMm). 'business' is used from B05 on.
  saved,          // (design) => number | undefined: the value the design saved, read where it is saved today.
  fallback,       // (design) => number: today's value when nothing is saved (may depend on the unit, the material...).
  range?,         // (design, platformRange) => { min, max }: narrowing for one piece (upTo, plinth heights).
  appliesTo,      // (design) => boolean: whether the setting exists for this piece (today's field visibility).
  group,          // 'kitchen' | 'boards' for now. Later tasks add groups.
  label,          // the field's label today, word for word.
  field?,         // false for a saved setting that has no editor field today (endPanelThickness). Default true.
  help?,
})
```

- `PARAMETERS`: all entries, in a stable order. `parameter(key)` looks one up.
- `param(design, key)`: `saved(design) ?? fallback(design)`. B05 will put the business's default between the two. Write
  it so that change touches only `param`.
- `parameterRange(design, key)`: the platform range narrowed by `range`.
- `toMillimetres(value, unit)` and `fromMillimetres(mm, unit)`, so later tasks can show and store every parameter in
  millimetres.
- Keep each `fallback` a call to **today's function**: never retype a number that already lives somewhere. Where
  today's reader mixes the saved value and the fallback in one function, split it carefully, or keep
  `fallback` = the reader's own default branch. The equivalence test below proves it.

### 2. `src/domain/construction/piece-construction.ts`

`pieceConstruction(design)` returns every applicable parameter's value for the piece in one frozen object
(`{ plinthHeight: 10, carcassThickness: 18, ... }`), using `param` for each. Later tasks pass this object down instead of
reading constants (plan, D2).

- **No cache keyed by the design object.** Editor states are changed in place (for example
  `inspector-presenter.js:74`, `front-actions.ts:44`), so an identity cache would return stale values. Build the object
  where work on a piece starts and pass it down. If a later task measures a real cost, it adds a cache with an explicit
  key then.
- Today's accessors in `carcass.ts` (`wardrobePanelThickness`, `wardrobeShelfThickness`, `plinthOf`) keep their
  signatures. Do not move their callers in this task.

### 3. The entries

Keep them next to what they describe, imported into one list. For example, `src/domain/kitchen/kitchen-parameters.ts`
holds the ten kitchen settings and `src/domain/make/board-parameters.ts` holds the board thicknesses. Then
`src/domain/construction/parameters.ts` gathers them into `PARAMETERS`.

- **Ten kitchen settings.** Min, max and `upTo` move here from `KITCHEN_CONSTRUCTION_LIMITS`. The plinth rule from
  `kitchenConstructionRange` becomes `plinthHeight`'s `range`. The visibility rules from `syncKitchenConstruction`
  become `appliesTo`. Move them as they are (including the existing `i.k === 'fridge'` test); do not add new kind
  comparisons.
- **`endPanelThickness` has no field.** It is an older "both sides" value: saved and loaded (`project-codec.ts:124`,
  `editor-mapper.ts:50`), read by `sidePanelThickness` and `shared-panels.ts:40`, and accepted by
  `setKitchenConstruction`, but the Size panel shows nine fields, not ten. Register it with `field: false`, so the
  generated panel still shows the same nine fields.
- **`carcassThickness`**: `construction.panelThicknessMm`, mm, label `Panel thickness`. Two ranges exist today and both
  must survive:
  - the saved format and `constructionOf` accept **18–40** (`project-codec.ts:56` uses `SHELF_THICKNESS_MM`;
    `constructionOf` uses `validShelfThickness`). That is the platform range;
  - setting the whole wardrobe's stock is limited to **28** (`WARDROBE_STOCK_MAX_MM`, `make-commands.ts:25`,
    `wardrobe-shelf-thickness.ts:25`). That is the entry's `range`. (B07 later explains it from the hardware rules.)

  Fallback 18, taken from `PANEL` in `domain/wardrobe/catalog.js` (× 10, not retyped). It applies to wardrobes and
  storage pieces only, because kitchens are fixed today (`wardrobePanelThickness`). B08 extends it to kitchens: **do
  not do that here**. The side effects of `setPanelThickness` (a back that nails cannot hold becomes grooved; part
  overrides are cleared) stay in the command.
- **`shelfThickness`**: `construction.shelfThicknessMm`, mm, 18–40, fallback today's (`wardrobeShelfThickness`
  without a part).
- Keep `KITCHEN_CONSTRUCTION_LIMITS`, `kitchenConstructionRange`, `SHELF_THICKNESS_MM` and `validShelfThickness`
  only if something still needs their names. If so, derive them from the registry and do not keep a second copy of the
  numbers. A rename or move goes in its own commit, before the behaviour commits.
- The per-part override `thicknessMm` on a shelf or divider is **not** a parameter. It is a local override of
  `shelfThickness` and stays as it is, but its validity check (18–40) reads the `shelfThickness` entry's platform range.

### 4. Consumers read the registry

- `kitchen-construction-fields.ts`: build the fields by looping over the entries in group `kitchen`, in today's order
  with today's labels, skipping entries with `field: false`, and use `param`, `parameterRange` and `appliesTo`. The two hand-written key lists,
  `currentConstructionValue` and the visibility chain go away. Keep the slider stepping and `syncResizeFields` as they
  are. The generated DOM must be identical: same order, same attributes (`data-construction`, `aria-label`, `min`,
  `max`).
- `kitchen-construction.ts`: take the range from `parameterRange`. The message text and the per-key effects stay
  exactly as today. The effects are behaviour, not declaration, so they stay in the command.
- `project-codec.ts`: the kitchen `construction(key)` schemas and `panelThicknessMm` read the entries (min, max and the
  same transforms: raise an old value below min to min, and keep `cornerStrip` 0). Saved JSON is identical.
- `wardrobe-shelf-thickness.ts`, `make-commands.ts`, `carcass.ts`: read min and max from the entries.

### 5. Field descriptors, small

`src/domain/construction/field-descriptors.ts`: only the **number** field descriptor (unit, min, max, step, label,
help), produced from an entry by one function. `kitchen-construction-fields.ts` uses it to build the
`sizeControlMarkup` arguments. B02 and B42 will add other descriptor kinds; do not build them now.

### 6. Guards and docs

- Add `src/domain/construction/parameter-registry.ts` and the entry files to `REGISTRY_FILES` in
  `scripts/check-architecture.mjs` (line 24).
- `check:boundaries`: the new folder is domain code, so no DOM, Three.js or packages.
- Keep every file under the architecture line limit (`npm run check:architecture` reports it). Never raise a number in
  `scripts/architecture-baseline.json`.
- New `docs/adding-a-parameter.md`: what a parameter is; how to declare one; `saved` and `fallback`; `range` and
  `appliesTo`; which test walks it; and the rule that a new construction number is declared here, never as a loose
  constant.
- Start `docs/business-studios.md`: one paragraph on what a business profile will be, then the four frameworks table
  from the plan, with only the parameter registry marked as built.
- Add a row to `CLAUDE.md` "Where a change goes": *A construction dimension a business could set differently (board,
  plinth, front, kitchen settings...)* → one entry in the parameter registry, `src/domain/construction/`, see
  `docs/adding-a-parameter.md`.
- Correct the plan's B01 section in `docs/multi-tenant-tasks.md` if what you built differs from it, and say what
  changed.

## Tests

New `tests/architecture/parameters.test.ts`:
1. **Every entry is sound.** It has a unique key, a label, and a unit. Its platform min is below its max. Its step
   divides the range. Its fallback is inside the platform range for every kitchen unit type in `KITCHEN_UNITS` and every
   piece preset in `PIECE_PRESETS` where `appliesTo` is true.
2. **Equivalence with today.** The old readers are deleted in commit 3, so record what they return **before** you
   change anything: in commit 2, a small script writes `tests/fixtures/parameter-baseline.json` from today's code, for
   every kitchen unit type, every preset and a few wardrobes (including one with `panelThicknessMm: 30` and one with a
   shelf override). For each piece and key it records the current value (`currentConstructionValue` and the board
   readers), the range (`kitchenConstructionRange`, and 18–28 / 18–40 for boards) and whether the field is visible
   (`syncKitchenConstruction`'s rule). The test compares `param`, `parameterRange` and `appliesTo` with that file, and it
   still runs after the old code is gone. Never re-record it in this task.
3. **Piece construction.** `pieceConstruction(design)` equals `param` for every applicable key, is frozen, and after a
   change made in place to the design (`state.w = ...`, `state.plinthHeight = ...`) a new call shows the new value.
4. **Codec round trip.** A design with every parameter saved round-trips byte-identical. The old edge cases still hold:
   a front saved thinner than min opens at min, and `cornerStrip` 0 stays 0.
5. **A new parameter costs one declaration.** A test-only entry in a test registry gets a field descriptor, a range, a
   `param` value, a place in `pieceConstruction` and a codec check with no other code.

Run, in proportion (CLAUDE.md "How we work"):
- `node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/make-construction.test.ts tests/architecture/kitchen.test.ts tests/architecture/corner-joints.test.ts tests/architecture/installation-layout.test.ts tests/architecture/automatic-installation.test.ts tests/architecture/zero-separator-thickness.test.ts`
- `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`
- Because this touches the codec and shared domain readers, **run `npm run check` once at the end**.
- The kitchen construction fields in a browser: run `scripts/check-automatic-installation.mjs` with the cloud
  session's Playwright (`/opt/node-tools/node_modules/playwright`). Also take one screenshot of a kitchen unit's Size
  panel before and after, at deviceScaleFactor 1, and compare them.

## Acceptance criteria

- [ ] `PARAMETERS` holds the ten kitchen settings, `carcassThickness` and `shelfThickness`. Each declares its unit,
      platform range, step, levels, where it is saved, its fallback from today's code, `appliesTo`, group and label.
- [ ] `endPanelThickness` loads, saves and is accepted by the command as today, and has no field.
- [ ] A wardrobe saved with 30 mm stock opens as 30 mm; the Size field still refuses more than 28 mm with today's message.
- [ ] `pieceConstruction` exists, with no identity cache, and nothing outside its test calls it yet.
- [ ] No range number for these settings exists outside the registry entries (grep for `30`, `150`, `270`, `40`, `28`
      near those keys and check).
- [ ] `kitchen-construction-fields.ts` contains no hand-written key list, label list or visibility chain.
- [ ] Saved designs are byte-identical after load and save. Golden, baseline hash, buildability, assembly-plan and engine
      tests pass without re-recording.
- [ ] The kitchen Size panel looks and behaves the same: same fields, order, ranges, messages and slider behaviour.
- [ ] `parameters.test.ts` covers soundness, equivalence against `parameter-baseline.json`, piece construction, codec and
      the test-only parameter.
- [ ] `npm run check` passes.
- [ ] Docs: `docs/adding-a-parameter.md`, the start of `docs/business-studios.md`, the `CLAUDE.md` row, and the plan
      corrected where needed.

## Commits

Use small commits in this order. Each commit builds and its tests pass:
1. Move or rename only, if any (no behaviour change).
2. Record `parameter-baseline.json` from today's code; add the registry, the entries and `pieceConstruction`, with their
   tests.
3. Switch the consumers (fields, command, codec, thickness field) to the registry.
4. Add the guards, docs and `CLAUDE.md` row.

Commit messages say what changed and why, in plain words. They must not contain model names.

## Not in this task

- No new parameters beyond the twelve listed. Board thickness for kitchens, plinth for wardrobes, backs, fronts and the
  rest come in B08–B16. Limits that come from the hardware (why 28 mm) come in B07.
- No business profile, catalog, collection registry or admin (B02–B05, B42). No stamping of new pieces (B05).
- No storage change: no `construction.params` field yet. It arrives with the first parameter that has no saved field
  today.
- No change to `wardrobe-planner.js` (B17).
- Do not move callers of `PANEL` or the `carcass.ts` accessors to `pieceConstruction` (B08–B10).

## When you finish

Report:
- what you built, file by file;
- which tests and checks you ran, with their results;
- anything you could not verify;
- every place where you had to choose differently from this handoff, and why.
