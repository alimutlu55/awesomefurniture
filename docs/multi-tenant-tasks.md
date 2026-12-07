# Business studios: task list

## What this delivers

Woodwork businesses ask to personalise FurniDraw's studio editor with **their construction details, their library of
materials and their library of accessories**, so that **their clients can design their furniture: kitchens, laundry
rooms and dressings**. Many businesses will ask for the same, so this is built once for all of them.

When the last task is done:

- one FurniDraw app serves any number of businesses, each at its own address, with its name and logo;
- each business has its **construction details** (how its pieces are built, and the sizes it makes), its **materials
  library** and its **accessories library**, and its clients' editor uses only those;
- every piece a business offers is **proven buildable** in its construction with its accessories;
- its clients design **kitchens, laundry rooms and dressings**;
- a business **enters and updates all of this itself**, with no code change and no deploy;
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

## Rules for every task

1. **One task at a time, in order.** A task starts when everything in its *Depends on* is merged. Each task is one pull
   request on a branch `claude/biz-<task id>-<short-name>`. Never push to `develop` or `main`.
2. **The public app must not change.** It is the business `furnidraw`, whose profile is generated from today's
   registries. Unless a task says *behaviour change*, these stay green **without re-recording**:
   `tests/architecture/golden.test.ts`, the hashes in `tests/fixtures/editor-baseline.json`,
   `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`.
3. **No business-specific code.** Code never names or compares a business (`business === 'acme'`). Everything that
   differs between businesses comes from its profile. B04 enforces this.
4. **Registries stay the source.** Never copy registry contents into profiles, fixtures or code. Generate them.
5. **Choose and narrow, never widen.** A business chooses among what the platform supports, narrows ranges, adds its
   own materials and accessory products, and sets parameters within proven ranges. Anything new in kind (a new joint
   method, an accessory with a new geometry) is added once to the platform, for every business, with its tests.
6. **Moves are separate from behaviour changes** (`CLAUDE.md`, How we work).
7. **Test in proportion.** Run the tests a task names; run `npm run check` where it says so. In cloud sessions run
   Playwright scripts with `/opt/node-tools/node_modules/playwright`.
8. **Docs.** Each task updates `docs/business-studios.md` (created in B01) and adds a row to `CLAUDE.md` "Where a change
   goes" when it creates a new place for changes.
9. **Human steps** (applying migrations, DNS, secrets) are written into the pull request; the task is done when the
   human confirms them.
10. **Report honestly** what was verified and what was not.

**Defaults.** A business's studio lives at `<business>.<BUSINESS_BASE_DOMAIN>` (a Worker variable). Its clients are
guests by default, as on FurniDraw today. One sign-in system for everyone; a business's staff are its members.

**Fixtures** in `tests/fixtures/businesses/`, used by tests throughout:

| Fixture | What it exercises |
|---|---|
| `joinery.json` | Kitchens, laundry rooms and dressings; dowel joints, grooved backs, 19 mm boards; its own oak and lacquer materials with textures; its own hinges, runners and handles |
| `kitchen-studio.json` | Kitchens only; cam joints, 18 mm boards; a narrow selection of platform materials and accessories; narrowed kitchen sizes |
| `minimal.json` | Dressings only; the fewest choices allowed, to catch anything that assumes more |

---

## Overview

| ID | Task | Part | Depends on | Size |
|---|---|---|---|---|
| B01 | Business profile: schema and fixtures | 1 Foundation | — | M |
| B02 | Platform defaults and `resolveCatalog` | 1 | B01 | M |
| B03 | Install the business catalog behind existing lookups | 1 | B02 | L |
| B04 | Guard against business-specific code | 1 | B03 | S |
| B05 | Materials offered and default materials | 2 Materials | B04 | M |
| B06 | Saved designs that know their catalog | 2 | B05 | M |
| B07 | A business's own materials | 2 | B06 | M |
| B08 | Accessories offered and default accessories | 3 Accessories | B06 | M |
| B09 | A business's own accessory products | 3 | B08 | M |
| B10 | Turning a new accessory into a platform entry | 3 | B09 | S |
| B11 | Construction choices and defaults | 4 Construction | B06 | M |
| B12 | Sizes a business makes | 4 | B11 | S |
| B13 | Joint methods as a registry: domain | 4 | B11 | L |
| B14 | Joint methods as a registry: editor and 3D | 4 | B13 | M |
| B15 | Construction registry kit for further details | 4 | B14 | M |
| B16 | Certification: everything offered can be built | 4 | B07, B09, B12, B15 | M |
| B17 | Furniture a business offers | 5 Kitchen, laundry, dressing | B16 | S |
| B18 | Laundry rooms | 5 | B17 | L |
| B19 | Dressings | 5 | B17 | S |
| B20 | Database: businesses, addresses, members, profiles | 6 Many businesses | B16 | M |
| B21 | The business from the address | 6 | B20 | M |
| B22 | Studio opens as the business | 6 | B21 | M |
| B23 | Clients' designs belong to their business | 6 | B22 | M |
| B24 | Operator: create and manage businesses | 7 Self-service | B23 | M |
| B25 | Business admin: sign-in and members | 7 | B24 | M |
| B26 | Profile drafts: preview, certify, publish, roll back | 7 | B25 | M |
| B27 | Admin: construction details | 7 | B26 | M |
| B28 | Admin: materials library | 7 | B26 | L |
| B29 | Admin: accessories library | 7 | B26 | M |
| B30 | Admin: furniture offered, name and logo | 7 | B26 | S |
| B31 | Acceptance: two businesses side by side | 8 | all | M |

