# Business studios: task list

## What this delivers

Woodwork businesses ask to personalise FurniDraw's studio editor with **their construction details, their library of
materials and their library of accessories**, so that **their clients can design their furniture: kitchens, laundry
rooms and dressings**. Many businesses will ask for the same.

**The goal is to build nothing twice.** Whatever differs from one woodwork company to the next is **configuration**,
entered by the company, never code written for it. Code is written once, for every company, and only when something is
new to the platform as a whole.

When the last task is done:

- one FurniDraw app serves any number of businesses, each at its own address, with its name and logo;
- every **dimension** of how a piece is built (boards, plinth or legs, backs, setbacks, fronts, reveals, rail drop,
  unit sizes, stock sheet...) is a **parameter** that a business sets within proven limits;
- every **library** (materials, finishes, front styles, accessories and their variants, handles, interior fittings,
  units and presets, appliances, furniture and categories) is a **collection** that a business narrows, extends with
  its own items, gives defaults and retires from;
- every **construction method** (joints, back fixing, base, edge banding, drawer system, carcass layout) is a
  **choice among registered methods**;
- its clients design **kitchens, laundry rooms and dressings** with only that business's details;
- everything a business offers is **proven buildable**, in every combination it allows;
- a business **enters and updates all of this itself** in an admin **generated from the registries**, with no code
  change and no deploy;
- a guard fails the build when a construction value or a library is left hardcoded;
- the public FurniDraw app is unchanged.

The technical background is [multi-tenant-investigation.md](multi-tenant-investigation.md). Its §4 (the catalog
installed at startup, a business as configuration), §5.3 (certification) and §6 (the business from the host, data
isolation) apply here. Its sections on prices, journeys and integrations do not: they are outside this request.

## Not in this plan

Not asked for in the request, so not planned: prices, quotes and taxes; how a business receives its clients'
designs (clients can use today's Share link); new languages; custom domains and embedding on a business's own site;
analytics per business; changes to credits and paid features; collaboration, approvals, API, webhooks, CNC exports.
Each can be planned separately when a business asks for it.

---

## How everything becomes configurable

Four frameworks carry everything that differs between businesses. Each is a registry in code, read through the
installed catalog, saved in the business profile, edited by a generated admin form and covered by certification.

| What differs between businesses | Framework | A business does | Built in |
|---|---|---|---|
| A number: board, back, front and shelf thickness, plinth height, leg height, setbacks, reveals and gaps, rail drop, drilling line, worktop thickness, end panels, unit heights and depths, wall unit height, size limits, stock sheet, kerf, trim, edge banding thickness | **Parameter registry** | Sets a default and narrows the range | B01, B07–B16 |
| A library: materials, handle and accessory finishes, front styles and profiles, glass, hardware variants of every type, handles, interior fittings, kitchen unit types, presets, appliances, furniture kinds, categories | **Collection registry** | Chooses what is offered, adds its own items, sets defaults, retires items | B02, B17–B22, B30 |
| A way of building: joint method, back fixing, base (plinth, legs), edge banding, drawer system, carcass layout | **Method registry** | Allows some methods, picks the default | B23–B28 |
| Who the studio is: name, logo, accent colour | **Profile `studio` section** | Fills it in | B03, B34 |

The **admin** (B39) draws its forms from these registries, and **certification** (B29) runs their combinations, so a
parameter, collection or method added later appears in both with no admin or certification code.

### When a business asks for something

1. **A value or item the frameworks already cover** (19 mm boards, its own oak, its own hinge model, legs instead of a
   plinth): the business enters it in the admin. No code, no deploy.
2. **A number the platform does not yet treat as a parameter**: register it once (`defineParameter`) and read it
   through the design. Every business can then set it.
3. **A new kind of thing** (another joint method, a runner with a new geometry, a new appliance): add one entry to the
   method or collection registry with its tests. Every business can then choose it.

Never a branch for one business, never a copy of a feature for another.

---

## Rules for every task

1. **One task at a time, in order.** A task starts when everything in its *Depends on* is merged. Each task is one pull
   request on a branch `claude/biz-<task id>-<short-name>`. Never push to `develop` or `main`.
2. **The public app must not change.** It is the business `furnidraw`, whose profile is generated from today's
   registries, and every parameter's default equals today's constant. Unless a task says *behaviour change*, these stay
   green **without re-recording**: `tests/architecture/golden.test.ts`, the hashes in
   `tests/fixtures/editor-baseline.json`, `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`. A task
   that must refresh a hash says so and why.
3. **No business-specific code.** Code never names or compares a business (`business === 'acme'`). B06 enforces this.
4. **No new hardcoded construction value or closed list.** A number that a woodwork company could choose differently is
   a registered parameter; a list a company could narrow or extend is a registered collection; a way of building is a
   registered method. B06's coverage guard enforces this; a constant that is truly not a company's choice (maths,
   physics, a unit conversion) is classified as such with a reason.
5. **Registries stay the source.** Never copy registry contents into profiles, fixtures or code. Generate them.
6. **Choose and narrow, never widen.** A business picks values inside the platform's proven range, offers a subset of
   platform items, adds own items described in a collection's fields, and allows a subset of methods. A wider range or a
   new geometry is a platform change, made once (step 2 or 3 above).
7. **Read through the design.** Domain code reads a parameter with `param(design, key)` and a method with
   `method(design, family)`, never from the catalog directly, so a saved design keeps its own construction when the
   business's defaults change.
8. **Moves are separate from behaviour changes** (`CLAUDE.md`, How we work).
9. **Test in proportion.** Run the tests a task names; run `npm run check` where it says so. In cloud sessions run
   Playwright scripts with `/opt/node-tools/node_modules/playwright`.
10. **Docs.** Each task updates `docs/business-studios.md` (created in B01) and adds a row to `CLAUDE.md` "Where a change
    goes" when it creates a new place for changes.
11. **Human steps** (applying migrations, DNS, secrets) are written into the pull request; the task is done when the
    human confirms them.
12. **Report honestly** what was verified and what was not.

**Defaults.** A business's studio lives at `<business>.<BUSINESS_BASE_DOMAIN>` (a Worker variable). Its clients are
guests by default, as on FurniDraw today. One sign-in system for everyone; a business's staff are its members.

**Fixtures** in `tests/fixtures/businesses/`, used by tests throughout. They are chosen so that every framework is
exercised with values other than the public app's:

| Fixture | What it exercises |
|---|---|
| `joinery.json` | Kitchens, laundry rooms and dressings. Parameters: 19 mm carcass boards, 8 mm grooved backs, 22 mm fronts, 2 mm reveals, 120 mm legs, its own unit heights. Collections: its own oak and lacquer materials with textures, its own hinge, runner and handle, its own washing machine model, its own laundry preset, its own category names. Methods: dowels, grooved backs, legs with a clip-on plinth, 1 mm edge banding on visible edges, side-mount drawer runners, top between the sides |
| `kitchen-studio.json` | Kitchens only. Parameters: 18 mm boards, 100 mm plinth, narrowed base unit widths. Collections: a narrow selection of platform materials, finishes and accessories. Methods: cam joints only, the platform's drawer system |
| `minimal.json` | Dressings only. One material, one handle, one value or method wherever a choice exists: the fewest choices allowed, to catch anything that assumes more |

---

## Overview

| ID | Task | Part | Depends on | Size |
|---|---|---|---|---|
| B01 | Parameter registry | 1 Frameworks | — | M |
| B02 | Collection registry | 1 | — | M |
| B03 | Business profile generated from the registries | 1 | B01, B02 | M |
| B04 | `resolveCatalog` | 1 | B03 | M |
| B05 | Install the catalog behind existing lookups | 1 | B04 | L |
| B06 | Guards: no business code, nothing left hardcoded | 1 | B05 | M |
| B07 | Board thickness as a parameter: domain | 2 Every dimension a parameter | B06 | L |
| B08 | Board thickness: drawings, Make, sketch, commands, studio | 2 | B07 | L |
| B09 | Board thickness: viewport and editor | 2 | B08 | L |
| B10 | Plinth and base height | 2 | B07 | M |
| B11 | Backs, setbacks and the groove lip | 2 | B07 | M |
| B12 | Fronts: thickness, standoff, overlay, reveals, inner fronts | 2 | B07 | M |
| B13 | Interior: rail drop, fitting sizes, shelf thickness | 2 | B07 | M |
| B14 | Unit sizes, kitchen construction and size limits | 2 | B07 | M |
| B15 | Stock sheet and derived stock | 2 | B06 | S |
| B16 | Auto design reads the parameters | 2 | B09–B14 | M |
| B17 | Saved designs that know their catalog | 3 Every list a collection | B06 | M |
| B18 | Materials | 3 | B17 | L |
| B19 | Finishes, front styles and glass | 3 | B17 | M |
| B20 | Hardware and handles | 3 | B17 | L |
| B21 | Interior fittings, unit types and presets | 3 | B17 | L |
| B22 | Furniture kinds and categories | 3 | B21 | S |
| B23 | Method registry kit and joint methods: domain | 4 Construction methods | B06 | L |
| B24 | Joint methods: editor and 3D | 4 | B23 | M |
| B25 | Base methods: plinth, legs | 4 | B10, B24 | M |
| B26 | Edge banding | 4 | B24 | M |
| B27 | Drawer systems | 4 | B20, B24 | L |
| B28 | Carcass layout and drilling line | 4 | B24 | M |
| B29 | Certification over every combination | 4 | B16, B18–B22, B25–B28 | M |
| B30 | Laundry rooms | 5 Kitchen, laundry, dressing | B29 | L |
| B31 | Dressings | 5 | B29 | S |
| B32 | Database: businesses, addresses, members, profiles | 6 Many businesses | B29 | M |
| B33 | The business from the address | 6 | B32 | M |
| B34 | Studio opens as the business | 6 | B33 | M |
| B35 | Clients' designs belong to their business | 6 | B34 | M |
| B36 | Operator: create and manage businesses | 7 Self-service | B35 | M |
| B37 | Business admin: sign-in and members | 7 | B36 | M |
| B38 | Drafts: preview, certify, publish, roll back | 7 | B37 | M |
| B39 | Admin generated from the registries | 7 | B38 | L |
| B40 | Pictures and textures | 7 | B38 | M |
| B41 | Acceptance: two businesses side by side | 8 | all | M |

Parts 2, 3 and 4 can run in parallel once B06 is merged, as their dependencies allow.

---

## Part 1: Frameworks (no visible change)

### B01 Parameter registry

**Size** M · **Depends on** —

**Goal.** One way to declare any dimension a business may choose, so that the profile, the design, the editor fields,
the admin and certification all follow from one declaration. It generalises what exists today in
`KITCHEN_CONSTRUCTION_LIMITS` (`domain/kitchen/construction-limits.ts`), `SHELF_THICKNESS_MM`
(`make/make-construction.ts`) and `kitchen-construction-fields.ts`.

**Do.**
- `src/domain/construction/parameter-registry.ts`: `defineParameter({ key, unit, platform: { min, max, step }, saved,
  fallback, range, appliesTo, group, label, help })`.
  - `unit` is the unit the value is saved in today (`cm` for kitchen settings, `mm` for board stock); helpers convert to
    and from millimetres.
  - `saved` reads the value where the design saves it **today**, and `fallback` is today's value when nothing is saved,
    taken from today's code and never retyped. `range` narrows the platform range for one piece (a vent grille no
    wider than its unit).
  - `appliesTo` says whether the setting exists for a piece; it asks the unit, module or a trait, never a list of kinds.
