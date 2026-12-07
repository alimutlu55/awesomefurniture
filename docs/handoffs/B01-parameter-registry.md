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
   "Rules for every task" and the B01 section. Skim the rest so you know what B02–B16 expect from your registry.
3. This handoff. Where it is more precise than the plan, follow this handoff.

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
  platform,       // { min, max, step }: what can be built at all. step .1 for cm settings, 1 for mm.
  saved,          // (design) => number | undefined: the value the design saved, read where it is saved today.
  fallback,       // (design) => number: today's value when nothing is saved (may depend on the unit, the material...).
  range?,         // (design, platformRange) => { min, max }: narrowing for one piece (upTo, plinth heights).
  appliesTo,      // (design) => boolean: whether the setting exists for this piece (today's field visibility).
  group,          // 'kitchen' | 'boards' for now. Later tasks add groups.
  label,          // the field's label today, word for word.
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

### 2. The entries

Keep them next to what they describe, imported into one list. For example, `src/domain/kitchen/kitchen-parameters.ts`
holds the ten kitchen settings and `src/domain/make/board-parameters.ts` holds the board thicknesses. Then
`src/domain/construction/parameters.ts` gathers them into `PARAMETERS`.

- **Ten kitchen settings.** Min, max and `upTo` move here from `KITCHEN_CONSTRUCTION_LIMITS`. The plinth rule from
  `kitchenConstructionRange` becomes `plinthHeight`'s `range`. The visibility rules from `syncKitchenConstruction`
  become `appliesTo`. Move them as they are (including the existing `i.k === 'fridge'` test); do not add new kind
  comparisons.
- **`carcassThickness`**: `construction.panelThicknessMm`, mm, 18–28 (`WARDROBE_STOCK_MAX_MM`), fallback 18 taken
  from `PANEL` in `domain/wardrobe/catalog.js` (× 10, not retyped). It applies to wardrobes and storage pieces only,
  because kitchens are fixed today (`wardrobePanelThickness`). B07 extends it to kitchens: **do not do that here**.
- **`shelfThickness`**: `construction.shelfThicknessMm`, mm, 18–40, fallback today's (`wardrobeShelfThickness`
  without a part).
- Keep `KITCHEN_CONSTRUCTION_LIMITS`, `kitchenConstructionRange`, `SHELF_THICKNESS_MM` and `validShelfThickness`
  only if something still needs their names. If so, derive them from the registry and do not keep a second copy of the
  numbers. A rename or move goes in its own commit, before the behaviour commits.
- The per-part override `thicknessMm` on a shelf or divider is **not** a parameter. It is a local override of
  `shelfThickness` and stays as it is, but its validity check (18–40) reads the `shelfThickness` entry's platform range.

### 3. Consumers read the registry

- `kitchen-construction-fields.ts`: build the fields by looping over the entries in group `kitchen`, in today's order
  with today's labels, and use `param`, `parameterRange` and `appliesTo`. The two hand-written key lists,
  `currentConstructionValue` and the visibility chain go away. Keep the slider stepping and `syncResizeFields` as they
  are. The generated DOM must be identical: same order, same attributes (`data-construction`, `aria-label`, `min`,
  `max`).
- `kitchen-construction.ts`: take the range from `parameterRange`. The message text and the per-key effects stay
  exactly as today. The effects are behaviour, not declaration, so they stay in the command.
- `project-codec.ts`: the kitchen `construction(key)` schemas and `panelThicknessMm` read the entries (min, max and the
  same transforms: raise an old value below min to min, and keep `cornerStrip` 0). Saved JSON is identical.
- `wardrobe-shelf-thickness.ts`, `make-commands.ts`, `carcass.ts`: read min and max from the entries.

### 4. Field descriptors, small

`src/domain/construction/field-descriptors.ts`: only the **number** field descriptor (unit, min, max, step, label,
help), produced from an entry by one function. `kitchen-construction-fields.ts` uses it to build the
`sizeControlMarkup` arguments. B02 and B39 will add other descriptor kinds; do not build them now.

### 5. Guards and docs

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
2. **Equivalence with today.** For every kitchen unit type and preset, and a few wardrobes:
   - `param(design, key)` equals what `currentConstructionValue` returned before the change (compute the expected
     values with the old reader functions directly in the test);
   - `parameterRange(design, key)` equals the old `kitchenConstructionRange`;
   - `appliesTo` equals the old visibility rule.
3. **Codec round trip.** A design with every parameter saved round-trips byte-identical. The old edge cases still hold:
   a front saved thinner than min opens at min, and `cornerStrip` 0 stays 0.
4. **A new parameter costs one declaration.** A test-only entry in a test registry gets a field descriptor, a range, a
   `param` value and a codec check with no other code.

Run, in proportion (CLAUDE.md "How we work"):
- `node --import tsx --test tests/architecture/parameters.test.ts tests/architecture/make-construction.test.ts tests/architecture/kitchen.test.ts tests/architecture/corner-joints.test.ts tests/architecture/installation-layout.test.ts tests/architecture/automatic-installation.test.ts tests/architecture/zero-separator-thickness.test.ts`
- `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`
- Because this touches the codec and shared domain readers, **run `npm run check` once at the end**.
- The kitchen construction fields in a browser: run `scripts/check-automatic-installation.mjs` with the cloud
  session's Playwright (`/opt/node-tools/node_modules/playwright`). Also take one screenshot of a kitchen unit's Size
  panel before and after, at deviceScaleFactor 1, and compare them.

## Acceptance criteria

- [ ] `PARAMETERS` holds the ten kitchen settings, `carcassThickness` and `shelfThickness`. Each declares its unit,
      platform range, step, where it is saved, its fallback from today's code, `appliesTo`, group and label.
- [ ] No range number for these settings exists outside the registry entries (grep for `30`, `150`, `270`, `40`, `28`
      near those keys and check).
- [ ] `kitchen-construction-fields.ts` contains no hand-written key list, label list or visibility chain.
- [ ] Saved designs are byte-identical after load and save. Golden, baseline hash, buildability, assembly-plan and engine
      tests pass without re-recording.
- [ ] The kitchen Size panel looks and behaves the same: same fields, order, ranges, messages and slider behaviour.
- [ ] `parameters.test.ts` covers soundness, equivalence, codec and the test-only parameter.
- [ ] `npm run check` passes.
- [ ] Docs: `docs/adding-a-parameter.md`, the start of `docs/business-studios.md`, the `CLAUDE.md` row, and the plan
      corrected where needed.

## Commits

Use small commits in this order. Each commit builds and its tests pass:
1. Move or rename only, if any (no behaviour change).
2. Add the registry and the entries, with the soundness and equivalence tests.
3. Switch the consumers (fields, command, codec, thickness field) to the registry.
4. Add the guards, docs and `CLAUDE.md` row.

Commit messages say what changed and why, in plain words. They must not contain model names.

## Not in this task

- No new parameters beyond the twelve listed. Board thickness for kitchens, plinth for wardrobes, backs, fronts and the
  rest come in B07–B15.
- No business profile, catalog, collection registry or admin (B02–B05, B39).
- No storage change: no `construction.params` field yet. It arrives with the first parameter that has no saved field
  today.
- No change to `wardrobe-planner.js` (B16).

## When you finish

Report:
- what you built, file by file;
- which tests and checks you ran, with their results;
- anything you could not verify;
- every place where you had to choose differently from this handoff, and why.