---

## Part 1: Foundation (no visible change)

### B01 Business profile: schema and fixtures

**Size** M · **Depends on** —

**Do.**
- `src/domain/catalog/business-profile.ts`: types for a profile with `schemaVersion: 1` and these sections only:
  - `studio`: name, logo (`asset:` reference), accent colour;
  - `construction`: allowed and default joint method, back fixing, panel and shelf thickness, stock sheet and saw kerf,
    plinth height, and size ranges per kind;
  - `materials`: platform materials allowed (glob over ids), own materials added, materials retired, defaults per zone
    (carcass, fronts, worktop, backing, drawers, backsplash);
  - `accessories`: per hardware type the allowed and default variant; handles allowed (kinds, sizes, finishes); own
    products added (name, code, supplier, picture) pointing at a platform type and variant; products retired;
  - `furniture`: kinds and presets offered.
- `src/infrastructure/serialization/business-profile-codec.ts`: zod, strict objects, in the style of
  `project-codec.ts`. Text is plain. Colours are `#rrggbb`. Pictures and textures are `asset:` references, never raw
  URLs.
- The three fixtures listed above.
- Start `docs/business-studios.md`: what a profile is and the rules above.

**Acceptance criteria.**
- [ ] The fixtures parse.
- [ ] Unknown keys, HTML, raw URLs, bad colours and a wrong `schemaVersion` are rejected, each with the field's path.
- [ ] No registry content is copied into the types.

**Verify.** New `business-profile.test.ts`; `npm run typecheck:editor`, `npm run check:architecture`,
`npm run check:boundaries`.

### B02 Platform defaults and `resolveCatalog`

**Size** M · **Depends on** B01

**Do.**
- `src/domain/catalog/platform-defaults.ts`: the full platform as a profile, **generated from the registries**
  (`decorCatalog`, `HARDWARE`, `HANDLES` and handle finishes, `FURNITURE`, `PIECE_PRESETS`, `KITCHEN_UNITS`,
  `FURNITURE_CATEGORIES`, `JOINT_SYSTEMS`, `BACK_FIXINGS`, `SHELF_THICKNESS_MM`, `STOCK`, module `sizes`).
- `src/domain/catalog/resolve-catalog.ts`: `resolveCatalog(profile)` merges a business profile over the defaults.
  `allow` intersects with the platform; own items are added with ids `b:<business>:<id>`; `default` must be offered;
  ranges intersect, and a range outside the platform's is an error, never clamped.
- The catalog separates **known** items (everything that resolves, so saved designs keep opening: platform, own,
  retired) from **offered** items (what clients can pick).

**Acceptance criteria.**
- [ ] `resolveCatalog({ schemaVersion: 1 })` equals the registries item for item (a test compares every list).
- [ ] Each fixture resolves; `minimal` offers only what it allows.
- [ ] Widening (a wardrobe wider than the platform allows, an unknown id, a default not offered) fails with a path.
- [ ] The catalog is deeply frozen, with lookups by id.

**Verify.** New `resolve-catalog.test.ts`; typecheck, architecture, boundaries.

### B03 Install the business catalog behind existing lookups

**Size** L · **Depends on** B02 · **Run** `npm run check`

