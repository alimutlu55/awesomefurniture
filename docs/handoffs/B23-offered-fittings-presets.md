# Handoff B23 · Fittings, kitchen unit types, presets and ready-made sketches offered by a business

## Context in three sentences

The collections for interior fittings (`fittings`), kitchen unit types (`kitchen-units`), kitchen presets
(`kitchen-presets`) and storage pieces (`piece-presets`) have existed since B02, and `kitchen-studio` already narrows the
two kitchen ones, but nothing reads them: under `kitchen-studio` the Cabinets panel still shows the oven tower, and a
business that does not sell trouser racks still gets them from Add item and from Auto design. B23 makes every place that
**creates** a fitting, a kitchen unit, a storage piece or a ready-made sketch read what the business offers, through
B24's one answer (`furnitureOffer`), and makes the Sketch catalogue a collection. Own presets and own unit types are
not here: they are **B63** (split off by the orchestrator, 2026-12-10).

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): "First customer", **Rules for every task**, then **B23**, **B63** (what was
   split off), **B24** (its "As built": the offer, who reads it, and why only creation reads it), **B47** and **B55**.
3. [docs/adding-a-collection.md](../adding-a-collection.md) and [Business studios](../business-studios.md).
4. `src/domain/furniture/furniture-offer.ts`, `src/domain/catalog/catalog-checks.ts`,
   `src/domain/geometry/wardrobe-rules/planner-config.js`, `src/domain/planner/selection-modules.ts`,
   `src/domain/sketch/sketch-catalog.ts`, `src/application/spec/build-from-spec.ts`.

## Branch

Start from `feature/business-studios` at `19e96114` or later. Name the branch `claude/biz-B23-offered-fittings` and
open the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 19e96114 HEAD && echo ok
npm run check:architecture   # passes: 934 files, 62 older entries
node --import tsx --test tests/architecture/furniture-offer.test.ts tests/architecture/collections.test.ts \
  tests/architecture/fittings.test.ts tests/architecture/kitchen-registries.test.ts tests/architecture/design-spec.test.ts \
  tests/architecture/sketch-fittings.test.ts tests/architecture/resolve-catalog.test.ts   # 97 pass