- `PARAMETERS` holds the entries; `param(design, key)` returns the saved value, else (from B05) the installed catalog's
  default, else the fallback. `parameterRange(design, key)` gives the range for that piece.
- Storage does not change: existing settings keep their saved fields. Parameters that have no saved field today
  (from B07 on) are saved sparsely in `construction.params`.
- Re-express the ten kitchen construction settings, the wardrobe board stock and the shelf thickness as entries, with
  unchanged behaviour. `kitchen-construction-fields.ts`, `kitchen-construction.ts` and the codec read the entries.
  The detailed handoff is [handoffs/B01-parameter-registry.md](handoffs/B01-parameter-registry.md).
- Field descriptors live in `src/domain/construction/field-descriptors.ts`, shared with B02 and the admin (B39). B01
  adds the number descriptor only.
- Add the file to `REGISTRY_FILES` in `scripts/check-architecture.mjs`; start `docs/business-studios.md` and
  `docs/adding-a-parameter.md`.

**Acceptance criteria.**
- [ ] `tests/architecture/parameters.test.ts` walks every entry: default inside its range, a saved value round-trips
      through the codec, the editor field is generated, `appliesTo` resolves for every furniture kind.
- [ ] A test-only parameter added to a test registry gets a field, a saved value and a range with no other code.
- [ ] Kitchen construction fields and shelf thickness behave exactly as before; goldens unchanged.

**Verify.** New test; `kitchen.test.ts`, `make-construction.test.ts`, `npm run typecheck:editor`,
`npm run check:architecture`, `npm run check:boundaries`.

### B02 Collection registry

**Size** M · **Depends on** —

**Goal.** One way to declare any library a business may narrow or extend, with the same four operations everywhere:
**allow**, **add own**, **default** per slot, **retire**.

**Do.**
- `src/domain/catalog/collection-registry.ts`: `defineCollection({ key, items, idOf, slots, ownItem, extends,
  label, picture })`:
  - `items` reads today's registry (decors, hardware variants, handles...) and is never a copy;
  - `slots` are where a default applies (material zones: carcass, fronts, worktop, backing, drawers, backsplash; a
    hardware type; a furniture kind);
  - `ownItem` lists the fields of a business's own item as field descriptors (B01) plus the platform entry it is
    based on (`extends`: an own hinge is a platform hinge variant; an own material is a material type), so geometry,
    drilling and rules always come from the platform entry;
  - `label` and `picture` for lists and the admin.
- Register the existing libraries, behaviour unchanged: materials, handle finishes, accessory finishes, front styles,
  glass, every hardware type's variants, handles, interior fittings, kitchen unit types, piece presets, furniture kinds,
  furniture categories.