**Do.** (Investigation §4.2, option A.)
- `src/domain/catalog/active-catalog.ts`: `installCatalog(catalog)` once per page or worker, and `activeCatalog()`;
  with nothing installed it uses the public app's catalog, so tests and agents keep working. Installing a different
  business a second time throws.
- Route the existing lookups through it: `getDecor` and the readers of `decorCatalog`; `hardware`,
  `requireHardware`, `hardwareByCategory`; handles; `piecePreset`; `furnitureModule` and `FURNITURE`; the furniture
  taxonomy; `STOCK`. Constant arrays that a business can narrow become functions or getters (rename in separate move
  commits).
- Make import-time values that a business can change lazy (`contextual-actions.js`, users of `PIECE_PRESET_IDS` and
  `HANDLE_KINDS`). Leave `carcass.ts` constants (`DOOR`, `RAIL_DROP`, `INNER_FRONT_REVEAL`, `PANEL`) as they are:
  they are platform values (investigation §8.4).
- `src/app/editor.ts` installs the public catalog explicitly. The planner worker (`planner-worker-client.ts`,
  `planner-worker.ts`) receives the profile with its first message and installs it before planning.

**Acceptance criteria.**
- [ ] Golden, baseline, buildability, assembly-plan and engine tests pass **without re-recording**.
- [ ] With `minimal` installed in a fresh process, a platform material still resolves (known) while offered lists are
      narrowed.
- [ ] A second, different install throws; the same one twice is a no-op.
- [ ] Auto design in the worker uses the installed catalog (test with a fake worker scope).

**Verify.** `npm run check`; `scripts/check-add-item-flow.cjs`.

### B04 Guard against business-specific code

**Size** S · **Depends on** B03

**Do.** Extend `scripts/check-architecture.mjs` to fail on: comparisons with a business id or slug anywhere in
`src/`; `b:<business>:` ids outside `src/domain/catalog/`; `installCatalog` outside `src/app/` and the planner
worker; `activeCatalog()` in `src/infrastructure/` and in Worker code (`src/app/worker.ts`, `api-router.ts`), which
serve many businesses at once and must receive the catalog as a parameter.

**Acceptance criteria.**
- [ ] Each rule has a failing sample in a test; the current tree passes.

**Verify.** `npm run check:architecture` and its test.

---

## Part 2: Materials library

### B05 Materials offered and default materials

**Size** M · **Depends on** B04

**Do.** Every place that lists materials reads the catalog's **offered** materials per zone: the Finish panel and decor
browser (`material-panel.ts`, `decor-browser.ts`, `domain/materials/material-browser.ts`), designer palettes
(`designer-palettes.ts`: a palette whose materials are not all offered is hidden). New pieces use the profile's
defaults (`defaultMaterials` in `configured-materials.ts`, `default-design.ts`, `kitchen-design.ts`). Rendering,
drawings, Make and loading keep resolving **known** materials.

**Acceptance criteria.**
- [ ] Under `kitchen-studio`, the Finish panel shows only its materials, in every zone, and a new cabinet uses its
      defaults.
- [ ] A design using a material the business does not offer still opens, renders and draws.
- [ ] Public app lists unchanged (a test compares them).

**Verify.** `decor-catalog.test.ts`, `decor-collection.test.ts`, new `business-materials.test.ts`.

### B06 Saved designs that know their catalog

**Size** M · **Depends on** B05 · **Run** `npm run check`

**Do.**
- The project codec (`project-codec.ts`, `materials-schema.ts`, `fronts-schema.ts`, `design-spec-codec.ts`)
  validates material, handle, accessory and preset ids against the **known** items of the catalog it is given, not
  the compiled lists. Kinds (`FITTING_KINDS`, `unit`, `product`) stay compiled.
- Designs record `catalog: { business, version }` (optional; absent means `furnidraw`), round-tripped by
  `editor-mapper.ts`.
- **Retired** materials and accessories stay known and load, render and draw, but are not offered. A profile cannot
  drop an item that an earlier published version offered unless it retires it (a pure check here; the database
  history arrives in B20).
- A design from another business's catalog opens read-only with "Made with another studio", with *Make an editable
  copy* that replaces unknown items with this business's defaults and lists each replacement.

**Acceptance criteria.**
- [ ] Every existing fixture and golden loads unchanged.
- [ ] A design with a `b:joinery:` material saves and loads under `joinery`; under the public app it opens read-only and
      the copy replaces the material and says so.
- [ ] A retired material loads, renders and draws but is not offered.

**Verify.** `npm run check`; `editor-migration.test.ts`, `fronts-saving.test.ts`, new `catalog-codec.test.ts`.