```

## Scope and compatibility

- **The public app is unchanged.** The platform offers every fitting, unit type, preset and sketch. Golden output,
  buildability and the baseline hashes stay as they are. `plannerConfig()` gives the same object on the platform (no
  new key), so the planner service's cache keys and `wizard.js`'s config comparison do not change. If `editor.html`,
  `editor.css` or `wardrobe-planner.js` must change, refresh the hash and say why (none should need to).
- **Saved designs always open and edit.** A design holding a fitting, unit or preset the business no longer offers
  opens, edits, duplicates, resizes and saves as before, and keeps that fitting. Only places that **create** read the
  offer (as in B24).
- Not here:
  - own presets, own unit types, own presets in categories, own presets in Sketch, and the storage cards showing the
    size a piece starts at (**B63**);
  - `PIECE_PRESET_IDS` made lazy and the preset lookups reading own items (B63; with no own items the registries are the
    known items);
  - an `appliances` collection (B47, re-planned: appliances are fittings, so B23 already narrows them);
  - Auto design choosing other fittings to serve a need the business offers no fitting for (see decision 3, B55);
  - switching whole tools on and off (B45's features);
  - parts the editor places on its own: `reconcileInstallation` moves and refits end panels and fillers on a run; it
    is not a choice and stays as it is;
  - the marketing pages (`presentation/marketing/`: `home-page.ts` lists `SKETCH_CATALOG`, the platform's own site).

## What exists today (verified at `19e96114`)

- **Collections**, all registered in `catalog/collections.ts`, none with slots, `ownItem` or `renamable`:
  - `FITTINGS_COLLECTION` (`wardrobe/front-collections.ts:72`, items `FITTINGS`: 28 kinds, `void` has no menu);
  - `KITCHEN_UNITS_COLLECTION` and `KITCHEN_PRESETS_COLLECTION` (`kitchen/kitchen-collections.ts`): units base, upper,
    tall, filler, end-panel, sink-top, hob-top, shelf; 22 presets, each with a `unit` and `parts` (`[kind, count]`
    pairs of fittings: `drawers` is pan+pan+cutlery, `oven-tower` pan+cupboard+oven+microwave+cupboard);
  - `PIECE_PRESETS_COLLECTION` (`furniture/furniture-collections.ts:6`): chest, sideboard, tv-unit, shoe-cabinet. Each
    preset limits the fittings a piece of it takes (`allowsPresetFitting`, `piece-presets.ts:67`).
- **The offer** (`furniture/furniture-offer.ts`, B24): kinds, categories, rooms, shapes, `tiles`, `firstKind`,
  `offersKind`, `offersShape`, `offersPreset` (a storage preset whose **kind** is offered; it does not read
  `piece-presets`), `tilesIn`, `categoryLabel`, `categoryPath`. Built once in `editor-runtime.ts:91` from the runtime's
  `catalog: CatalogPort` and passed to the Add sheet, the Shape tool and the welcome.
- **Fixtures:** `kitchen-studio.json` allows kitchen units base, upper, tall and kitchen presets base, drawers, upper,
  tall, and offers the kitchen kind only. `minimal.json` offers wardrobes and the regular shape only. No fixture narrows
  `fittings`, `piece-presets` or a sketch list.
- **Where fittings are created** (none reads the offer):
  - Add item: `presentation/editor/add-suggestions.js:25` (`ADD_ORDER.filter(k => module.allows(k, design))`) and, for
    a kitchen unit, `kitchen-suggestions.ts:20` (`furnitureModule(design).fittingKinds(design)`);
  - changing a fitting's type: `item-actions.js:47` and `mount-editor-bindings.js:322` (`module.allows`);
  - the add command: `design-commands.ts:62–67` (`refused`: a kind the furniture does not take is refused with a
    message);
  - Auto design and bay autofill: both run the selection planner on `rules.plannerConfig()`
    (`planner-presenter.js:48,115,162,188`; `layout-commands.ts:17–26`; `build-from-spec.ts:121`). The planner already
    drops what a storage preset does not take, in two places: `selection-modules.ts:51` (a candidate) and
    `selection-search.ts:132` (a finished plan, only when there is a preset);
  - Sketch: the space menu's fitting choices (`sketch/sketch-fittings.ts:89`, `fittingChoices(design)`) and quick fills
    (shelves, drawers, a rail: `spaceItems`, line 20).
- **Where kitchen units are created:** the Cabinets panel (`kitchen-panel.ts:16–35`, every `KITCHEN_PRESETS` entry),
  `addKitchenUnit(presetKey)` (`kitchen-commands.ts:96`, through `piece-commands.ts:78`), and the first kitchen unit
  (`build-starter-design.ts:29–32`, `kitchenStartingScene()` adds the preset `'base'`, used by `FIRST_PIECES` in
  `editor-model.ts:14–17` and the kitchen starter link). `KITCHEN_MODULE.newDesign()` starts from `KITCHEN_UNITS[0]`
  (`base`).
- **Storage pieces** are created from the Add sheet (`piecePresetButtons(offer.offersPreset)`,
  `piece-preset-art.ts:25`) and starter links (`starterDesignFromUrl(url, offer)`).
- **The Sketch catalogue** (`sketch/sketch-catalog.ts`): `SKETCH_CATALOG`, 12 templates in groups wardrobes (4),
  sections (4) and storage (4). The storage templates take the platform preset's size (`const preset = (id) =>
  piecePreset(id)!.size`, line 44), not the size a piece of that preset starts at under the business
  (`storageStartingValues`, `catalog/starting-values.ts:43`; `storagePieceStart`, `catalog/stamp.ts:53`). Read by
  `sketch-catalog-bar.ts:21–27` (the catalogue bar) and `sketch-sheet.ts:105,323`.
- **The design spec** builds wardrobes only: `buildFromSpec(spec, id, options: { sketch?, materials? })`
  (`build-from-spec.ts:48–51`) adds each wardrobe with its `shape` (line 103), its drawn `layout` (lines 113–118) or Auto
  design (line 121). It reads no offer. Callers: `checkSpec` (`app/agent-api.ts:155–162`, reads `activeCatalog()` for
  the materials), the welcome's `spec-worker.ts:22` (catalog installed), `experience.ts:161`, `build-starter-design.ts`.
  `src/app/worker.ts` reaches none of these (checked with the reach script); it does reach `planner-config.js`
  (through `make/interior-parameters.ts → wardrobe-geometry.js`), so `planner-config.js` must not import
  `active-catalog.ts`.
- **Catalog checks:** `offeredFurnitureCanStart` (`catalog-checks.ts:111–125`) refuses a profile with no kind, or
  wardrobes without the shape they start from.
- **Closed lists:** 35 entries in `scripts/closed-lists.json` say `"opens": "B23"`: 25 on `fittings` (the planner's
  per-kind rules in `design-archetypes.ts`, `selection-modules.ts`, `selection-search.ts`, `layout-score.ts`,
  `wardrobe-composer.ts`, `daily-storage-composer.ts`, `storage-fitting-limits.ts`, `wardrobe-planner.js`; `costing.js`;
  `angle-cut.ts`'s `ANGLE_CUT_KINDS`; the four preset `fittings` lists in `piece-presets.ts`; the project codec's
  `kindEnum`; `sketch-schema.ts`'s `fill`) and 10 on `kitchen-units` (the `units` lists in `fittings.ts`: which unit
  types a kitchen fitting goes in, and `whole`).

### A baseline the design rests on (run by the orchestrator at `19e96114`)

The two planner checks were patched in a scratch copy to also drop a fitting not in `cfg.fittings`, and Auto design was
run on new wardrobes and storage pieces:

| Offered wardrobe fittings | 60 cm | 100 cm | 200 cm | 300 cm |
|---|---|---|---|---|
| all (platform) | — | 8 plans | 8 | 8 |
| all but pants, basket, lift | 1 | 8 | 8 | 8 |
| short, long, shelf, drawer, shoe, folded, seasonal (no sdrawer) | 2 | 3 | 8 | 8 |
| short, long, shelf, drawer | — | 1 | 1 | **0** |
| shelf only | — | 0 | 0 | 0 |

With "all but pants, basket, lift", the chest gives 8 plans, the sideboard 8, the TV unit 7 and the shoe cabinet 5, as on
the platform. Without `sdrawer`, the sideboard and the TV unit give **0**. So the filter is enough when a business leaves
out a few kinds. When it leaves out most of them, Auto design still plans for needs (shoes, trousers) that no offered
fitting holds, and gives nothing. That is recorded as a known limit (decision 3), not solved here.

## Decisions

### 1. One answer: the offer grows

`FurnitureOffer` (`furniture/furniture-offer.ts`) stays the one answer that creation paths read. Add:

```ts
interface FurnitureOffer {
  // …B24's members, unchanged…
  /** Offered fittings, in registry order, with the business's labels. */
  readonly fittings: readonly CollectionEntry<FittingDef>[];
  offersFitting(kind: string): boolean;
  /** The offered fitting kinds when the business narrows them (fewer offered than known), else undefined: what Auto
   * design is told, so the platform's planner configuration has no new key. */
  readonly fittingLimit: readonly FittingKind[] | undefined;
  /** Kitchen presets a person can add: allowed, their unit offered, and every fitting in their parts offered. */
  readonly kitchenPresets: readonly CollectionEntry<KitchenPreset>[];
  offersKitchenPreset(key: string): boolean;
}
```

- `offersPreset(id)` (storage pieces) now also needs `piece-presets` to offer the preset (and still its kind).
- A storage preset whose fittings are not all offered is still offered: it is a piece that takes fewer fittings, and
  Auto design keeps to preset ∩ offered (decision 3). A kitchen preset is different: its `parts` are the fittings it is
  **created with**, so it is offered only when each of them is (and its unit). This is derived, never an error, so a
  business that narrows `fittings` does not have to list presets too.
- `void` (free space) has no menu and is never refused: it is not a choice.

### 2. A kitchen starts from one preset, named once

Add `STARTING_KITCHEN_PRESET` in `kitchen/kitchen-design.ts`: the first `KITCHEN_PRESETS` entry whose `unit` is
`KITCHEN_MODULE`'s starting unit (`KITCHEN_UNITS[0].key`) and whose `parts` are empty (today `base`). Do not write
`'base'` again. `kitchenStartingScene()` adds it. Extend `offeredFurnitureCanStart`: a profile that offers kitchens must
offer that preset under decision 1's rule, else it is refused at `collections.kitchen-presets` with "offers kitchen
cabinets but not the <name> preset: a kitchen starts from it; offer it, its unit and its fittings". (This is the same
rule as B24's regular shape for wardrobes.)

### 3. Auto design keeps to the offered fittings

- `PlannerConfig` (`planner/wardrobe-planner.d.ts:35`) gets `fittings?: readonly FittingKind[]`: the kinds Auto design
  may place. Absent means every kind.
- One predicate, `plannerTakes(cfg, kind)` (in a new leaf `planner/planner-fittings.ts`): `allowsPresetFitting(preset,
  kind)` and (`kind === 'void'`, or no `cfg.fittings`, or `cfg.fittings` includes it). It replaces both preset checks:
  `selection-modules.ts:51` and `selection-search.ts:132` (which now runs with or without a preset).
- Where the configuration gets it: `createWardrobeGeometry(getDesign, getBudget, options?: { fittings?: readonly
  FittingKind[] })` keeps it in the geometry context, and `plannerConfig()` (`planner-config.js:19`) adds
  `fittings` only when it is given. `planner-config.js` imports nothing new: the server worker reaches it.
  - The editor: `editor-runtime.ts:99` passes `offer.fittingLimit` (spread only when defined).
  - Bay autofill and the commands' own geometry: `createDesignCommands(getDesign, supplied, options?: { fittings? })`
    (third parameter) passes it to its `createWardrobeGeometry` (`design-commands.ts:24`); `editor-runtime.ts:134`
    passes `offer.fittingLimit`.
  - The spec: decision 6.
- A business that leaves out most kinds can get no plan (see the baseline). Auto design then says what it already says
  when nothing fits (`noPlanExplanation`). **Known limit**, recorded in the plan for B55 (the planner's interior): Auto
  design does not leave out a need that no offered fitting holds.
- `wardrobe-planner.js` (the numeric engine, hash-locked) does not change.

### 4. Who reads the offer (only these)

- **Add item**, wardrobe and kitchen: the list in `add-suggestions.js:25` and `kitchen-suggestions.ts:20` keeps a kind
  only when `offer.offersFitting(k)`. The Divider is a board, not a fitting: it stays.
- **Changing a fitting's type:** `item-actions.js:47` hides, and `mount-editor-bindings.js:322` leaves out, kinds not
  offered. A fitting's **current** kind stays shown and selected even when it is no longer offered (it opens as
  saved).
- **The add command:** `refused` (`design-commands.ts:62`) also refuses a kind not offered: "<name> is not offered
  here". It reads the third parameter of decision 3 (`options.fittings`; absent, every kind is offered), so tests and
  other callers are unchanged.
- **The Cabinets panel** (`kitchen-panel.ts`): its cards are `offer.kitchenPresets` (ports gain `offer`), in the same
  sections. A section with no card is not drawn (as today).
- **`addKitchenUnit`** refuses a preset the offer does not hold, with a message, through `SceneCommandOptions.catalog`
  (already a `CatalogPort`; build the offer with `furnitureOffer(catalog)`). Duplicating a unit is not adding a preset:
  it stays as it is.
- **Storage pieces:** the Add sheet and starter links already call `offer.offersPreset`; decision 1 makes it read
  `piece-presets`.
- **Sketch:** decision 5.
- **The spec and the agent API:** decision 6.
- **Not readers:** saved-design codecs, `fitting()`, `kitchenPreset()`, `kitchenUnit()`, `piecePreset()`, duplication,
  Reset, `module.allows` and `module.fittingKinds` (they answer what a piece **can** take, on every known kind), the
  drawings, Make and the engine.

### 5. Ready-made sketches are a collection

- `SKETCH_TEMPLATES_COLLECTION` (key `sketch-templates`, label "Ready-made sketches", items the catalogue, `idOf: t =>
  t.id`, `labelOf: t => t.name`) in `sketch/sketch-collections.ts`, registered last in `collections.ts` (the
  seventeenth). Follow `docs/adding-a-collection.md`; the profile codec and resolver need nothing new.
- **Sizes from the business:** `sketchCatalog(startOf: (preset: PiecePresetId) => { w: number; h: number; d: number })`
  builds the templates, each storage template at `startOf(its preset)` (cm). `SKETCH_CATALOG = sketchCatalog(platform
  preset sizes)` stays for the collection's items, the marketing page and the tests. The Sketch sheet builds its
  catalogue with `startOf` from its ports, wired in the editor from `storagePieceStart` (`catalog/stamp.ts`), the same
  values the stamp gives a new storage piece, so a chest from the catalogue and a chest from the Add sheet start the same
  size. Template ids and names do not change.
- **Which templates show:** a template is shown when `sketch-templates` offers it, the kind of the piece it builds is
  offered, a storage template's preset is offered (`offersPreset`), and every fitting of the piece it builds is offered.
  Build each template's piece once per offer (as `catalogPicture` already recognises each) in one domain function,
  `offeredSketchTemplates(offer, templates)` in `sketch/sketch-catalog-offer.ts`. A group with nothing shown is not
  drawn; with nothing at all, the bar shows one line: "Nothing ready-made here: draw your own."
- **The space menu:** `fittingChoices(design, offersFitting = () => true)` (`sketch-fittings.ts:89`) and the quick fills
  show only offered fittings (shelves need `shelf`, drawers `drawer`, the rail fill a rail kind it can pick).
- Sketching an existing piece is not creation: what it already holds stays.

### 6. The spec and the agent API read the offer

- `buildFromSpec` options gain a required `offer: Pick<FurnitureOffer, 'offersKind' | 'offersShape' | 'offersFitting' |
  'fittingLimit'>`. Every caller passes the offer it holds: `checkSpec`, the spec worker, `build-starter-design.ts`
  (from `app/editor.ts`), and `experience.ts`, the in-page path of `spec-worker-client.ts` and `home-figures.ts`
  through their factories' parameters (corrected by the orchestrator, 2026-12-10: an optional offer that means
  "everything" when left out is a silent fallback to the platform's configuration).
- With an offer, a problem at the path, as the builder reports others:
  - wardrobes not offered: `wardrobes[i]`, "Wardrobes are not offered here.";
  - a `shape` not offered: `wardrobes[i].shape`;
  - a drawn `layout` whose built piece holds a fitting not offered: `wardrobes[i].layout`, naming the fitting.
- Auto design in the spec gets `offer.fittingLimit` (decision 3: the geometry at line 121 and `createDesignCommands`).
- Callers that pass it: `checkSpec` (`app/agent-api.ts`, `furnitureOffer(catalogPort(activeCatalog()))`, where it already
  reads `activeCatalog()` for the materials) and the welcome's `spec-worker.ts` (`furnitureOffer(defaultCatalogPort())`
  is the platform; use the installed catalog: `catalogPort(activeCatalog())`).
- The spec's text for agents (`agent-api.ts`'s guide) keeps listing every shape: the builder refuses what is not
  offered, by path.

### 7. The closed lists are the platform's

Reclassify the 35 `"opens": "B23"` entries as `platform`, each with a reason (decided by the orchestrator, 2026-12-10):
- the planner's, `costing.js`'s and `angle-cut.ts`'s lists: rules the code has for each fitting kind; a fitting kind is
  code (its 3D model, rules and planner role), so a business narrows the kinds through `fittings` (B23) and cannot add
  one;
- `piece-presets.ts`'s `fittings` lists: what each platform preset takes; a business narrows fittings through
  `fittings` and presets through `piece-presets`; own presets carry their own lists (B63);
- the project codec's `kindEnum` and `sketch-schema.ts`'s `fill`: saved and drawn ids keep every known kind;
- `fittings.ts`'s `units` and `whole`: which unit types a kitchen fitting goes in, a platform rule; an own unit type
  (B63) is based on a platform unit and is read through it.
No entry may say `"opens": "B23"` afterwards.

### 8. Fixtures

- `minimal.json`: `fittings: { allow: [short, long, drawer, shelf, shoe, seasonal, folded, sdrawer] }` (all but
  trousers, basket and pull-down among wardrobe fittings; no kitchen fittings, as it offers no kitchen) and
  `sketch-templates: { allow: [wardrobe-2, wardrobe-3, wardrobe-4, rail-shelf, shelves, chest] }`.
- `kitchen-studio.json`: unchanged (it already narrows units and presets).
- `joinery.json`: unchanged (its starting sizes, from B53, are what the catalogue must show).
- The fixtures README lists what each fixture now narrows.

## Work, in ordered commits

1. **The offer.** Decision 1 and 2: `FurnitureOffer`'s new members, `offersPreset` reading `piece-presets`,
   `STARTING_KITCHEN_PRESET`, `kitchenStartingScene()` using it, the extended catalog check; tests in
   `furniture-offer.test.ts` and `resolve-catalog.test.ts`.
2. **Auto design.** Decision 3: `PlannerConfig.fittings`, `planner-fittings.ts`, both planner checks, the geometry and
   design-command options, the editor wiring; a test that the platform's `plannerConfig()` is deep-equal to before.
3. **Add item, type change, the add command.** Decision 4's first three bullets.
4. **Kitchen units.** The Cabinets panel and `addKitchenUnit`.
5. **Sketch.** Decision 5: the collection, `sketchCatalog(startOf)`, `offeredSketchTemplates`, the catalogue bar, the
   space menu.
6. **The spec.** Decision 6.
7. **Closed lists, fixtures and docs.** Decisions 7 and 8; `docs/business-studios.md` (what B23 offers and where it is
   read), `docs/sketch.md` (the catalogue is a collection, sizes from the business), `CLAUDE.md` "Where a change goes"
   (the Sketch catalogue row and the offer), the plan's B23 "As built".

Keep each commit green: `npm run typecheck`, `npm run typecheck:editor`, `npm run check:architecture`,
`npm run check:boundaries` and the tests the commit touches.

## Acceptance criteria

1. **`minimal`, Add item:** for the first bay of a new 200 cm wardrobe the list holds only Hanging rail, Long hang,
   Drawer, Shelf, Shoe rack, Upper boxes, Folded shelf and Small-item drawer, and Divider; no Trouser pull-out,
   Pull-out basket or Pull-down rail. Changing a fitting's type offers the same eight. `addMod('pants')` is refused with a message,
   and the design is unchanged.
2. **`minimal`, a saved design** holding a trouser rack opens, edits (a shelf added beside it), saves and reopens with
   the trouser rack, and its type menu shows Trouser pull-out as the current type.
3. **`minimal`, Auto design:** new wardrobes 60, 100, 200 and 300 cm wide, and a new chest, sideboard, TV unit and shoe
   cabinet, each give at least one proposal, and no proposal holds `pants`, `basket` or `lift`. Bay autofill on the
   200 cm wardrobe places none of them either.
4. **Public app:** the platform's `plannerConfig()` for the golden designs is deep-equal to before (no `fittings` key);
   golden, buildability and baseline hashes unchanged.
5. **`kitchen-studio`, Cabinets panel:** exactly four cards, Base cabinet, Drawer unit, Wall cabinet and Tall cabinet,
   in the sections Base cabinets, Wall cabinets and Tall cabinets; `addKitchenUnit('oven-tower')` is refused with a message and adds nothing; a saved
   kitchen with an oven tower opens and edits.
6. **Catalog check:** a profile offering kitchens with `kitchen-presets: { allow: ['drawers'] }` is refused at
   `collections.kitchen-presets`; so is one that offers the base preset but not the `base` unit. A profile offering no
   kitchen is not checked for it.
7. **Sketch catalogue:** under `kitchen-studio` it shows nothing ready-made (the line from decision 5); under `minimal`
   exactly the six templates it allows; under `joinery` the chest template is 100 cm wide and the TV unit 55 cm high (its
   B53 starting sizes), and on the platform both keep today's sizes. Under a test profile without `shelf`, the space
   menu has no Shelves fill and no Shelf choice.
8. **Spec:** under `minimal`, `shape: 'attic'` is refused at `wardrobes[0].shape`; under `kitchen-studio` any wardrobe is
   refused at `wardrobes[0]`; under a test profile without `shelf`, a layout with a `shelves` fill is refused at
   `wardrobes[0].layout`; under `minimal`, a spec with `for` builds without `pants`, `basket` or `lift`. On the platform
   `EXAMPLE_SPEC` builds as before.
9. **Guards:** no `"opens": "B23"` left in `scripts/closed-lists.json`; 17 collections; `check:architecture` and
   `check:boundaries` pass; the reach script shows `src/app/worker.ts` reaches neither `active-catalog.ts` nor
   `furniture-offer.ts`.

## Tests to run and what to report

```sh
npm run typecheck && npm run typecheck:editor && npm run check:architecture && npm run check:boundaries
node --import tsx --test tests/architecture/furniture-offer.test.ts tests/architecture/collections.test.ts \
  tests/architecture/fittings.test.ts tests/architecture/kitchen-registries.test.ts tests/architecture/design-spec.test.ts \
  tests/architecture/sketch-fittings.test.ts tests/architecture/resolve-catalog.test.ts tests/architecture/golden.test.ts \
  tests/architecture/buildability.test.ts tests/architecture/business-*.test.ts
node --import tsx --test tests/*.test.cjs
node scripts/check-add-item-flow.cjs   # Vite on port 4173; in cloud sessions use /opt/node-tools/node_modules/playwright
```

A test that installs a fixture lives in its own file (`business-offered-fittings-minimal.test.ts`,
`business-offered-kitchen-studio.test.ts`): one catalog per process. `business-directory-build.test.ts`'s Vite routing
test fails in cloud sandboxes on the base too (network): say so if it fails, do not fix it.

In the PR body: a `Worker session:` line, each acceptance criterion with its evidence (test name or output), what was
not verified, and any place where the code differed from this handoff and what you did.