- `docs/adding-a-collection.md`.

**Acceptance criteria.**
- [ ] `tests/architecture/collections.test.ts` walks every collection: each item has an id and label, each slot's
      platform default is an item, an own item built from the descriptors resolves to its platform entry.
- [ ] A test-only collection gets allow, own items, defaults and retire with no other code.
- [ ] No list is copied: the test compares each collection's items with the registry it reads.

**Verify.** New test; typecheck, architecture, boundaries.

### B03 Business profile generated from the registries

**Size** M · **Depends on** B01, B02

**Do.**
- `src/domain/catalog/business-profile.ts`: a profile with `schemaVersion: 1` and four sections, each **derived from
  a registry**, never hand-listed:
  - `studio`: name, logo (`asset:` reference), accent colour;
  - `parameters`: per parameter key, a default and a range;
  - `collections`: per collection key, `allow` (ids or globs), `own` (items in that collection's fields), `defaults`
    per slot, `retired`;
  - `methods`: per method family (B23), `allow` and `default`. Empty until B23 registers families.
- `src/infrastructure/serialization/business-profile-codec.ts`: zod, strict, built from the registries' descriptors in
  the style of `project-codec.ts`. Unknown parameter, collection or method keys fail. Text is plain; colours are
  `#rrggbb`; pictures and textures are `asset:` references, never raw URLs.
- The three fixtures. Values for parameters and methods that are registered later are added by the task that registers
  them.

**Acceptance criteria.**
- [ ] The fixtures parse.
- [ ] Unknown keys, HTML, raw URLs, bad colours, a value outside the platform range and a wrong `schemaVersion` fail,
      each with the field's path.
- [ ] Registering a test-only parameter or collection makes it valid in a profile with no codec change.

**Verify.** New `business-profile.test.ts`; typecheck, architecture, boundaries.

### B04 `resolveCatalog`

**Size** M · **Depends on** B03

**Do.**
- `src/domain/catalog/platform-defaults.ts`: the public app as a profile, generated from the registries.
- `src/domain/catalog/resolve-catalog.ts`: `resolveCatalog(profile)` applies the profile to the platform, generically
  over the registries: ranges intersect (a range outside the platform's is an error, never clamped); `allow`
  intersects; own items get ids `b:<business>:<id>` and must extend an existing platform entry; a default must be
  offered and inside its range; retired items stay known.
- The catalog separates **known** items (everything that resolves, so saved designs keep opening) from **offered**
  items (what clients can pick), in every collection.

**Acceptance criteria.**
- [ ] `resolveCatalog({ schemaVersion: 1 })` equals the registries item for item and parameter for parameter.
- [ ] Each fixture resolves; `minimal` offers only what it allows.
- [ ] Widening (a range wider than the platform's, an unknown id, a default not offered, an own item extending nothing)
      fails with a path.
- [ ] The catalog is deeply frozen, with lookups by id.

**Verify.** New `resolve-catalog.test.ts`; typecheck, architecture, boundaries.

### B05 Install the catalog behind existing lookups

**Size** L · **Depends on** B04 · **Run** `npm run check`

**Do.** (Investigation §4.2, option A.)
- `src/domain/catalog/active-catalog.ts`: `installCatalog(catalog)` once per page or worker, and `activeCatalog()`;
  with nothing installed it uses the public app's catalog, so tests and agents keep working. Installing a different
  business a second time throws.
- `param()` (B01) falls back to the installed catalog's defaults. Collections' offered and known lists read it.
- Route the existing lookups through it: `getDecor` and the readers of `decorCatalog`; `hardware`,
  `requireHardware`, `hardwareByCategory`; handles; `piecePreset`; `furnitureModule` and `FURNITURE`; the furniture
  taxonomy. Constant arrays that a business can narrow become functions or getters (renames in separate move commits).
  Import-time values that a business can change become lazy (`contextual-actions.js`, users of `PIECE_PRESET_IDS` and
  `HANDLE_KINDS`).
- `src/app/editor.ts` installs the public catalog explicitly. The planner worker (`planner-worker-client.ts`,
  `planner-worker.ts`) receives the profile with its first message and installs it before planning.

**Acceptance criteria.**
- [ ] Golden, baseline, buildability, assembly-plan and engine tests pass **without re-recording**.
- [ ] With `minimal` installed in a fresh process, a platform material still resolves (known) while offered lists are
      narrowed, and `param()` returns `minimal`'s defaults for a design that saved none.
- [ ] A second, different install throws; the same one twice is a no-op.
- [ ] Auto design in the worker uses the installed catalog (test with a fake worker scope).

**Verify.** `npm run check`; `scripts/check-add-item-flow.cjs`.

### B06 Guards: no business code, nothing left hardcoded

**Size** M · **Depends on** B05

**Do.** Extend `scripts/check-architecture.mjs` and add `tests/architecture/configurability.test.ts`:
- **No business code.** Fail on comparisons with a business id or slug in `src/`; `b:<business>:` ids outside
  `src/domain/catalog/`; `installCatalog` outside `src/app/` and the planner worker; `activeCatalog()` in
  `src/infrastructure/` and Worker code (`src/app/worker.ts`, `api-router.ts`), which serve many businesses and receive
  the catalog as a parameter.
- **Constants ratchet.** In `scripts/architecture-baseline.json`, count per file the uses of the construction constants
  that Part 2 turns into parameters: `PANEL` (143 today), `PLINTH` (47), `BACK_PANEL` (10), `RAIL_DROP` (11),
  `PARTITION_SETBACK` (7), `FITTING_SETBACK` (5), `INNER_FRONT_REVEAL` (4), `INNER_FRONT_GAP` (2), `DOOR` (3),
  `BACK_REAR_LIP` (1), `STOCK`, `SYSTEM_LINE`, `MIN_HANGING_DEPTH`, `FRONT_REVEALS_MM`, and the literals in
  `wardrobe-planner.js` line 14. A count may only go down; Part 2 brings each to zero.
- **Coverage.** Every exported number, or object of numbers, in the construction modules (`domain/wardrobe/carcass.ts`,
  `catalog.js`, `front-styles.ts`, `domain/kitchen/`, `domain/make/`, `domain/furniture/`, `hardware/*` rules) is
  either a parameter's default source or listed in `scripts/fixed-constants.json` with a reason (`maths`, `physics`,
  `unit`, `platform-proven-limit`). A new exported constant fails until it is one or the other.
- **Closed lists.** A `z.enum` or literal union over items of a registered collection, or over methods, in
  `src/infrastructure/serialization/` or `src/domain/` fails (ratchet: `frontProfile` in `materials-schema.ts:14`, the
  handle and accessory finish enums, `JOINT_SYSTEMS`, `BACK_FIXINGS`, and the others found). Part 3 and Part 4 bring it
  to zero.

**Acceptance criteria.**
- [ ] Each rule has a failing sample in a test; the current tree passes with the ratchet's starting counts.
- [ ] Adding `export const NEW_GAP = 3` to `carcass.ts` fails, naming the two ways to fix it.

**Verify.** `npm run check:architecture`, the new test.

---

## Part 2: Every dimension a parameter

Each task here: registers its parameters (defaults from today's constants), replaces the raw constant with
`param(design, key)` or a value passed down from it, lowers the ratchet to zero for its constants, adds the values to
the fixtures, and proves a non-default value end to end. Goldens and baseline hashes stay unchanged at the defaults.

### B07 Board thickness as a parameter: domain

**Size** L · **Depends on** B06 · **Run** `npm run check`

**Do.**
- Parameters `carcassThickness` (today `PANEL`, 18 mm, from `catalog.js:18`), `shelfThickness` (exists), and for
  kitchens the same `carcassThickness`: `wardrobePanelThickness` (`carcass.ts`) stops returning `PANEL` for kitchens.
- Replace `PANEL` in `src/domain/` (geometry and wardrobe rules, wardrobe, kitchen, furniture, make's readers,
  `pieceBoards`, engine `buildModel`) with the design's value, passed as an argument where a function has no design.
  `wardrobe-planner.js` stays for B16.

**Acceptance criteria.**
- [ ] `PANEL` ratchet is zero in `src/domain/` outside the planner.
- [ ] A kitchen base unit and a wardrobe at 19 mm: `pieceBoards`, `buildModel` and `verifyPiece` give 19 mm boards with
      every internal width reduced accordingly, and certify with no findings.
- [ ] Goldens, buildability and engine tests pass without re-recording.

**Verify.** `npm run check`; new `parameter-board-thickness.test.ts`.

### B08 Board thickness: drawings, Make, sketch, commands, studio

**Size** L · **Depends on** B07

**Do.** Replace `PANEL` in `src/domain/drawings/`, `src/domain/make/`, `src/domain/sketch/`,
`src/domain/studio/`, `src/application/` (commands, spec) with the design's value.

**Acceptance criteria.**
- [ ] `PANEL` ratchet is zero outside `src/presentation/` and the planner.
- [ ] At 19 mm: the cutting list, cut layout, drawings, Make steps and hole positions, and a sketched piece all use
      19 mm.

**Verify.** `technical-drawings.test.ts`, `make.test.ts`, `sketch*.test.ts`, `buildability.test.ts`,
`assembly-plan.test.ts`.

### B09 Board thickness: viewport and editor

**Size** L · **Depends on** B08

**Do.** Replace `PANEL` in `src/presentation/` (viewport builders, dimensions, overlays, resize, door spaces) with the
design's value. Remove `PANEL` from `catalog.js` once no reader remains; move the value into the parameter entry.

**Acceptance criteria.**
- [ ] `PANEL` ratchet is zero everywhere but the planner; the constant no longer exists outside the registry.
- [ ] At 19 mm the 3D boards, dimensions and fitting edges agree with Make (a test compares viewport board boxes with
      `pieceBoards`).
- [ ] Baseline screenshots of the public app unchanged.

**Verify.** Viewport tests that cover boards; `scripts/check-add-item-flow.cjs`, a Playwright screenshot at 19 mm.

### B10 Plinth and base height

**Size** M · **Depends on** B07

**Do.** Parameter `plinthHeight` for every kind (today `PLINTH`, from the leg entry's `bottomGap`, and the kitchen
`plinthHeight` limit: one parameter, not two) and `plinthSetback`. `plinthOf` (`carcass.ts:68`) reads it. Replace the
47 uses of `PLINTH`.

**Acceptance criteria.**
- [ ] `PLINTH` ratchet is zero outside the planner.
- [ ] A wardrobe and a kitchen run at 100 mm and at 150 mm build, draw and certify; the worktop height follows.

**Verify.** `kitchen.test.ts`, `buildability.test.ts`, new parameter test.

### B11 Backs, setbacks and the groove lip

**Size** M · **Depends on** B07

**Do.** Parameters `backThickness` (`BACK_PANEL`, 6 mm), `backGrooveLip` (`BACK_REAR_LIP`), `partitionSetback`,
`fittingSetback` (`carcass.ts`). Each applies to the back fixing it concerns (the lip to grooved backs only, after
B23 through the method's own parameters). Replace their uses.

**Acceptance criteria.**
- [ ] Ratchet zero for these constants.
- [ ] An 8 mm grooved back: the groove in Make, the cutting list and the interior depth all follow and certify.

**Verify.** `make.test.ts`, `buildability.test.ts`, new parameter test.

### B12 Fronts: thickness, standoff, overlay, reveals, inner fronts

**Size** M · **Depends on** B07

**Do.** Parameters `frontThickness` (`DOOR.thickness` and the kitchen `frontThickness` limit: one parameter),
`frontStandoff` (`DOOR.standoff`), `frontReveal` (replaces the fixed list `FRONT_REVEALS_MM` [2, 3, 4] by a range and
step), `innerFrontGap`, `innerFrontReveal`. The overlay (`full`, `half`, `inset`) becomes a collection in B19; its
offered values come from there. Hinge choice (`hinge-choice`) follows the front thickness and overlay through the hinge
variants' own rules.

**Acceptance criteria.**
- [ ] Ratchet zero for `DOOR`, `INNER_FRONT_*`, `FRONT_REVEALS_MM`.
- [ ] 22 mm inset fronts with 2 mm reveals: door sizes, hinge choice, drawings and Make follow and certify.

**Verify.** `front-styles.test.ts`, `hinge-choice.test.ts`, `door-geometry.test.ts`, `door-styles-3d.test.ts`, `buildability.test.ts`.

### B13 Interior: rail drop, fitting sizes, shelf thickness

**Size** M · **Depends on** B07

**Do.** Parameters `railDrop` (`RAIL_DROP`), `minHangingDepth` (`MIN_HANGING_DEPTH`), and for each fitting kind the
size limits the fittings registry declares today (heights, depths, drawer heights, clearances in
`wardrobe-rules/clearances.js`), registered from the fitting entries so a new fitting brings its parameters with it.

**Acceptance criteria.**
- [ ] Ratchet zero for these constants outside the planner.
- [ ] `fittings.test.ts` checks every fitting's size parameters reach Add item, resize and clearances.
- [ ] A business's narrower drawer heights are offered in Add item and resize, and kept by the clearances.

**Verify.** `fittings.test.ts`, `technical-drawings.test.ts`, `tests/item-resize.test.cjs`, `tests/resize-target.test.cjs`.

### B14 Unit sizes, kitchen construction and size limits

**Size** M · **Depends on** B07

**Do.**
- Every kitchen construction limit becomes a registry entry (B01 seeded them): worktop thickness, end panels, corner
  strip, ventilation, fridge split.
- Default sizes and size limits of every kind become parameters: wardrobe width, height and depth; kitchen base, wall
  and tall unit widths, heights and depths (today 60×86×58, 60×70×35 at 142, 60×215×58); the wall unit height above the
  floor; each piece preset's sizes. `furnitureModule(design).sizes` reads them; every caller (resize commands, size
  fields and sliders, on-model pills, agent API) is unchanged.

**Acceptance criteria.**
- [ ] Under `kitchen-studio`, base units stop at its widths when dragged, typed or built by the agent API, with
      today's messages; a new wall unit sits at its elevation.
- [ ] Public app limits unchanged.

**Verify.** `kitchen.test.ts`, `kitchen-runs.test.ts`, `tests/resize-target.test.cjs`,
`tests/size-slider-session.test.cjs`.

### B15 Stock sheet and derived stock

**Size** S · **Depends on** B06

**Do.** Parameters `stockLength`, `stockWidth`, `sawKerf`, `stockTrim` (`STOCK` in `make/stock-sheet.ts`), and the
derived stock thicknesses in `decor-catalog.ts` (worktop 38, backing 6, backsplash 12 mm) as parameters the material
collection reads.

**Acceptance criteria.**
- [ ] Ratchet zero for `STOCK`.
- [ ] A 3050 × 1300 sheet with a 3.2 mm kerf changes the cut layout and the sheet count, and nothing else.

**Verify.** `make.test.ts`, `rule-stock-size.test.ts`, `decor-catalog.test.ts`.

### B16 Auto design reads the parameters

**Size** M · **Depends on** B09–B14 · **Run** `npm run check`

**Do.** `wardrobe-planner.js` takes a `plannerConfig` (board thickness, base, rail drop, lift travel, floor clearance,
fold thickness: today line 4 and line 14) built from the design's parameters, instead of importing `PANEL` and
`PLINTH`. Lift travel, floor clearance and fold thickness become parameters or are classified as fixed with a reason.
**Refresh the `wardrobe-planner.js` hash** in `editor-baseline.json` in the same commit, with the reason.

**Acceptance criteria.**
- [ ] Goldens unchanged at the defaults.
- [ ] Auto design at 19 mm boards and a 120 mm base plans every wardrobe from 60 to 300 cm and each result certifies.
- [ ] The constants ratchet is zero everywhere: the Part 2 rows are removed from the baseline.

**Verify.** `npm run check`.

---

## Part 3: Every list a collection

### B17 Saved designs that know their catalog

**Size** M · **Depends on** B06 · **Run** `npm run check`

**Do.**
- One generic catalog-aware check in the project codec (`project-codec.ts`, `materials-schema.ts`, `fronts-schema.ts`,
  `design-spec-codec.ts`): every id that belongs to a collection is validated against the **known** items of the
  catalog it is given, not against compiled lists. Kinds the code itself defines (`FITTING_KINDS` as code, `unit`,
  `product`) stay compiled.
- Designs record `catalog: { business, version }` (optional; absent means `furnidraw`), round-tripped by
  `editor-mapper.ts`.
- **Retire.** Retired items stay known and load, render and draw, but are not offered. A profile cannot drop an item an
  earlier published version offered unless it retires it (a pure check here; the history arrives in B32).
- A design from another business's catalog opens read-only with "Made with another studio", with *Make an editable
  copy* that replaces unknown items with this business's defaults and lists each replacement.

**Acceptance criteria.**
- [ ] Every existing fixture and golden loads unchanged.
- [ ] A design with a `b:joinery:` material saves and loads under `joinery`; under the public app it opens read-only and
      the copy replaces it and says so.
- [ ] A retired item loads, renders and draws but is not offered.

**Verify.** `npm run check`; `editor-migration.test.ts`, `fronts-saving.test.ts`, new `catalog-codec.test.ts`.

### B18 Materials

**Size** L · **Depends on** B17

**Do.**
- Every place that lists materials reads the collection's **offered** items per zone: the Finish panel and decor
  browser (`material-panel.ts`, `decor-browser.ts`, `domain/materials/material-browser.ts`), designer palettes
  (`designer-palettes.ts`: a palette whose materials are not all offered is hidden). New pieces use the zone defaults
  (`defaultMaterials` in `configured-materials.ts`, `default-design.ts`, `kitchen-design.ts`).
- **Own materials** in the collection's fields: name, the business's code, supplier as free text (the platform's
  manufacturer union stays for platform data), construction (melamine, lacquered MDF, veneer...), thickness, zones,
  grain direction, appearance values, texture and swatch as `asset:` references. They become `BoardDecorSKU`s like the
  platform's and get the derived stock (B15).
- `asset:` references resolve against the business's asset location (a catalog field; tests use a fixture folder). No
  other host is accepted.

**Acceptance criteria.**
- [ ] Under `kitchen-studio` the Finish panel shows only its materials in every zone and new pieces use its defaults.
- [ ] `joinery`'s own oak and lacquer appear in the Finish panel, render with their textures, keep their grain in the cut
      layout, and are named with its codes in the cutting list and drawings.
- [ ] A texture outside the business's asset location is rejected. Public app lists unchanged.

**Verify.** `decor-catalog.test.ts`, `decor-collection.test.ts`, `decor-textures.test.ts`, new
`business-materials.test.ts`; a Playwright screenshot of the Finish panel under `joinery`.

### B19 Finishes, front styles and glass

**Size** M · **Depends on** B17

**Do.** Open the closed lists into collections: handle finishes (`HANDLE_FINISH_CATALOG`), accessory finishes,
front styles and profiles (`FRONT_STYLES`, `frontProfile` in `materials-schema.ts:14`), front overlays
(`FRONT_OVERLAYS`), glass styles. Own items: a finish by name, code and colour or texture; a front profile by name,
code and the platform profile geometry it uses. The pickers in Doors & handles (`handles-panel.ts`) and the door style
picker show only offered items.

**Acceptance criteria.**
- [ ] The closed-list ratchet has no finish, front style, overlay or glass entry left.
- [ ] `joinery`'s own handle finish shows by its name in Doors & handles, renders in its colour and is named in the
      hardware list. `minimal` offers one front style and its door picker shows only it.

**Verify.** `handles.test.ts`, `front-styles.test.ts`, `fronts-saving.test.ts`.

### B20 Hardware and handles

**Size** L · **Depends on** B17

**Do.**
- Every hardware type has variants, as connectors, drawers, handles, hinges, kitchen and sliding do today: give legs and
  brackets, pull-outs, rails and supports their variant structure (`docs/adding-hardware.md`), behaviour unchanged.
- Per hardware type the business allows variants and picks a default. Make, the hardware list and the drawings use the
  design's choice where they use the platform's today (`wardrobe/hinges.ts`, `make/make-hardware.ts`,
  `wardrobe/drawer-runners.ts`, `wardrobe/drawer-mechanism.ts`).
- **Own products**: name, code, supplier, picture, and the platform type and variant they are. Geometry, drilling and
  load ratings always come from the variant. **Own handles** within a platform handle kind and its sizes.
- A fitting that needs an accessory the business does not offer (a cargo pull-out without a pull-out mechanism, a
  lift-up door without a lift fitting) is not offered in Add item, by asking the fitting's hardware, never by listing
  kinds.
- A test helper that builds a variant from a datasheet table and runs it through every consumer, and
  `docs/adding-an-accessory-for-a-business.md` for an accessory with a geometry the platform lacks (step 3 of *When a
  business asks*).

**Acceptance criteria.**
- [ ] Every hardware type has at least one variant; `hardware.test.ts` walks every variant through every consumer.
- [ ] `joinery`'s own hinge, runner and handle show by their names, codes and pictures in Doors & handles, Make
      (hardware tab and steps), the hardware list and the drawings, and Make drills them as their variants.
- [ ] Under `kitchen-studio` a fitting needing an accessory it lacks is not in Add item. Public app unchanged.

**Verify.** `hardware.test.ts`, `handles.test.ts`, `hinges.test.ts`, `hinge-choice.test.ts`, new
`business-accessories.test.ts`.

### B21 Interior fittings, unit types and presets

**Size** L · **Depends on** B17

**Do.**
- The business allows interior fittings (`FITTINGS`), kitchen unit types (`KITCHEN_UNITS`) and piece presets
  (`PIECE_PRESETS`); Add item, the Cabinets panel (`kitchen-panel.ts`) and starter links show only those.
- **Own presets as data**: a preset is a furniture kind, sizes (inside the parameter ranges), fittings by bay or
  section, fronts and defaults, written in the profile in the design-spec form (`src/application/spec/`), so a business
  publishes its own wardrobe, kitchen unit or storage piece without code. Own presets are certified (B29).
- Own unit types: a platform unit type with the business's name, code and default sizes and fittings.

**Acceptance criteria.**
- [ ] `joinery`'s own preset appears in Add furniture, opens as designed and certifies.
- [ ] `minimal` offers only its fittings in Add item; a design using another fitting still opens.

**Verify.** `fittings.test.ts`, `kitchen-registries.test.ts`, `design-spec.test.ts`, `scripts/check-add-item-flow.cjs`.

### B22 Furniture kinds and categories

**Size** S · **Depends on** B21

**Do.** Furniture kinds (`FURNITURE`) and categories (`FURNITURE_CATEGORIES`, `ROOMS`) as collections: the business
offers kinds and categories, renames categories and places its own presets in them. The Add sheet (`furniture-catalog.ts`)
hides empty categories.

**Acceptance criteria.**
- [ ] `kitchen-studio` offers kitchens only; `minimal` dressings only; `joinery` uses its own category names.
- [ ] `furniture-taxonomy.test.ts` passes for every fixture.

**Verify.** `furniture-taxonomy.test.ts`, `scripts/check-add-item-flow.cjs`.

---

## Part 4: Construction methods

### B23 Method registry kit and joint methods: domain

**Size** L · **Depends on** B06 · **Run** `npm run check`

**Goal.** Every way of building is an entry in a method family, chosen per design, so a business's way of building is a
choice, or one new entry for all businesses, never a branch. Today `'confirmat' | 'cam' | 'dowel'` is branched in about
ten files.

**Do.**
- `src/domain/construction/method-registry.ts`: `defineMethodFamily({ key, default, appliesTo })` and
  `defineMethod({ family, key, parameters, hardware, label, picture, ... })`. A method can bring its own parameters
  (B01) and hardware types (B20). `method(design, family)` reads the design's choice. A consumer-walk test helper and a
  certification hook come with the kit.
- `joint` family: one entry per joint method with its hardware, hole pattern per joint, fixing and verify rules, bore
  spacing, assembly steps and their wording keys, 3D model key, and whether it needs drilling or grooving by machine.
  Move the per-method branches out of `make-joints.ts`, `make-fixing.ts`, `make-verify.ts`, `bore-clearance.ts`,
  `assembly-plan.ts` and `make-commands.ts`.
- `back` family: nailed and grooved, from `BACK_FIXINGS`, with the groove lip as the grooved method's parameter.
- `JOINT_SYSTEMS` and `BACK_FIXINGS` stop being literal unions; the registry is in `REGISTRY_FILES`.
- `docs/adding-a-construction-method.md`.

**Acceptance criteria.**
- [ ] No comparison with a method's key remains in `src/domain` or `src/application`.
- [ ] Buildability, assembly-plan, golden and Make tests pass without re-recording.
- [ ] A test-only family with two methods is walked and certified by the kit alone.

**Verify.** `npm run check`; new `methods.test.ts`.

### B24 Joint methods: editor and 3D

**Size** M · **Depends on** B23

**Do.** Move the remaining branches in `viewport/hardware.ts`, `viewport/hardware-models.ts`, `make/make-play-3d.ts`
and `make/assembly-plan-text.ts` to the entries. Make's joint and back choices offer the business's allowed methods,
and new pieces start with its defaults. Add the method rows to `CLAUDE.md`.

**Acceptance criteria.**
- [ ] No method comparisons remain in `src/`.
- [ ] Make's 3D, steps and text are unchanged for every method; a fake fourth joint method reaches every consumer.
- [ ] Under `joinery` a new piece starts with dowels and grooved backs in Make, the cutting list and the drawings.

**Verify.** `methods.test.ts`, `assembly-studio.test.ts`, `scripts/check-assembly-studio.cjs`.

### B25 Base methods: plinth, legs

**Size** M · **Depends on** B10, B24

**Do.** A `base` family: `plinth` (today) and `legs` with a clip-on plinth, using the leg hardware (`LEG_ENTRY`) and its
variants, each with its parameters (plinth height and setback; leg height and adjustment range). Make sets out legs and
clips, the drawings show them, the 3D draws them.

**Acceptance criteria.**
- [ ] A kitchen run and a wardrobe on 120 mm legs build, draw, set out in Make and certify.
- [ ] Public app unchanged (plinth stays the default).

**Verify.** `buildability.test.ts`, `kitchen.test.ts`, `make.test.ts`.

### B26 Edge banding

**Size** M · **Depends on** B24

**Do.** An `edging` family: `none` (today, the default) and `banded` with parameters (thickness per edge class:
visible, hidden) and a rule of which edges each board gets. The cutting list deducts banding from cut sizes and lists
banded edges per board; the drawings mark them; the material can name its banding as an own item.

**Acceptance criteria.**
- [ ] With 1 mm banding on visible edges, cut sizes are reduced on banded edges only, and the edge list totals match the
      boards.
- [ ] Public app cutting list unchanged.

**Verify.** `make.test.ts`, `technical-drawings.test.ts`.

### B27 Drawer systems

**Size** L · **Depends on** B20, B24

**Do.** A `drawer` family: today's knock-down box on bottom-mounted runners (default), side-mount runners, undermount
runners. Each takes its box clearances and runner lengths from its runner variants (B20) and sets out its box in Make
(`docs/drawer-assembly.md`).

**Acceptance criteria.**
- [ ] A wardrobe and a kitchen drawer unit with side-mount runners build, set out the box with its side clearances and
      certify.
- [ ] Public app drawers unchanged.

**Verify.** `buildability.test.ts`, `drawer-installation.test.ts`, `drawer-mechanism.test.ts`, `make.test.ts`.

### B28 Carcass layout and drilling line

**Size** M · **Depends on** B24

**Do.** A `carcass` family: top and bottom over the sides (today's) or between the sides; `pieceBoards`, Make, the
cutting list and the 3D follow. Parameter `drillingLine` (`SYSTEM_LINE`, 37 mm, `make-hardware.ts:40`) and the hole
spacing.

**Acceptance criteria.**
- [ ] Top between the sides gives the right board lengths in Make and the 3D, and certifies in every joint method.
- [ ] A 37 mm line moved to 35 mm moves every runner, plate and pin hole; `SYSTEM_LINE` ratchet zero.

**Verify.** `make.test.ts`, `buildability.test.ts`.

### B29 Certification over every combination

**Size** M · **Depends on** B16, B18–B22, B25–B28

**Do.**
- `src/domain/catalog/certify.ts`: `certifyCatalog(catalog)` builds the combinations a business allows **from the
  registries**: every offered furniture kind, unit type and preset (own presets included); every allowed method in every
  family; each parameter at the ends of its range and at its default; default materials and accessories. To keep the
  number of runs bounded it covers every pair of choices (pairwise) and every value at least once. It runs `verifyPiece`,
  the assembly plan closures and `manufacturing-validation`, and returns findings naming piece, methods and values.
  Move the helpers out of `buildability.test.ts` into library code; do not copy them.
- `scripts/business-profile.mjs`: `validate <file>`, `certify <file>`, `diff <a> <b>` (added, removed, retired, changed
  values).
- `tests/architecture/business-certification.test.ts` certifies every fixture, and every profile in
  `tests/fixtures/businesses/published/` once B32 exports them, so a platform change that breaks a business fails CI.

**Acceptance criteria.**
- [ ] The three fixtures certify; a profile with a combination that cannot be built fails, naming the piece, methods and
      values.
- [ ] A test-only parameter or method added to a registry is certified with no change to `certify.ts`.
- [ ] One profile certifies in under 60 seconds locally.

**Verify.** The new test, `buildability.test.ts`.

---

## Part 5: Kitchens, laundry rooms and dressings

### B30 Laundry rooms

**Size** L · **Depends on** B29

**Goal.** Clients can design a laundry room. Today the platform has a pull-out laundry basket but no washing machine or
dryer.

**Do.**
- An `appliances` collection (the dishwasher and fridge housings join it): a washing machine and a tumble dryer as
  platform entries with their width, height and depth as the entry's fields, the `appliance` trait, and the housings
  they go in: under the worktop in a base unit, and a stacked tower in a tall unit (dryer on the washer, with a shelf or
  pull-out between). Follow how the dishwasher and fridge housing are built (`kitchen-design.ts`, `kitchen-fit.ts`).
  A business adds **its own appliance models** with their sizes inside the platform's ranges, and the housing follows.
- Their 3D models (`kitchen-fitting-renderer.ts`), drawing symbols (`plan-symbols.ts`, `appliance-details.ts`), Make
  (the housing around them, no boards for the appliance), the cards in the Cabinets panel.
- Laundry presets as data (B21): a washer under the worktop, a washer and dryer side by side, a stacked tower, a tall
  cleaning cupboard, a sink unit, wall cupboards, with a pull-out laundry basket where it fits.
- A "Laundry" category (B22) holding them.

**Acceptance criteria.**
- [ ] A laundry room with a stacked tower and a washer under a worktop can be designed from the Add sheet.
- [ ] `joinery`'s own washer model sets its housing's size; it draws with appliance symbols and Make sets out the
      housings.
- [ ] Every laundry preset certifies in every method combination; existing kitchen presets are unchanged.

**Verify.** `buildability.test.ts`, `fittings.test.ts`, `appliance-drawings.test.ts`, `kitchen-fit.test.ts`,
`furniture-taxonomy.test.ts`, new `laundry.test.ts`.

### B31 Dressings

**Size** S · **Depends on** B29

**Do.** Dressings are today's wardrobes and the walk-in room template (`domain/studio/studio-templates.ts`). A
"Dressing" category (B22) with dressing presets as data (B21) and the walk-in template as a starting room. The walk-in
template's sizes are parameters.

**Acceptance criteria.**
- [ ] Under `minimal`, a client starts a walk-in dressing room, adds wardrobes, and sees only its materials, handles,
      sizes and construction.
- [ ] Public app unchanged.

**Verify.** `furniture-taxonomy.test.ts`, a Playwright run of the walk-in start.

---

## Part 6: Many businesses, one app

### B32 Database: businesses, addresses, members, profiles

**Size** M · **Depends on** B29

**Do.** One migration:
- `businesses` (id, name, status, published profile), with the row `furnidraw`;
- `business_addresses` (host, business, verified);
- `business_members` (business, user, role: `owner`, `admin`);
- `business_profiles` (immutable versions: document, schema version, status `draft`/`certified`/`published`/`retired`,
  certification result, checksum, author);
- `business_audit`;
- `business_id` on `design_sessions`, default `furnidraw`.

Row-level security: members read and change only their business's rows, by role. Profiles change only through
`security definer` functions that check the role and write the audit. Publishing needs `certified`. A design's
business and owner cannot change after it is created. Update `database.types.ts`. Add a script that exports published
profiles into `tests/fixtures/businesses/published/` for B29.

`supabase/tests/business_isolation.sql`: a member of one business cannot read or change another's profiles, members,
addresses or audit; a non-member reads nothing.

**Acceptance criteria.**
- [ ] The migration applies on a fresh database and on a copy of development; existing designs get `furnidraw`.
- [ ] `business_isolation.sql`, `session_access.sql` and `account_merge.sql` pass on development; `account_merge`
      keeps each design's business.

**Human steps.** Apply to development, run the SQL tests there, then apply to production.

### B33 The business from the address

**Size** M · **Depends on** B32

**Do.**
- A `BusinessDirectory` port: `byHost(host)` returns the business, its status and its published profile. Adapters:
  Supabase (with a 60-second cache) and a file adapter over the fixtures for development and tests.
- The Worker (`worker.ts`) and the development server resolve every request: FurniDraw's own hosts are `furnidraw`;
  `<business>.<BUSINESS_BASE_DOMAIN>` is that business; `<business>.localhost` in development; anything else is 404,
  never the public app. A suspended business gets a plain "unavailable" page.

**Acceptance criteria.**
- [ ] Each kind of host maps correctly in tests; unknown hosts get 404.
- [ ] A newly published profile is served within 60 seconds with no deploy.
- [ ] `cloudflare-production.test.ts` passes.

**Human steps.** Set `BUSINESS_BASE_DOMAIN`, a wildcard DNS record and certificate, and the Worker route for it.

### B34 Studio opens as the business

**Size** M · **Depends on** B33

**Do.**
- The Worker writes the business's published profile into the editor page (`HTMLRewriter`, a JSON script element);
  the development server does the same. `run_worker_first` covers the editor page.
- `src/app/editor.ts` validates it, resolves and installs the catalog, then mounts the editor. A missing or invalid
  profile on a business's host shows the startup error, never the public app.
- The studio shows the business's name and logo where it shows FurniDraw's, and its accent colour through the existing
  tokens (`--acc` in `editor.css`); the page title, favicon and `manifest.json` name follow. FurniDraw's marketing
  pages are served only on FurniDraw's own hosts; a business's `/` opens its studio.

**Acceptance criteria.**
- [ ] `joinery.localhost:5173/editor/` opens with its name, logo and colour, and its parameters, collections and methods,
      with no flash of FurniDraw.
- [ ] `localhost:5173/editor/` is the public app, unchanged.
- [ ] New `scripts/check-businesses.cjs` (Playwright) opens each fixture business and checks the above.

**Verify.** The new script, `scripts/check-editor-entry.mjs`, `npm run check:seo`.

### B35 Clients' designs belong to their business

**Size** M · **Depends on** B34

**Do.**
- Saving writes `business_id` from the installed catalog (`infrastructure/supabase/project-repository.ts`); a trigger
  refuses unknown or suspended businesses.
- The design library on a business's host lists only that business's designs; browser drafts are kept per business
  (`infrastructure/persistence/browser-drafts.ts`).
- Shared links: a design shared on one business's host opens on that host only; elsewhere it says it belongs to another
  studio. Replace the open read in `session_read` with `open_shared_session(id, business)`.

**Acceptance criteria.**
- [ ] SQL tests: a shared design of one business is not returned for another; a design cannot move between businesses.
- [ ] Sharing on the public app works as before.

**Verify.** `supabase/tests/session_access.sql` (extended), `automatic-session.test.ts`, `design-link.test.ts`,
`scripts/check-design-workspace.cjs`.

---

## Part 7: Businesses manage it themselves

### B36 Operator: create and manage businesses

**Size** M · **Depends on** B35

**Do.** An operator page (`admin.html`, a Vite entry, on FurniDraw's own host, for operators only): create a business
(id, name, address), invite its first owner by email, suspend and resume it, see its profile versions and
certification. Every action goes through checked database functions and the audit.

**Acceptance criteria.**
- [ ] An operator creates `acme`, and `acme.<BUSINESS_BASE_DOMAIN>` opens a studio named Acme with platform defaults
      within a minute, with no deploy.
- [ ] A non-operator is refused by every function (SQL test).

### B37 Business admin: sign-in and members

**Size** M · **Depends on** B36

**Do.** `admin.html` on a business's host: sign in, then a shell whose sections are generated in B39. Owners invite and
remove admins; the last owner cannot be removed. Reuse the editor's components and tokens so the admin carries the
business's look.

**Acceptance criteria.**
- [ ] An owner invites an admin who then signs in and sees the shell.
- [ ] Members of one business cannot see or change another (SQL and function tests).

### B38 Drafts: preview, certify, publish, roll back

**Size** M · **Depends on** B37

**Do.** The mechanics every admin form uses: a change saves a **draft** version, validated with the codec, errors shown
next to their fields; **Preview** opens the studio with the draft for members only (checked by the Worker);
**Certify** runs `certifyCatalog` on the server and stores the findings; **Publish** needs a passing certification and
shows the difference from the published version (`diff` from B29); **Roll back** republishes an earlier certified
version. Retirement rules from B17 apply on publish.

**Acceptance criteria.**
- [ ] A draft is invisible to clients until published; preview shows it to members only.
- [ ] A draft that cannot be built cannot be published, and the findings say why.
- [ ] Removing a published item forces it to *retired*.

### B39 Admin generated from the registries

**Size** L · **Depends on** B38

**Goal.** No admin page is written by hand for a parameter, a collection or a method. Adding one to a registry adds it
to the admin.

**Do.** One renderer in `src/presentation/business-admin/` over the field descriptors (B01) and the registries:
- **Construction**: parameters grouped by their `group` (boards, base, backs, fronts, interior, units, stock), each a
  number field with its unit, the platform range shown and enforced, the business's range and default; method families
  as choices with allowed and default, each with its label, help and picture.
- **Libraries**: one list editor per collection: search and filter, offered on or off, defaults per slot, retire, and a
  form for own items generated from the collection's `ownItem` fields, with the platform entry to extend chosen from a
  list (and B20's "ask us to add it" link when none fits).
- **Studio**: name, logo and accent colour (checked for readable contrast).
- Each form shows the live preview of a sample piece from the draft where the section has one.

**Acceptance criteria.**
- [ ] A test-only parameter, collection and method family, registered in a test, appear in the admin, save to a draft
      and certify, **with no admin code**.
- [ ] An admin switches to dowels, 19 mm boards and legs, adds an own oak and an own hinge, previews a kitchen unit in
      Make, certifies and publishes; clients' new pieces use them.
- [ ] A value outside the platform range cannot be saved; an own item without its platform entry cannot be saved.

**Verify.** New admin tests; a Playwright run of the scenario.

### B40 Pictures and textures

**Size** M · **Depends on** B38

**Do.** Storage `business-assets/<business>/`, public to read, written only by the business's admins; the `asset`
field descriptor uploads to it. Images only (PNG, JPEG, WebP; no SVG), size and dimension limits, the type checked from
the file's bytes; textures resized to the sizes the 3D view uses.

**Acceptance criteria.**
- [ ] An admin uploads a texture for an own material and a logo; both show in the preview.
- [ ] An SVG, an oversized file or a file in another business's folder is refused.

---

## Part 8: Acceptance

### B41 Acceptance: two businesses side by side

**Size** M · **Depends on** all

**Do.** `scripts/check-business-onboarding.cjs` (Playwright, against development) runs the scenario below. Turn
`docs/business-studios.md` into the guide for onboarding a business and for the three cases of *When a business asks*,
and update `CLAUDE.md`.

**Scenario: all must pass, with no commit and no deploy between steps 1 and 6.**
1. An operator creates two businesses, `alpha` and `beta`, and invites their owners.
2. `alpha`'s owner sets: dowel joints, grooved 8 mm backs, 19 mm boards, legs at 120 mm, 1 mm edge banding, side-mount
   drawers, top between the sides, inset 22 mm fronts with 2 mm reveals, its stock sheet; two own materials with
   textures as front and carcass defaults; an own hinge, runner and handle as defaults; an own washing machine; an own
   wardrobe preset; kitchens, laundry rooms and dressings with its own category names; its name and logo. It previews,
   certifies and publishes.
3. `beta`'s owner sets: cam joints, 18 mm boards, a 100 mm plinth; a few platform materials and finishes; platform
   accessories; kitchens only, with narrower base unit widths; its name and logo. It publishes.
4. A client on `alpha`'s address designs a kitchen, a laundry room with a stacked tower, and a walk-in dressing. They see
   only `alpha`'s materials, accessories and presets, and Make, the cutting list and the drawings show `alpha`'s
   construction and codes.
5. A client on `beta`'s address sees only kitchens, only `beta`'s choices and widths, and cam joints on a plinth in Make.
6. `alpha`'s client's shared design does not open on `beta`'s address or on furnidraw.com, and each business's members
   see only their own business in the admin.
7. A developer registers one new parameter; after a deploy it appears in both admins with the platform default, and
   neither business's studio changes until it sets the value.
8. furnidraw.com is unchanged: goldens, baseline hashes, buildability and the existing Playwright checks pass.

**Acceptance criteria.**
- [ ] The scenario passes end to end on development, recorded with screenshots in the pull request.
- [ ] `npm run check` passes; every published profile certifies in CI; the architecture check finds no
      business-specific code, and the constants and closed-list ratchets are empty.