### B07 A business's own materials

**Size** M · **Depends on** B06

**Do.**
- Own materials from the profile become materials like the platform's (`BoardDecorSKU`): name, the business's code,
  supplier as free text (the platform's manufacturer union stays for platform data), construction (melamine,
  lacquered MDF, veneer...), thickness, zones, grain direction, appearance values, texture and swatch as `asset:`
  references.
- `asset:` references resolve against the business's asset location (a catalog field set at startup; tests use a local
  fixture folder). No other host is accepted.
- The derived stock the platform makes for its own materials (worktop, backing, backsplash) is made the same way for
  own materials (`decor-catalog.ts`).
- They work everywhere a platform material does: the Finish panel, 3D, Make, cutting list, cut layout (grain), the
  drawings' material schedule.

**Acceptance criteria.**
- [ ] `joinery`'s own oak and lacquer appear in the Finish panel, render with their textures, keep their grain in the
      cut layout, and are named with the business's codes in the cutting list and drawings.
- [ ] A texture outside the business's asset location is rejected.
- [ ] Public app unchanged.

**Verify.** `decor-textures.test.ts`, new `own-materials.test.ts`; a Playwright screenshot of the Finish panel under
`joinery`.

---

## Part 3: Accessories library

### B08 Accessories offered and default accessories

**Size** M · **Depends on** B06

**Do.**
- Per hardware type the business offers (hinges, drawer runners, lift fittings, pull-outs, rails, shelf supports,
  legs, sliding door gear), the catalog gives the **allowed and default variant** from the registry
  (`hardware-registry.ts` and its `variants`). Make, the hardware list and the drawings use the default where today
  they use the platform's (`wardrobe/hinges.ts`, `make/make-hardware.ts`, `wardrobe/drawer-runners.ts`,
  `wardrobe/drawer-mechanism.ts`).
- Handles: allowed kinds, sizes and finishes (`domain/wardrobe/handles.ts`); Doors & handles (`handles-panel.ts`) and
  the door style picker show only those; new pieces get the default handle.
- Fittings that need an accessory the business does not offer (a cargo pull-out without a pull-out mechanism, a lift-up
  door without a lift fitting) are not offered in Add item; the rule lives in `domain/furniture/`, by asking the
  fitting's hardware, never by listing kinds.

**Acceptance criteria.**
- [ ] Under `kitchen-studio`, Doors & handles shows only its handles and finishes; Make and the hardware list use its
      hinge and runner variants; a fitting needing an accessory it lacks is not in Add item.
- [ ] Public app unchanged.

**Verify.** `hardware.test.ts`, `handles.test.ts`, `hinges.test.ts`, `hinge-choice.test.ts`, new
`business-accessories.test.ts`.

### B09 A business's own accessory products

**Size** M · **Depends on** B08

**Do.**
- Own products from the profile: name, the business's code, supplier, picture, and the platform type and variant they
  are (for example the business's hinge as the platform's soft-close concealed hinge variant). Geometry, drilling and
  load ratings always come from the platform variant.
- Own handles: name, code, picture, finish, within a platform handle kind and its sizes.
- Products show by their own name, code and picture in Doors & handles, Make (hardware tab and steps), the hardware list
  and the drawings.

**Acceptance criteria.**
- [ ] `joinery`'s own hinge, runner and handle show by their names and codes in every place listed, and Make drills them
      as their platform variants.
- [ ] A product pointing at a type or variant that does not exist fails validation.
- [ ] Public app unchanged.

**Verify.** `hardware.test.ts`, new `own-accessories.test.ts`.

### B10 Turning a new accessory into a platform entry

**Size** S · **Depends on** B09

**Goal.** When a business's accessory has a geometry the platform does not have (another cup diameter, other runner
lengths, a new kind of pull-out), it is added once to the platform, for every business, quickly and safely.

**Do.** Write `docs/adding-an-accessory-for-a-business.md`: the datasheet fields to collect, how they map to a
registry entry or variant (`docs/adding-hardware.md`), and what `hardware.test.ts` and certification (B16) check.
Add a test helper that builds a variant from such a datasheet table and runs it through every consumer, and use it for
one example variant in the test only.

**Acceptance criteria.**
- [ ] The example variant passes every registry check; a variant missing a field fails with the step named.

**Verify.** `hardware.test.ts`.

---

## Part 4: Construction details

### B11 Construction choices and defaults

**Size** M · **Depends on** B06

**Do.**
- New pieces start with the business's construction: joint method, back fixing, panel and shelf thickness, saved on
  the design as today (`construction` in `make-construction.ts`), so Make, drawings, the cut layout and the 3D view
  follow it through the design.
- Stock sheet and saw kerf come from the catalog in `make-cut-layout.ts` and `stock-sheet.ts` (through their default
  parameters).
- Kitchen plinth height defaults from the profile (`plinthHeight`, `plinthOf` in `carcass.ts`).
- Make's joint and back choices (`make-commands.ts` and the Make panel) and the thickness options in Size offer only
  the business's allowed values.

**Acceptance criteria.**
- [ ] Under `joinery` (dowels, grooved back, 19 mm, its sheet and kerf), a new kitchen unit and a new wardrobe show that
      construction in Make, the cutting list, the cut layout and the drawings.
- [ ] Existing designs keep their saved construction.
- [ ] Public app unchanged.

**Verify.** `make.test.ts`, `make-construction.test.ts`, `buildability.test.ts`, new `business-construction.test.ts`.

### B12 Sizes a business makes

**Size** S · **Depends on** B11

**Do.** `catalog.sizes(module, design)` intersects a module's `sizes(design)` with the profile's ranges (keys such as
`wardrobe`, `kitchen.base`, `kitchen.upper`, `kitchen.tall`, `preset.<id>`). Every caller of
`furnitureModule(design).sizes` uses it: resize commands, size fields and sliders, the on-model pills, the agent API.

**Acceptance criteria.**
- [ ] Under `kitchen-studio`, base units stop at its widths when dragged, typed or built by the agent API, with today's
      messages.
- [ ] Public app limits unchanged.

**Verify.** `tests/resize-target.test.cjs`, `tests/size-slider-session.test.cjs`, new size test.

### B13 Joint methods as a registry: domain

**Size** L · **Depends on** B11 · **Run** `npm run check`

**Goal.** A business's joint method becomes either a choice among entries or one new platform entry, never a branch.
Today `'confirmat' | 'cam' | 'dowel'` is branched in about ten files.

**Do.**
- `src/domain/make/joint-systems.ts`: one entry per method with the hardware it uses, its hole pattern per joint,
  fixing and verify rules, bore spacing, its assembly steps and their wording keys, its 3D model key, and whether it
  needs drilling or grooving by machine.
- Move the per-method branches out of `make-joints.ts`, `make-fixing.ts`, `make-verify.ts`, `bore-clearance.ts`,
  `assembly-plan.ts` and `make-commands.ts` into the entries.
- Add the file to `REGISTRY_FILES` in `check-architecture.mjs` and forbid hand-written method lists elsewhere.
- `tests/architecture/joint-systems.test.ts` walks every entry through every consumer.

**Acceptance criteria.**
- [ ] No comparison with a joint method's name remains in `src/domain` or `src/application`.
- [ ] Buildability, assembly-plan, golden and Make tests pass without re-recording.

**Verify.** `npm run check`.

### B14 Joint methods as a registry: editor and 3D

**Size** M · **Depends on** B13

**Do.** Move the remaining branches in `viewport/hardware.ts`, `viewport/hardware-models.ts`,
`make/make-play-3d.ts` and `make/assembly-plan-text.ts` to the entries. Write `docs/adding-a-joint-method.md` and
add it to `CLAUDE.md`.

**Acceptance criteria.**
- [ ] No joint-method comparisons remain in `src/`.
- [ ] Make's 3D, steps and text are unchanged for all three methods.
- [ ] A fake fourth method in a test registry reaches every consumer.

**Verify.** `joint-systems.test.ts`, `assembly-studio.test.ts`, `scripts/check-assembly-studio.cjs`.

### B15 Construction registry kit for further details

**Size** M · **Depends on** B14

**Goal.** Businesses' construction details will go beyond joints (plinth or legs, how drawers are built, how the top
meets the sides, edge banding). Each such detail must become a registry the same way, when a business needs it.

**Do.**
- Extract from B13 a small kit: the shape of a construction registry entry, the consumer-walk test helper, and a
  certification hook that runs every combination a profile allows.
- Re-express the joint registry and `BACK_FIXINGS` with the kit, with unchanged output.
- Write `docs/adding-a-construction-detail.md`: how a business's detail is analysed, when it is a parameter, a choice
  among entries or a new entry, and which tests prove it.

**Acceptance criteria.**
- [ ] Joints and backs run on the kit with unchanged output.
- [ ] A sample new registry in a test (for example two base types) is walked and certified by the kit alone.

**Verify.** `joint-systems.test.ts`, `buildability.test.ts`.

### B16 Certification: everything offered can be built

**Size** M · **Depends on** B07, B09, B12, B15

**Do.**
- `src/domain/catalog/certify.ts`: `certifyCatalog(catalog)` takes every kitchen unit, preset and furniture kind the
  business offers, in every allowed joint method and back, at the ends of its size ranges, with its default materials
  and accessories, and runs `verifyPiece`, the assembly plan closures and `manufacturing-validation`. It returns the
  findings with the piece, method and size named. Move the helpers out of `buildability.test.ts` into library code;
  do not copy them.
- `scripts/business-profile.mjs`: `validate <file>`, `certify <file>`, `diff <a> <b>` (added, removed, retired,
  changed).
- `tests/architecture/business-certification.test.ts` certifies every fixture, and every profile in
  `tests/fixtures/businesses/published/` once B20 exports them, so a platform change that breaks a business fails CI.

**Acceptance criteria.**
- [ ] The three fixtures certify; a profile with a combination that cannot be built fails, naming the piece, method and
      size.
- [ ] One profile certifies in under 60 seconds locally.

**Verify.** The new test, `buildability.test.ts`.

---

## Part 5: Kitchens, laundry rooms and dressings

### B17 Furniture a business offers

**Size** S · **Depends on** B16

**Do.** The Add sheet (`furniture-catalog.ts`, tiles from `furniture-taxonomy.ts`), the kitchen Cabinets panel
(`kitchen-panel.ts`) and starter links offer only the kinds and presets in the business's `furniture` section.
Categories with nothing offered are hidden.

**Acceptance criteria.**
- [ ] `kitchen-studio` offers kitchens only; `minimal` offers dressings only; `joinery` offers kitchens, laundry
      (after B18) and dressings.
- [ ] Public app unchanged.

**Verify.** `furniture-taxonomy.test.ts`, `kitchen.test.ts`, `kitchen-registries.test.ts`,
`scripts/check-add-item-flow.cjs`.

### B18 Laundry rooms

**Size** L · **Depends on** B17

**Goal.** Clients can design a laundry room. Today the platform has a pull-out laundry basket but no washing machine or
dryer.

**Do.**
- Appliances: a washing machine and a tumble dryer, as kitchen appliance fittings in the fittings registry with their
  set widths, heights and depth needs, the `appliance` trait, and the housings they go in: under the worktop in a base
  unit, and a stacked tower in a tall unit (dryer on the washer, with a shelf or pull-out between). Follow how the
  dishwasher and the fridge housing are built (`kitchen-design.ts`, `kitchen-fit.ts`, `docs/furniture.md`).
- Their 3D models (`kitchen-fitting-renderer.ts`), drawing symbols (`plan-symbols.ts`, `appliance-details.ts`),
  Make (no boards for the appliance, the housing around it), and the cards in the Cabinets panel.
- Laundry presets: a washer under the worktop, a washer and dryer side by side, a stacked tower, a tall cupboard for
  cleaning things, a sink unit, wall cupboards; with a pull-out laundry basket where it fits.
- A "Laundry" category in `FURNITURE_CATEGORIES` holding these presets, so the Add sheet shows laundry rooms in their
  own words.

**Acceptance criteria.**
- [ ] A laundry room with a stacked tower and a washer under a worktop can be designed from the Add sheet.
- [ ] It draws with appliance symbols, Make sets out the housings, and every laundry preset certifies in all three
      joint methods (`buildability.test.ts` includes them).
- [ ] Kitchens and the public app's existing presets are unchanged (new presets only add).

**Verify.** `buildability.test.ts`, `fittings.test.ts`, `appliance-drawings.test.ts`, `kitchen-fit.test.ts`,
`furniture-taxonomy.test.ts`, new `laundry.test.ts`.

### B19 Dressings

**Size** S · **Depends on** B17

**Do.** Dressings are today's wardrobes and the walk-in room template (`domain/studio/studio-templates.ts`). Offer them
under a "Dressing" category name in the Add sheet where the business offers dressings, with the walk-in template as a
starting room, and apply the business's construction, materials, accessories and sizes (B05–B12) to them.

**Acceptance criteria.**
- [ ] Under `minimal`, a client starts a walk-in dressing room, adds wardrobes, and sees only the business's materials,
      handles and sizes.
- [ ] Public app unchanged.

**Verify.** `furniture-taxonomy.test.ts`, a Playwright run of the walk-in start.

---

## Part 6: Many businesses, one app

### B20 Database: businesses, addresses, members, profiles

**Size** M · **Depends on** B16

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
profiles into `tests/fixtures/businesses/published/` for B16.

`supabase/tests/business_isolation.sql`: a member of one business cannot read or change another's profiles, members,
addresses or audit; a non-member reads nothing.

**Acceptance criteria.**
- [ ] The migration applies on a fresh database and on a copy of development; existing designs get `furnidraw`.
- [ ] `business_isolation.sql`, `session_access.sql` and `account_merge.sql` pass on development; `account_merge`
      keeps each design's business.

**Human steps.** Apply to development, run the SQL tests there, then apply to production.

### B21 The business from the address

**Size** M · **Depends on** B20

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

### B22 Studio opens as the business

**Size** M · **Depends on** B21

**Do.**
- The Worker writes the business's published profile into the editor page (`HTMLRewriter`, a JSON script element);
  the development server does the same. `run_worker_first` covers the editor page.
- `src/app/editor.ts` validates it, resolves and installs the catalog, then mounts the editor. A missing or invalid
  profile on a business's host shows the startup error, never the public app.
- The studio shows the business's name and logo where it shows FurniDraw's, and its accent colour through the existing
  tokens (`--acc` in `editor.css`); the page title, favicon and `manifest.json` name follow. FurniDraw's marketing
  pages are served only on FurniDraw's own hosts; a business's `/` opens its studio.

**Acceptance criteria.**
- [ ] `joinery.localhost:5173/editor/` opens with its name, logo and colour, its construction, materials, accessories and
      furniture, with no flash of FurniDraw.
- [ ] `localhost:5173/editor/` is the public app, unchanged.
- [ ] New `scripts/check-businesses.cjs` (Playwright) opens each fixture business and checks the above.

**Verify.** The new script, `scripts/check-editor-entry.mjs`, `npm run check:seo`.

### B23 Clients' designs belong to their business

**Size** M · **Depends on** B22

**Do.**
- Saving writes `business_id` from the installed catalog (`infrastructure/supabase/project-repository.ts`); a trigger
  refuses unknown or suspended businesses.
- The design library on a business's host lists only that business's designs; browser drafts are kept per business
  (`infrastructure/persistence/browser-drafts.ts`).
- Shared links: a design shared on one business's host opens on that host only; elsewhere it says it belongs to another
  studio. Replace the open read in `session_read` with a function `open_shared_session(id, business)`.

**Acceptance criteria.**
- [ ] SQL tests: a shared design of one business is not returned for another; a design cannot move between businesses.
- [ ] Sharing on the public app works as before.

**Verify.** `supabase/tests/session_access.sql` (extended), `automatic-session.test.ts`, `design-link.test.ts`,
`scripts/check-design-workspace.cjs`.

---

## Part 7: Businesses manage it themselves

### B24 Operator: create and manage businesses

**Size** M · **Depends on** B23

**Do.** An operator page (`admin.html`, a Vite entry, on FurniDraw's own host, for operators only): create a business
(id, name, address), invite its first owner by email, suspend and resume it, see its profile versions and
certification. Every action goes through checked database functions and the audit.

**Acceptance criteria.**
- [ ] An operator creates `acme`, and `acme.<BUSINESS_BASE_DOMAIN>` opens a studio named Acme with platform defaults
      within a minute, with no deploy.
- [ ] A non-operator is refused by every function (SQL test).

### B25 Business admin: sign-in and members

**Size** M · **Depends on** B24

**Do.** `admin.html` on a business's host: sign in, then a shell with Construction, Materials, Accessories and Studio
pages (filled by B27–B30). Owners invite and remove admins; the last owner cannot be removed. Reuse the editor's
components and tokens so the admin carries the business's look.

**Acceptance criteria.**
- [ ] An owner invites an admin who then signs in and sees the shell.
- [ ] Members of one business cannot see or change another (SQL and function tests).

### B26 Profile drafts: preview, certify, publish, roll back

**Size** M · **Depends on** B25

**Do.** The mechanics every admin page uses: a change saves a **draft** version, validated with the codec, errors shown
next to their fields; **Preview** opens the studio with the draft for members only (checked by the Worker);
**Certify** runs `certifyCatalog` on the server and stores the findings; **Publish** needs a passing certification and
shows the difference from the published version (the `diff` from B16); **Roll back** republishes an earlier certified
version. Retirement rules from B06 apply on publish.

**Acceptance criteria.**
- [ ] A draft is invisible to clients until published; preview shows it to members only.
- [ ] A draft that cannot be built cannot be published, and the findings say why.
- [ ] Removing a published material or accessory forces it to *retired*.

### B27 Admin: construction details

**Size** M · **Depends on** B26

**Do.** A Construction page: joint method and back (allowed and default), panel and shelf thickness, stock sheet and
saw kerf, plinth height, and size ranges per kind, with the platform's limits shown and enforced. A short explanation
per choice, with a picture where Make has one.

**Acceptance criteria.**
- [ ] An admin switches from cam to dowels and to 19 mm boards, previews a kitchen unit in Make with dowels, certifies
      and publishes; clients' new pieces use it.
- [ ] A value outside the platform's limits cannot be saved.

### B28 Admin: materials library

**Size** L · **Depends on** B26

**Do.**
- A Materials page: choose which platform materials are offered per zone (search and filter by maker and type), add
  own materials (name, code, supplier, type, thickness, zones, grain, colour), upload their texture and swatch, set
  defaults per zone, retire materials.
- Storage `business-assets/<business>/`, public to read, written only by the business's admins; images only (PNG,
  JPEG, WebP; no SVG), size and dimension limits, the type checked from the file's bytes; textures resized to the sizes
  the 3D view uses.

**Acceptance criteria.**
- [ ] An admin adds an own oak with its texture, makes it the default for fronts, previews it in 3D and on the drawings,
      and publishes it.
- [ ] An SVG, an oversized file or a file in another business's folder is refused.

### B29 Admin: accessories library

**Size** M · **Depends on** B26

**Do.** An Accessories page: per hardware type choose the offered and default variant; choose handle kinds, sizes and
finishes; add own products (name, code, supplier, picture) pointing at a platform type and variant, and own handles;
retire products. Links to B10's guide when a product has no matching platform variant ("ask us to add it").

**Acceptance criteria.**
- [ ] An admin adds an own hinge and handle with pictures, makes them the defaults, previews them in Doors & handles and
      Make, and publishes.
- [ ] A product cannot be saved without a platform type and variant.

### B30 Admin: furniture offered, name and logo

**Size** S · **Depends on** B26

**Do.** A Studio page: the studio's name, logo (upload as in B28) and accent colour (checked for readable contrast);
which of kitchens, laundry rooms and dressings are offered, and which presets.

**Acceptance criteria.**
- [ ] An admin turns off laundry rooms and changes the logo; after publishing, clients see neither laundry nor the old
      logo.

---

## Part 8: Acceptance

### B31 Acceptance: two businesses side by side

**Size** M · **Depends on** all

**Do.** `scripts/check-business-onboarding.cjs` (Playwright, against development) runs the scenario below. Update
`CLAUDE.md` and `docs/business-studios.md` into a guide for onboarding a business, and for what to do when a request
needs a new platform entry (B10, B15).

**Scenario: all must pass, with no commit and no deploy between steps 1 and 6.**
1. An operator creates two businesses, `alpha` and `beta`, and invites their owners.
2. `alpha`'s owner sets: dowel joints, grooved backs, 19 mm boards, its stock sheet; two own materials with textures
   as front and carcass defaults; an own hinge, runner and handle as defaults; kitchens, laundry rooms and dressings
   offered; its name and logo. It previews, certifies and publishes.
3. `beta`'s owner sets: cam joints, 18 mm boards; a few platform materials; platform accessories; kitchens only, with
   narrower base unit widths; its name and logo. It publishes.
4. A client on `alpha`'s address designs a kitchen, a laundry room with a stacked tower, and a walk-in dressing. They see
   only `alpha`'s materials and accessories, and Make and the drawings show dowels, 19 mm boards and `alpha`'s codes.
5. A client on `beta`'s address sees only kitchens, only `beta`'s choices and widths, and cam joints in Make.
6. `alpha`'s client's shared design does not open on `beta`'s address or on furnidraw.com, and each business's members
   see only their own business in the admin.
7. furnidraw.com is unchanged: goldens, baseline hashes, buildability and the existing Playwright checks pass.

**Acceptance criteria.**
- [ ] The scenario passes end to end on development, recorded with screenshots in the pull request.
- [ ] `npm run check` passes; every published profile certifies in CI; the architecture check finds no
      business-specific code.
