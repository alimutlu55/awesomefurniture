# Multi-tenant FurniDraw: task list

The design behind these tasks is [multi-tenant-investigation.md](multi-tenant-investigation.md). Read it before the
first task. Section numbers below (§4.2, §5.3, ...) refer to it.

**Order of work:** follow the master order in [platform-foundations.md](platform-foundations.md) §5, which interleaves
these tasks with the platform frameworks (F2–F16). T07 depends on F2.1, T32 is built on F12, and T29 is replaced by F11.3.

An agent takes **one task at a time, in order**. A task may start only when every task in its *Depends on* line is
done and merged. Each task is about one pull request. Sizes: **S** up to 2 days, **M** up to a week, **L** more than a
week (split it into commits that each keep the build green).

When the last task is done, FurniDraw is one deployment that serves any number of furniture businesses. Each business
has its own domain, brand, catalogue, construction, prices, journeys and administrators. A new business is onboarded
through the admin screens, with no code change and no deploy. The final scenario that proves it is
[T40](#t40-onboarding-acceptance-and-programme-sign-off).

---

## Rules for every task

1. **Branch per task**, named `claude/mt-<task id>-<short-name>`. Never push to `develop` or `main` (see `CLAUDE.md`).
2. **Tenant zero must not change.** The public app is the tenant `furnidraw`, whose profile is generated from today's
   registries. Unless a task says *behaviour change*, these must stay green with **no re-recording**:
   `tests/architecture/golden.test.ts`, `tests/fixtures/editor-baseline.json` hashes,
   `tests/architecture/buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`, `credits.test.ts`.
3. **No tenant conditionals.** Code never compares a tenant id or slug (`tenant === 'acme'`). Differences between
   tenants come only from the catalog. T04 adds the check that enforces this.
4. **Moves are separate from behaviour.** A move or rename is its own commit (`CLAUDE.md`, "How we work").
5. **Registries stay the source.** Never copy registry contents into profiles, fixtures or code. Generate them.
6. **Narrowing only.** A tenant can select, narrow, set parameters within certified ranges, relabel and price. It can
   never widen platform limits or add kinds (§4.3).
7. **Test in proportion.** Run the tests named in the task's *Verify* list. Run `npm run check` where the task says
   so. In cloud sessions, run Playwright scripts with `/opt/node-tools/node_modules/playwright`.
8. **Docs.** Every task updates `docs/tenancy.md` (created in T01) with what it added, and adds a row to `CLAUDE.md`
   "Where a change goes" when it creates a new place for changes.
9. **Human steps** (dashboard settings, secrets, DNS, applying migrations to development and production) are listed
   in the task. The agent prepares everything, writes the exact steps into the pull request, and does not mark the
   task done until the human confirms.
10. **Report honestly.** The pull request says what was verified, what was not, and why.

## Defaults until the business decides (investigation §14)

These defaults let the work start. Change them here before the task that depends on them begins.

| Question | Default used by the tasks |
|---|---|
| Who uses a tenant's site | Both: tenant staff (admin) and the tenant's customers (public configurator, guests by default) |
| Billing of tenants | Out of scope. Plans exist only as feature caps (T35). |
| Credits and AI images on tenant hosts | Credits off. AI images on, charged to a monthly tenant quota. |
| Identity | One identity pool across tenants. Tenant staff are members. Customers are rows with a `tenant_id`. |
| Domains | Subdomains `<tenant>.<TENANT_BASE_DOMAIN>` first (a Worker variable). Custom domains in T33. |
| Email delivery | Behind a `Notifier` port. The provider and its key are a human step (T27). |
| Fixture tenants | `minimal` (almost everything off), `workshop` (Polish, mm, PLN, dowels only, own decors, quote requests), `retailer` (list prices, embed), all in `tests/fixtures/tenants/` |

---

## Overview

| ID | Task | Phase | Depends on | Size |
|---|---|---|---|---|
| T01 | Tenant profile schema and fixtures | 0 Foundation | — | M |
| T02 | Platform defaults and `resolveCatalog` | 0 | T01 | M |
| T03 | Install the catalog behind existing lookups | 0 | T02 | L |
| T04 | Architecture guards for tenancy | 0 | T03 | S |
| T05 | Pickers and Add read what the catalog offers | 1 Configurable editor | T04 | M |
| T06 | Size limits narrowed by the catalog | 1 | T05 | S |
| T07 | Feature flags | 1 | T04 | M |
| T08 | Catalog-aware project codec, catalog pin and retirement | 1 | T05 | M |
| T09 | Tenant decors and textures | 1 | T08 | M |
| T10 | Price list as data; quote currency, VAT, rounding, price display | 1 | T04 | M |
| T11 | Builder profiles from the catalog | 1 | T10 | S |
| T12 | Construction parameters: stock sheet, panel thickness, defaults | 1 | T11 | M |
| T13 | Joint-system registry, domain | 2 Construction | T12 | L |
| T14 | Joint-system registry, presentation and tenant selection | 2 | T13 | M |
| T15 | Rule packs from the catalog; workshop-limits pack | 2 | T04 | M |
| T16 | Hardware variants and supplier SKUs per tenant | 2 | T10 | M |
| T17 | Profile certification and the profile tool | 2 | T14, T15, T16 | M |
| T18 | Brand tokens instead of hard-coded colours | 3 Brand | T04 | M |
| T19 | Brand name, logo, copy overlay, languages, units | 3 | T18 | M |
| T20 | Branded drawings, PDFs and exports | 3 | T19 | S |
| T21 | Database: tenants, domains, members, profiles, audit | 4 Edge and data | T17 | M |
| T22 | Tenant directory and host resolution in the Worker | 4 | T21 | M |
| T23 | Serve the catalog to the browser and boot from it | 4 | T22 | M |
| T24 | Per-tenant headers, manifest, robots, llms; marketing on tenant zero only | 4 | T23 | S |
| T25 | Designs and shared links per tenant | 4 | T23 | M |
| T26 | Analytics per tenant | 4 | T23 | S |
| T27 | Quote request journey | 5 Journeys | T25 | L |
| T28 | Credits off, AI images on a tenant quota | 5 | T23 | M |
| T29 | Outbound webhooks | 5 | T27 | M |
| T30 | Platform operator console | 6 Administration | T21, T17 | M |
| T31 | Tenant admin shell, members and roles | 6 | T30 | M |
| T32 | Profile editor: draft, preview, certify, publish | 6 | T31 | L |
| T33 | Assets: logos and textures | 6 | T31 | M |
| T34 | Quote inbox and tenant analytics | 6 | T31, T27, T26 | M |
| T35 | Plans, entitlements and per-tenant limits | 6 | T30 | S |
| T36 | Custom domains | 7 Reach | T31 | M |
| T37 | Embedding on a tenant's website | 7 | T24 | M |
| T38 | Branded sign-in emails and auth hosts | 7 | T31 | M |
| T39 | List-price pricing mode and export targets | 7 | T17 | L |
| T40 | Onboarding acceptance and programme sign-off | 8 | all | M |

---

## Phase 0: Foundation (no visible change)

### T01 Tenant profile schema and fixtures

**Size** M · **Depends on** —

**Goal.** One validated document type, the *tenant profile*, that later tasks read.

**Do.**
- Create `src/domain/catalog/tenant-profile.ts` with the TypeScript types for every section in §5.1: `brand`,
  `locale`, `features`, `furniture`, `materials`, `hardware`, `construction`, `manufacturing`, `builderProfiles`,
  `pricing`, `journeys`, `embed`, plus `schemaVersion: 1` and optional `extends`. Every list uses the
  `allow` / `add` / `default` form. Every range is `[min, max]`.
- Create `src/infrastructure/serialization/tenant-profile-codec.ts` (zod, `z.strictObject`, the same style as
  `project-codec.ts`). Plain text only in copy fields. Colours are `#rrggbb`. URLs are `asset:<name>` references,
  never raw URLs.
- Add `tests/fixtures/tenants/minimal.json`, `workshop.json` and `retailer.json` (see Defaults).
- Start `docs/tenancy.md`: what a profile is, its sections, and the rules in §4.3.

**Acceptance criteria.**
- [ ] The three fixtures parse.
- [ ] Unknown keys, HTML in copy, raw URLs, bad colours and a wrong `schemaVersion` are rejected, each with a path to
      the offending field.
- [ ] No registry content is copied into the types (ids are `string`, kinds reuse existing exported types).
- [ ] Files are under 400 lines; `npm run check:architecture` and `npm run check:boundaries` pass.

**Verify.** `node --import tsx --test tests/architecture/tenant-profile.test.ts` (new), `npm run typecheck:editor`,
`npm run check:architecture`, `npm run check:boundaries`.

**Not in this task.** Merging, resolving, using the profile anywhere.

### T02 Platform defaults and `resolveCatalog`

**Size** M · **Depends on** T01

**Goal.** Turn platform registries plus a profile into one frozen `Catalog` object.

**Do.**
- `src/domain/catalog/platform-defaults.ts`: build `PLATFORM_DEFAULTS` **from the registries** (`FITTINGS`,
  `HARDWARE`, `decorCatalog`, `FURNITURE`, `PIECE_PRESETS`, `FURNITURE_CATEGORIES`, `HANDLES`, `BUILDER_PROFILES`,
  `RULE_PACKS`, the `price-list.ts` constants, `STOCK`, module `sizes`).
- `src/domain/catalog/resolve-catalog.ts`: `resolveCatalog(profile, parent = PLATFORM_DEFAULTS)` with the merge rules
  in §5.2. Objects deep-merge. `allow` is a glob over the parent's ids, intersected with it. `add` appends tenant data
  with ids namespaced `t:<tenant>:<id>`. `default` must be offered. Ranges intersect, and a range outside the parent's
  is an error, never clamped.
- The `Catalog` separates **known** items (everything that can be resolved, so older designs still load: platform,
  tenant additions, retired) from **offered** items (shown in pickers). Suggested API: `catalog.decor(id)`,
  `catalog.offered.decors(zone)`, `catalog.fittingKinds(module, design)`, `catalog.presets()`,
  `catalog.builderProfiles()`, `catalog.priceList()`, `catalog.stock()`, `catalog.features`.
- Templates: support `extends: "template:<name>"` with templates in `src/domain/catalog/templates/`. Ship none yet
  beyond an empty example.

**Acceptance criteria.**
- [ ] `resolveCatalog({ schemaVersion: 1 })` equals the registries, item for item. A test compares every list.
- [ ] Each fixture resolves. The `minimal` fixture offers only what it allows.
- [ ] Widening (a wardrobe width beyond 600, an unknown id in `allow`, a `default` not offered) fails with a path.
- [ ] The result is deeply frozen. Lookups by id are map-based.

**Verify.** `node --import tsx --test tests/architecture/resolve-catalog.test.ts` (new), typecheck, architecture,
boundaries.

### T03 Install the catalog behind existing lookups

**Size** L · **Depends on** T02 · **Run** `npm run check`

**Goal.** Every registry read in the browser goes through the installed catalog, with no behaviour change (§4.2,
option A).

**Do.**
- `src/domain/catalog/active-catalog.ts`: `installCatalog(catalog)` and `activeCatalog()`. If nothing is installed,
  it lazily installs tenant zero, so tests and the agent API keep working. Installing a second catalog for a
  different tenant in the same realm throws.
- Route the lookup functions through it: `getDecor` and the `decorCatalog` readers, `hardware` / `requireHardware` /
  `hardwareByCategory`, `fitting`, `piecePreset`, `furnitureModule` / `FURNITURE`, the taxonomy, handles, builder
  profiles, `STOCK`. Exported constant arrays become getters or functions where a tenant can affect them. Keep their
  names, or add a function beside them and migrate callers in a separate move commit.
- Make the import-time derivations that a tenant can affect lazy: `contextual-actions.js` (toolbar),
  `PIECE_PRESET_IDS` users, `HANDLE_KINDS` users. **Do not** make `carcass.ts` `DOOR`, `RAIL_DROP`,
  `INNER_FRONT_REVEAL` or `PANEL` tenant-dependent (§8.4).
- `src/app/editor.ts` installs tenant zero explicitly. `planner-worker-client.ts` passes the catalog's profile with
  the first message, and `planner-worker.ts` installs it before planning.

**Acceptance criteria.**
- [ ] Golden, baseline-hash, buildability, assembly-plan, engine and credits tests pass **without re-recording**.
- [ ] A test installs the `minimal` fixture in a fresh realm (child process or worker) and `getDecor` of a platform
      decor still resolves (known), while the offered lists are narrowed.
- [ ] Installing a different tenant twice throws; installing the same one twice is a no-op.
- [ ] The planner worker plans with the installed catalog (a test with a fake worker scope).

**Verify.** `npm run check`. The Playwright script `scripts/check-add-item-flow.cjs` (port 4173).

### T04 Architecture guards for tenancy

**Size** S · **Depends on** T03

**Do.** Extend `scripts/check-architecture.mjs`:
- fail on comparisons with tenant ids or slugs anywhere in `src/` (`/tenant(Id)?\s*[!=]==/`,
  `/['"]t:[a-z]/` outside `src/domain/catalog/`), with a fix message pointing at `docs/tenancy.md`;
- fail when `installCatalog` is called outside `src/app/` and `planner-worker.ts`;
- fail when `activeCatalog()` is used in `src/infrastructure/` or Worker code (`src/app/worker.ts`,
  `src/app/api-router.ts`), which serve many tenants at once and must take the catalog as a parameter.

**Acceptance criteria.**
- [ ] Each rule has a failing fixture in a test, and the current tree passes.
- [ ] `docs/tenancy.md` explains the three rules.

**Verify.** `npm run check:architecture`, its test.

---

## Phase 1: A configurable editor (still one host)

### T05 Pickers and Add read what the catalog offers

**Size** M · **Depends on** T04

**Do.** Make every place that *lists choices* read the catalog's offered lists:
- the Add furniture sheet (`furniture-catalog.ts`, kinds and presets, the category tiles from
  `furniture-taxonomy.ts`), and the kitchen Cabinets panel (`kitchen-panel.ts`);
- Add item and Replace (wrap the module's `fittingKinds` / `allows` with the catalog's fitting allow-list, in
  `domain/furniture/`, not in presentation);
- the Finish panel and decor browser (`material-panel.ts`, `decor-browser.ts`, `material-browser.ts`), handles
  (`handles-panel.ts`), door styles and front profiles where they are lists;
- defaults for new pieces (`configured-materials.ts` `defaultMaterials`, new designs in `default-design.ts` and
  `kitchen-design.ts`) from `materials.defaults`.

Rendering, drawings, Make and loading keep resolving **known** items, so a design using a no-longer-offered decor
still renders.

**Acceptance criteria.**
- [ ] With `minimal` installed, the Add sheet shows only its allowed kinds and presets, categories without items are
      hidden, Add item offers only allowed fittings, and pickers show only allowed decors and handles.
- [ ] With `workshop` installed, a new piece uses its default decors.
- [ ] A design containing a non-offered decor still opens, renders and draws.
- [ ] Tenant zero: every list is unchanged (test compares lists).

**Verify.** `furniture-taxonomy.test.ts`, `fittings.test.ts`, `decor-catalog.test.ts`, a new
`catalog-offers.test.ts`; `scripts/check-add-item-flow.cjs`.

### T06 Size limits narrowed by the catalog

**Size** S · **Depends on** T05

**Do.** `catalog.sizes(module, design)` intersects the module's `sizes(design)` with `furniture.sizes` from the
profile (keys like `wardrobe`, `kitchen.base`, `preset.sideboard`). Every caller of `furnitureModule(design).sizes`
uses it: resize commands, size fields and sliders, on-model pills, the agent API and design-spec checks.

**Acceptance criteria.**
- [ ] With a profile narrowing wardrobes to 120–360 cm, resize, typing and the agent API all stop at those limits
      with the existing messages.
- [ ] Tenant zero limits are unchanged.

**Verify.** `tests/resize-target.test.cjs`, `tests/size-slider-session.test.cjs`, `design-spec.test.ts`, the new size test.

### T07 Feature flags

**Size** M · **Depends on** T04

**Do.** `catalog.features` (from `features` in the profile) decides what the editor offers. Each flag has one owner:

| Flag | Effect when off | Where |
|---|---|---|
| `autoDesign` | No Auto design tool or Interior entry | `contextual-actions.js` (toolbar becomes a function of module and features) |
| `sketch` | No Sketch tool, no Draw your own | toolbar, Add sheet |
| `studio` | No room editing (walls, openings, fixtures, furnishings) | Studio entry points |
| `make` | `off`, `assembly-only` or `full` | toolbar, Make tabs |
| `drawings` | No Drawings tool or export | toolbar, menu |
| `designCheck` | No Design check menu | menu |
| `aiImages` | No AI image action | AI entry points |
| `credits` | No wallet, no paid gates | `mountEditor` `credits` |
| `accounts` | No sign-in in the menu | `mountEditor` `account` |
| `share` | No Share design | `mountEditor` `shareLink` |
| `agentApi` | `window.furnidraw` and WebMCP not registered | `src/app/editor.ts`, `agent-api.ts` |
| `kitchen`, `pieces` | Kinds not offered (already T05) | — |

A furniture module's own capability (for example `autoDesign: false` for kitchens) still wins. The effective value
is `module && feature`.

**Acceptance criteria.**
- [ ] Each flag has a test that it removes its entry points and that the command guard refuses the action if called
      directly (no hidden route left).
- [ ] With `minimal`, the toolbar for a wardrobe shows only Add, Size, Fronts and More.
- [ ] Tenant zero toolbars and menus are unchanged.

**Verify.** `tests/contextual-actions.test.cjs`, `scripts/check-contextual-toolbar.cjs`, `agent-api.test.ts`, new `feature-flags.test.ts`.

### T08 Catalog-aware project codec, catalog pin and retirement

**Size** M · **Depends on** T05 · **Run** `npm run check`

**Do.**
- `project-codec.ts`, `materials-schema.ts`, `design-spec-codec.ts`: validate decor, preset, handle and hardware ids
  against the **known** items of the catalog passed in, not the compiled lists. Kinds (`FITTING_KINDS`, `unit`,
  `product`) stay compiled enums.
- Add an optional `catalog: { tenant, version }` to the project document (codec, `editor-mapper.ts` round trip).
  Absent means `furnidraw`. Write it on save.
- Retirement: a profile can list `retired` ids. They stay known and are not offered. Validation refuses a profile that
  removes an id still known in an earlier published version unless it is retired (the check is a pure function here;
  the database history arrives in T21).
- Opening a design whose `catalog.tenant` differs from the installed tenant: open read-only with a notice "Made with
  another catalogue", and offer *Make an editable copy*, which maps unknown ids to the installed catalog's defaults
  and lists every replacement.

**Acceptance criteria.**
- [ ] Every existing project fixture and golden loads unchanged.
- [ ] A design with a `t:workshop:` decor saves and loads under `workshop`. Under tenant zero it opens read-only, and
      the copy replaces the decor with the default and says so.
- [ ] A retired decor still loads, renders and quotes, but is not offered.

**Verify.** `npm run check`; `editor-migration.test.ts`, `design-spec.test.ts`, new `catalog-codec.test.ts`.

### T09 Tenant decors and textures

**Size** M · **Depends on** T08

**Do.**
- Profile `materials.decors.add` entries become `BoardDecorSKU`s: id `t:<tenant>:<code>`, `manufacturer` as free
  text (widen the type to `string` for tenant entries; keep the platform union for platform data), construction class,
  zones, thickness, grain, PBR values, and `asset:` references for texture and swatch.
- Resolve `asset:` references to the tenant asset base URL (a catalog field filled at boot; until T33, tests use a
  local fixture folder). Only that host is accepted.
- Derived stock (worktop, backing, backsplash variants) applies to tenant decors as `decor-catalog.ts` does for
  platform ones.
- The decor renderer, swatches, AI image prompt inputs and drawings material schedule all work with tenant decors.

**Acceptance criteria.**
- [ ] The `workshop` fixture's decors appear in the Finish panel, render with their texture, appear in the material
      schedule and cutting list, and price by their construction class.
- [ ] A texture URL outside the tenant asset base is rejected by validation.
- [ ] Platform decors and tenant zero are unchanged.

**Verify.** `decor-catalog.test.ts`, `decor-textures.test.ts`, new `tenant-decors.test.ts`; a screenshot check with
the workshop fixture (any Playwright script that opens the Finish panel).

### T10 Price list as data; quote currency, VAT, rounding, price display

**Size** M · **Depends on** T04

**Do.**
- `price-list.ts`: a `PriceList` type and `PLATFORM_PRICE_LIST` holding today's constants. `quote(model, profile,
  currency, priceList)` and `inspect(..., { priceList })` take it. The browser passes `catalog.priceList()`.
- Add optional per-decor prices (`decorEurM2[decorId]`) and per-hardware-key prices that win over the class price and
  `costEur`.
- Quote currency is the profile's `pricing.currency` with dated rates as data. Stop importing `CreditCurrency` into
  the engine. Add `vat`, `round` and `showPrices: 'exact' | 'range' | 'hidden'`.
- The Design check panel (`presentation/insight`) and `piece-quotes.ts` follow `showPrices`. `hidden` shows no money
  anywhere in the editor or agent API.
- In docs and UI, call the planner and `costing.js` figure "relative cost", never a price (§8.5).

**Acceptance criteria.**
- [ ] Tenant zero quotes are identical to before (`engine.test.ts` unchanged).
- [ ] `workshop` quotes in PLN with 23% VAT, rounded to 10, using its own board and labour prices; a per-decor
      override changes only that decor's lines.
- [ ] `showPrices: hidden` removes every amount from the panel, menus and `inspect()` output.

**Verify.** `engine.test.ts`, `engine-service.test.ts`, new `tenant-pricing.test.ts`; `scripts/check-insight.cjs`.

### T11 Builder profiles from the catalog

**Size** S · **Depends on** T10

**Do.** `engine-service.ts`, `piece-quotes.ts` and `inspect.ts` read `catalog.builderProfiles()`. A profile can
allow a subset of the platform's three and add its own. Validation checks each added profile's `construction` is
allowed by the catalog's construction section.

**Acceptance criteria.**
- [ ] `workshop` shows only its own "Made and fitted by …" profile; `minimal` shows "Build it yourself" only.
- [ ] An added profile with a joint system the tenant does not allow fails validation.

**Verify.** `engine.test.ts`, `engine-service.test.ts`, the T10 test file.

### T12 Construction parameters: stock sheet, panel thickness, defaults

**Size** M · **Depends on** T11

**Do.**
- `catalog.stock()` replaces `STOCK` in `make-cut-layout.ts`, `stock-sheet.ts` and `quote.ts` (sheet area) via
  their existing default parameters.
- New wardrobes and storage pieces start with the profile's `construction` defaults (`joints`, `back`,
  `panelThicknessMm`, `shelfThicknessMm`), saved on the design as today (`make-construction.ts`), so geometry flows
  into Make, drawings and the renderer through the design, never through constants (§2.3.4).
- Make's joint and back pickers (`make-commands.ts` and the Make panel) and the Size panel's thickness options offer
  only the catalog's allowed values, within `SHELF_THICKNESS_MM`.

**Acceptance criteria.**
- [ ] Under `workshop` (stock 2800 × 2070, kerf 4.4, dowels, 19 mm panels), a new wardrobe's cutting list, cut layout,
      drawings, Make parts and quote all use those values, and the buildability harness passes for its presets.
- [ ] Existing designs keep their saved construction.
- [ ] Tenant zero unchanged.

**Verify.** `buildability.test.ts`, `make.test.ts`, `make-construction.test.ts`, new `tenant-construction.test.ts`.

---

## Phase 2: Construction and manufacturing

### T13 Joint-system registry, domain

**Size** L · **Depends on** T12 · **Run** `npm run check`

**Goal.** Replace the branching on `'confirmat' | 'cam' | 'dowel'` in the domain with one entry per joint system
(§8.2). Behaviour-preserving.

**Do.**
- `src/domain/make/joint-systems.ts`: `JOINT_SYSTEMS` as entries holding the hardware entries used, the hole
  pattern per joint, fixing and verify rules, bore spacing, assembly steps and wording keys, the 3D model key, and the
  services needed (`drill`, `groove`).
- Move the per-system branches out of `make-joints.ts`, `make-fixing.ts`, `make-verify.ts`, `bore-clearance.ts`,
  `assembly-plan.ts` and `make-commands.ts` into the entries. Callers ask the entry.
- Add `joint-systems` to `REGISTRY_FILES` in `check-architecture.mjs` and forbid hand-written joint-system lists
  elsewhere.
- `tests/architecture/joint-systems.test.ts` walks every entry through every consumer, as `hardware.test.ts` does.

**Acceptance criteria.**
- [ ] No `=== 'confirmat'`, `'cam'` or `'dowel'` comparisons remain in `src/domain` or `src/application`.
- [ ] Buildability, assembly-plan, golden and Make tests pass without re-recording.

**Verify.** `npm run check`.

### T14 Joint-system registry, presentation and tenant selection

**Size** M · **Depends on** T13

**Do.** Move the remaining branches in `viewport/hardware.ts`, `hardware-models.ts`, `make/make-play-3d.ts` and
`make/assembly-plan-text.ts` to the entry's model and wording keys. Write `docs/adding-a-joint-system.md`, modelled on
`docs/adding-hardware.md`, and add it to `CLAUDE.md` "Where a change goes".

**Acceptance criteria.**
- [ ] No joint-system comparisons remain anywhere in `src/`.
- [ ] Make's 3D, assembly steps and text are unchanged for all three systems (existing Make checks).
- [ ] A test adds a fake fourth system in a test registry and sees it in every consumer.

**Verify.** `joint-systems.test.ts`, `assembly-studio.test.ts`, `scripts/check-assembly-studio.cjs`.

### T15 Rule packs from the catalog; workshop-limits pack

**Size** M · **Depends on** T04

**Do.**
- `evaluate(model, catalog.rulePacks())`. A profile can turn off the engineering pack. Manufacturing, drilling and
  buildability packs are always on (they block unbuildable work).
- `src/domain/engine/rules/workshop-limits-pack.ts`: one generic pack with parameters from the profile:
  longest and shortest part, thinnest part, largest door area and weight, heaviest piece, allowed thicknesses. Its
  findings are critical (they block drawings release like other critical findings) and name the limit and the
  measurement.
- `manufacturing-validation.ts` includes the workshop limits, so drawings fail closed on them.

**Acceptance criteria.**
- [ ] Under `workshop` (longest part 2600 mm), a 270 cm wardrobe side produces a critical finding in Design check, and
      the drawing set says NOT FOR MANUFACTURE with that reason.
- [ ] With no limits set, nothing changes. Tenant zero is unchanged.

**Verify.** `engine.test.ts`, `drawing-release.test.ts`, new `workshop-limits.test.ts`.

### T16 Hardware variants and supplier SKUs per tenant

**Size** M · **Depends on** T10

**Do.** Profile `hardware`: per hardware key, the allowed and default **variant** (where the registry has variants,
such as hinges and runners), a supplier name and code, a display name and a price. Geometry always comes from the
platform entry. Show supplier code and name in the hardware list (`domain/drawings/hardware-list.ts`), the passport,
Make's hardware tab and the CSV export.

**Acceptance criteria.**
- [ ] Under `workshop`, the hardware list shows its supplier codes, and the quote uses its prices.
- [ ] A profile choosing a variant that does not exist fails validation.
- [ ] `hardware.test.ts` still walks every platform entry. Tenant zero unchanged.

**Verify.** `hardware.test.ts`, `hinges.test.ts`, new `tenant-hardware.test.ts`.

### T17 Profile certification and the profile tool

**Size** M · **Depends on** T14, T15, T16

**Goal.** No profile is published unless every piece it offers can be built (§5.3).

**Do.**
- `src/domain/catalog/certify.ts`: `certifyCatalog(catalog)` runs, for every offered preset and kitchen unit ×
  every allowed joint system × the ends of the allowed size ranges: `verifyPiece`, the assembly plan closures,
  `manufacturing-validation` (including workshop limits), and one quote per builder profile (finite, positive). It
  returns findings, grouped. Reuse the buildability test helpers as library code (move them, do not copy).
- `scripts/tenant-profile.mjs` with `validate <file>`, `certify <file>`, `diff <a> <b>` (lists added, removed,
  retired and changed items).
- `tests/architecture/tenant-certification.test.ts` certifies every file in `tests/fixtures/tenants/` and, when
  present, every file in `tests/fixtures/tenants/published/` (filled in T21). This is the guard that a platform change
  does not break a tenant.

**Acceptance criteria.**
- [ ] All three fixtures certify. A fixture with an impossible combination (for example a preset narrower than its
      fittings allow) fails with the piece, joint system and size named.
- [ ] Certification of one profile takes under 60 seconds locally.

**Verify.** The new test, `buildability.test.ts`.

---

## Phase 3: Brand

### T18 Brand tokens instead of hard-coded colours

**Size** M · **Depends on** T04

**Do.** Replace hard-coded colours with CSS custom properties in `decor-picker.css` (143), `studio-2d.css` (86),
`editor.css` (202), `studio.css`, `furniture.css` and the rest of `presentation/editor/*.css`. Add brand tokens
(`--brand-acc`, `--brand-ink`, `--brand-bg`, ...) that default to today's values. `mountEditor` sets them from
`catalog.brand.tokens` on the host element, after checking contrast (WCAG AA for text on its background).
Refresh the `editor.css` baseline hash in the same commit and say why.

**Acceptance criteria.**
- [ ] Tenant zero screenshots of the editor (desktop and phone, light and dark) are pixel-identical, or within a
      documented tolerance, to before.
- [ ] The `workshop` accent colour shows on buttons, selection, toggles and sliders. A token failing contrast is
      rejected by profile validation.

**Verify.** `scripts/check-desktop-regression.cjs`, `npm run check:mobile` scripts covering the toolbar, the baseline
test.

### T19 Brand name, logo, copy overlay, languages, units

**Size** M · **Depends on** T18

**Do.**
- Replace "FurniDraw" literals in the editor, Make and messages with `catalog.brand.name`. Show the logo where the
  editor shows its mark.
- `locale.copy`: per language, overrides keyed by the English source string, applied by `presentation/i18n` after
  the dictionary. Plain text only, the same placeholders as the source.
- `locale.default` and `locale.enabled` restrict the language picker. `locale.units` sets the default length unit
  (`length-unit-state.ts`).

**Acceptance criteria.**
- [ ] Under `workshop`, the editor opens in Polish, in millimetres, offers only Polish and English, shows the tenant
      name and logo, and an overridden label shows the tenant's wording.
- [ ] An override with HTML or a missing placeholder is rejected.
- [ ] Tenant zero unchanged.

**Verify.** `languages.test.ts` (key parity), new `tenant-copy.test.ts`.

### T20 Branded drawings, PDFs and exports

**Size** S · **Depends on** T19

**Do.** `SheetSetInfo` (`sheet-marks.ts`) gains company, address and logo from `brand.drawingTitleBlock`. Draw them
in the title block. The PDF producer (`pdf-writer.ts`) and Make's steps PDF and CSV headers use the tenant name.

**Acceptance criteria.**
- [ ] Under `workshop`, every sheet's title block shows its company and logo. The PDF metadata names it.
- [ ] Release stamps and validation are unchanged. Tenant zero sheets are unchanged.

**Verify.** `drawing-release.test.ts`, `door-sheets.test.ts`, `scripts/check-drawing-release.cjs`.

---

## Phase 4: Edge and data

### T21 Database: tenants, domains, members, profiles, audit

**Size** M · **Depends on** T17

**Do.** One migration with the tables in §7: `tenants` (with `furnidraw` inserted), `tenant_domains`,
`tenant_members`, `tenant_profiles` (immutable versions, `status`, `certification`, `checksum`), `tenant_audit`,
`platform_admins`. Add `tenant_id text not null default 'furnidraw'` to `design_sessions` and `analytics_events`,
with indexes. RLS as in §6.3: members read their tenant's rows by role, profiles are written only through
`security definer` RPCs that check role and write `tenant_audit`. Publishing (`tenant_publish_profile(id)`) requires
`status = 'certified'` and stores the version history needed by T08's retirement rule.
Update `database.types.ts`.
`supabase/tests/tenant_isolation.sql`: members of A cannot read or write B's profiles, members, domains or audit; a
non-member reads nothing; `tenant_id` and ownership of a design cannot be changed after insert.
Add a script that exports published profiles into `tests/fixtures/tenants/published/` for T17's guard.

**Acceptance criteria.**
- [ ] The migration applies on a fresh database and on a copy of development. Existing rows get `furnidraw`.
- [ ] `tenant_isolation.sql`, `session_access.sql`, `account_merge.sql` and `credits_ledger.sql` pass on development.
- [ ] `account_merge` keeps each design's `tenant_id`.

**Human steps.** Apply to development, run the SQL tests there, then apply to production (as `docs/credits.md`
describes for its migration).

### T22 Tenant directory and host resolution in the Worker

**Size** M · **Depends on** T21

**Do.**
- A `TenantDirectory` port (`application/tenancy/`): `byHost(host)` returns tenant id, status and the published
  profile with its version. Two adapters: Supabase (secret key, as `credit-environment.ts` does) with the Workers
  Cache API plus a 60-second in-isolate cache, and a file adapter over `tests/fixtures/tenants/` for dev and tests.
- In `worker.ts` and the dev server (`scripts/design-image-dev.ts` path), resolve the tenant for every request: the
  `furnidraw` hosts map to tenant zero; `<tenant>.<TENANT_BASE_DOMAIN>` and verified `tenant_domains` map to theirs;
  `<tenant>.localhost` in dev; anything else returns 404. Suspended tenants get a plain "unavailable" page.
- `handleApi` receives the resolved tenant and its catalog explicitly (T04 forbids the installed catalog here).

**Acceptance criteria.**
- [ ] Tests with a fake request show each host maps correctly, unknown hosts get 404, and never tenant zero.
- [ ] A published change is served within 60 seconds without a deploy.
- [ ] `cloudflare-production.test.ts` passes.

**Human steps.** Add `TENANT_BASE_DOMAIN`, wildcard DNS and certificate for `*.<TENANT_BASE_DOMAIN>`, and Worker
routes for it.

### T23 Serve the catalog to the browser and boot from it

**Size** M · **Depends on** T22

**Do.**
- For the editor entry and the tenant landing page, the Worker inlines the published profile and its version into
  the HTML (`HTMLRewriter`, a `<script type="application/json" id="tenant-profile">`), and the dev server does the
  same. `run_worker_first` covers those paths.
- `src/app/editor.ts` reads it, validates it with the codec, resolves and installs the catalog before mounting, and
  passes `features` to `mountEditor` and the session platform. Invalid or missing profile on a tenant host: show the
  startup failure page, never tenant zero.
- A minimal branded landing page for tenant hosts (name, logo, one "Start designing" button, the kinds offered),
  built from the profile.

**Acceptance criteria.**
- [ ] `workshop.localhost:5173/editor/` opens fully as the workshop tenant (decors, presets, features, language,
      prices, brand) with no flash of FurniDraw branding.
- [ ] `localhost:5173/editor/` is tenant zero and unchanged.
- [ ] Playwright smoke per fixture tenant passes (new `scripts/check-tenants.cjs`).

**Verify.** The new Playwright script, `scripts/check-editor-entry.mjs`.

### T24 Per-tenant headers, manifest, robots, llms; marketing on tenant zero only

**Size** S · **Depends on** T23

**Do.** The Worker serves per-tenant `manifest.json` (name, icons from assets), `robots.txt` (`noindex` on tenant
hosts unless the profile allows indexing), `llms.txt` (only when `agentApi` is on) and favicons. FurniDraw's marketing
pages and SEO routes are served on tenant zero only, and redirect to the tenant landing elsewhere. Security headers
stay the platform's; only `frame-ancestors` and asset hosts may vary (T37 uses this).

**Acceptance criteria.**
- [ ] On a tenant host, `/` is the tenant landing, marketing paths redirect, `robots.txt` disallows all, and the
      manifest has the tenant's name.
- [ ] `npm run check:seo` still passes for tenant zero.

**Verify.** `cloudflare-production.test.ts`, `npm run check:seo`.

### T25 Designs and shared links per tenant

**Size** M · **Depends on** T23

**Do.**
- The repository (`infrastructure/supabase/project-repository.ts`) writes `tenant_id` from the installed catalog on
  insert. A trigger refuses unknown or suspended tenants and any later change of `tenant_id`.
- Replace the open public read in `session_read` with an RPC `open_shared_session(id, tenant)` that returns a public
  session only when its tenant matches. The browser on tenant B opening A's link gets "This design belongs to another
  site".
- The design library lists only the current tenant's designs. Guest identities are per host by nature (separate
  `localStorage`), and the browser drafts key includes the tenant.

**Acceptance criteria.**
- [ ] SQL test: a public session of A is not returned for B. An owner cannot move a design between tenants.
- [ ] A user signed in on two tenants sees each tenant's designs only on its host.
- [ ] Tenant zero sharing works as before.

**Verify.** `supabase/tests/session_access.sql` (extended), `automatic-session.test.ts`, `design-link.test.ts`,
`scripts/check-design-workspace.cjs`.

### T26 Analytics per tenant

**Size** S · **Depends on** T23

**Do.** The analytics ingest (`infrastructure/analytics/`) sets `tenant_id` from the resolved host, never from the
event body. Add `tenant_id` to the analytics views, plus `analytics.tenant_*` views (security invoker) filtered by
membership for T34. Product events from the engine (`NO_EVENTS`) stay out of scope.

**Acceptance criteria.**
- [ ] An event posted on `workshop`'s host is stored with `workshop`, even if its body claims another tenant.
- [ ] Platform views still work. A member sees only its tenant's rows in the tenant views.

**Verify.** `analytics.test.ts`, SQL tests on development.

---

## Phase 5: Journeys and integrations

### T27 Quote request journey

**Size** L · **Depends on** T25

**Do.**
- Profile `journeys.quoteRequest`: whether it is on, the button label, contact fields (from a fixed set: name, email,
  phone, postcode, address, message, preferred contact), consent text, whether drawings are attached, and recipients.
- Editor: a "Request a quote" action (toolbar end and menu) opens a form with those fields, then a confirmation.
- Worker endpoint `POST /api/quote-requests`: the tenant comes from the host. It validates the design with the
  tenant's catalog, recomputes the quote server-side with the explicit catalog, and stores an immutable snapshot in
  `quote_requests` (table and RLS per §7 and §6.3). Rate-limited per IP and tenant, with Turnstile.
- A `Notifier` port with an email adapter: a message to the tenant's recipients and a receipt to the customer.
  Without a provider key it records the notification as pending (tests use a memory notifier).

**Acceptance criteria.**
- [ ] On `workshop`, a guest designs, requests a quote, and a row appears for `workshop` with the design snapshot,
      quote, profile version and only the configured fields.
- [ ] Changing prices or retiring a decor afterwards leaves the stored request unchanged.
- [ ] A forged request naming another tenant is impossible (no client insert grant). SQL test proves it.
- [ ] The journey is absent where the profile turns it off.

**Human steps.** Choose the email provider and set its key as a Worker secret.

### T28 Credits off, AI images on a tenant quota

**Size** M · **Depends on** T23

**Do.** On tenant hosts with `credits: false`, no wallet, checkout or paid gate. Drawings are free where the feature
is on. AI images charge a `tenant_usage` row (tenant, month, feature) against `features.aiImages.monthlyQuota`
(capped by the plan in T35), atomically, instead of user credits. The image prompt reads tenant decors through an
explicit catalog (`infrastructure/gemini/decor-swatch-inputs.ts`). Tenant zero keeps credits exactly as today.

**Acceptance criteria.**
- [ ] On `workshop`, an AI image is generated without credits, and the 301st in a month with quota 300 is refused with
      a clear message.
- [ ] Concurrent requests never exceed the quota (SQL test with parallel calls, as `credits_ledger.sql` does).
- [ ] `credits.test.ts` and the tenant-zero credit flow are unchanged.

**Verify.** `credits.test.ts`, `ai-design-images.test.ts`, the new SQL test.

### T29 Outbound webhooks

**Size** M · **Depends on** T27

**Do.** `integration_endpoints` (URL, events, secret in Supabase Vault) and `integration_outbox`. Events:
`quote_request.created`, `quote_request.status_changed`. The Worker's scheduled run delivers with an HMAC signature
header, a timestamp, retries with backoff for 24 hours, then marks the delivery failed. URLs must be HTTPS and must not
resolve to private, loopback or link-local addresses. Document the payload and signature check in
`docs/integrations.md`.

**Acceptance criteria.**
- [ ] A quote request on `workshop` delivers a signed payload to a test endpoint. A failing endpoint is retried and
      then marked failed. A private-address URL is rejected when saved.
- [ ] Payloads contain only the tenant's data.

**Verify.** New `webhooks.test.ts` with a fake fetch and clock.

---

## Phase 6: Administration

### T30 Platform operator console

**Size** M · **Depends on** T21, T17

**Do.** `admin.html` (a Vite entry, on the platform host only), visible to `platform_admins`: create a tenant (id,
name, plan, first owner by email invitation), assign a subdomain, suspend and resume, see profile versions and
certification results, export a tenant's data (designs, quote requests) as JSON, and delete a closed tenant's data
after a grace period. Every action goes through RPCs and `tenant_audit`.

**Acceptance criteria.**
- [ ] An operator creates `acme` with subdomain `acme`, and `acme.<TENANT_BASE_DOMAIN>` serves platform defaults with
      the name "Acme" within a minute. No code change, no deploy.
- [ ] Suspending it shows the unavailable page. A non-operator gets 403 from every RPC (SQL test).

### T31 Tenant admin shell, members and roles

**Size** M · **Depends on** T30

**Do.** `admin.html` on tenant hosts: sign in, then a shell with sections that later tasks fill. Members: invite by
email, set role (`owner`, `admin`, `designer`, `sales`), remove. Owners cannot remove the last owner. Admin actions
need a recent sign-in (as password changes do, `docs/security-operations.md`). Reuse the editor's components and
tokens, so the admin carries the tenant's brand.

**Acceptance criteria.**
- [ ] An owner invites an admin, who signs in on the tenant host and sees the shell. A `sales` member sees only what
      T34 gives it.
- [ ] Members of one tenant cannot see or act on another (SQL test and an RPC test).

### T32 Profile editor: draft, preview, certify, publish

**Size** L · **Depends on** T31

**Do.** Forms for every profile section, generated from the profile types where practical: brand, locale and copy,
features, furniture (kinds, presets allowed and added, size limits), materials (allow, add, defaults, retired),
hardware, construction, manufacturing limits, builder profiles, pricing, journeys, embed. Each save makes a draft
version validated by the codec, with errors next to their fields. *Preview* opens the editor on the tenant host with
the draft (`?profile=draft&v=<id>`, members only, checked server-side). *Certify* runs `certifyCatalog` server-side
and stores its findings. *Publish* needs a passing certification and shows the diff against the published version
(the `diff` from T17). *Roll back* republishes an earlier certified version.

**Acceptance criteria.**
- [ ] An admin with no code access changes the accent colour, hides Auto design, removes a preset and sets a price,
      previews it, certifies it and publishes it. Visitors see it within a minute.
- [ ] A change that breaks buildability cannot be published, and the findings say why.
- [ ] Removing a decor used by earlier versions forces it to *retired*.

### T33 Assets: logos and textures

**Size** M · **Depends on** T31

**Do.** A Storage bucket `tenant-assets/<tenant_id>/…`, public read, written only by tenant admins (storage RLS by
membership). Raster images only (PNG, JPEG, WebP; no SVG), size and dimension limits, content-type checked from the
bytes. Textures are resized into the sizes the decor renderer expects. The profile editor picks assets by name for
`asset:` references. The CSP allows the bucket host (it already allows `*.supabase.co`).

**Acceptance criteria.**
- [ ] An admin uploads a logo and two decor textures, uses them in a draft, and they appear in preview and in the
      published editor.
- [ ] An SVG, an oversized file, or a file in another tenant's folder is refused.

### T34 Quote inbox and tenant analytics

**Size** M · **Depends on** T31, T27, T26

**Do.** An inbox of quote requests (list with filters, detail with contact fields, quote, and the design opened
read-only in the embedded editor; download drawings and cutting list; status changes, which emit the webhook event).
`sales` and above see it. A dashboard from `analytics.tenant_*`: visits, designs started, quote requests, conversion,
most used kinds and decors.

**Acceptance criteria.**
- [ ] A `sales` member opens a request, sees the design read-only, downloads its drawings, and moves it to
      "quoted". The webhook fires.
- [ ] Figures match a seeded dataset in a test. No other tenant's data appears (SQL test).

### T35 Plans, entitlements and per-tenant limits

**Size** S · **Depends on** T30

**Do.** A plan (data: `pilot`, `standard`, `pro`) caps feature flags, AI quota, number of members, custom domains and
embed. Profile validation refuses a profile that turns on what the plan excludes. The Worker applies per-tenant API
rate limits beside the existing per-IP ones.

**Acceptance criteria.**
- [ ] A `pilot` tenant cannot publish a profile with `embed` on. Raising the plan allows it with no deploy.
- [ ] One tenant's traffic hitting its limit does not limit another tenant (test with the limiter port).

---

## Phase 7: Reach

### T36 Custom domains

**Size** M · **Depends on** T31

**Do.** In the tenant admin, add a custom domain. The Worker creates a Cloudflare for SaaS custom hostname through
the API, shows the CNAME and TXT records, polls verification, and sets `tenant_domains.verified_at`. Unverified
domains are not served. Domains are re-verified daily, and a lapsed one stops resolving. On verification, the domain
is added to the Supabase Auth redirect allow-list and the Turnstile hostnames.

**Acceptance criteria.**
- [ ] A verified domain serves the tenant. Removing the DNS record stops it within a day.
- [ ] A domain already used by another tenant is refused.

**Human steps.** A Cloudflare API token with custom-hostname rights, and a Supabase management token, as Worker
secrets.

### T37 Embedding on a tenant's website

**Size** M · **Depends on** T24

**Do.** Profile `embed.frameAncestors` (validated origins) sets `frame-ancestors` on the editor's responses for that
tenant and drops `X-Frame-Options` there only. Ship `/embed.js`: a tag that inserts an iframe of the tenant's editor
with a size and starter (preset or kind), resizes by `postMessage`, and emits `quote_request.created` to the host
page. Origins are checked on both sides.

**Acceptance criteria.**
- [ ] The `retailer` fixture's editor works in an iframe on an allowed origin and is refused on any other.
- [ ] Tenant zero headers are unchanged.

**Verify.** `cloudflare-production.test.ts`, a Playwright page that embeds it.

### T38 Branded sign-in emails and auth hosts

**Size** M · **Depends on** T31

**Do.** A Supabase Send Email hook (an edge function or Worker endpoint) renders sign-up, sign-in code and password
emails with the tenant's name, logo and language, chosen from the redirect URL's host. Google sign-in stays off on
tenant hosts unless the profile enables it, with a note that the consent screen shows FurniDraw (§6.4).

**Acceptance criteria.**
- [ ] A sign-up on `workshop`'s host receives a Polish email with its branding. Tenant zero emails are unchanged.

**Human steps.** Register the hook in Supabase and set its secret.

### T39 List-price pricing mode and export targets

**Size** L · **Depends on** T17

**Do.**
- `pricing.mode: 'list'`: a second quote strategy reading prices per preset and kitchen unit, size bands, and
  per-fitting and per-decor adders from the profile. It returns the same `Quote` shape, so the panel, agents, quote
  requests and inbox need no change.
- An `EXPORT_TARGETS` registry reading `buildModel` (cutting list CSV, hardware CSV, the existing PDFs, and a column
  mapping per tenant for CSV). New file formats stay platform entries. Enabled per tenant in the profile.

**Acceptance criteria.**
- [ ] The `retailer` fixture quotes from list prices. Changing a band price changes the quote with no deploy.
- [ ] `workshop` downloads a cutting list CSV with its own column names and order.
- [ ] Certification checks list prices exist for every offered preset.

---

## Phase 8: Sign-off

### T40 Onboarding acceptance and programme sign-off

**Size** M · **Depends on** all

**Goal.** Prove the target: a new furniture business onboarded with no code and no deploy, isolated from others, with
the public app unchanged.

**Do.** Write `scripts/check-onboarding.cjs` (Playwright against development) and run the scenario below. Fill the
gaps it finds as follow-up tasks. Update `CLAUDE.md` (Layers, Where a change goes, Known gaps) and
`docs/tenancy.md` as the guide for operators and agents.

**Scenario: all must pass.**
1. An operator creates tenant `acme` on plan `standard` and invites its owner (T30).
2. The owner signs in on `acme.<TENANT_BASE_DOMAIN>/admin`, uploads a logo and two textures, and invites a `sales`
   member (T31, T33).
3. In a draft, the owner sets the brand colour and name, Polish as the default with English, millimetres; turns off
   Auto design, Studio and the agent API; offers kitchen cabinets and the sideboard only; adds two own decors and sets
   their defaults; allows dowels only with 19 mm panels on a 2800 × 2070 sheet with a 4.4 mm kerf; sets a 2600 mm
   longest-part limit; sets PLN, 23% VAT, its board and labour prices and one builder profile; turns on quote
   requests with name, email and phone; and adds a webhook (T32).
4. Preview shows all of it. Certification passes. Publish (T32, T17).
5. A visitor on the acme host, with no account: sees the acme brand in Polish; can add only kitchen cabinets and the
   sideboard; sees only the allowed decors, with its own as default; gets dowel construction in Make and on the
   drawings, whose title block shows Acme; sees the quote in PLN with VAT; gets a blocking finding for a part over
   2600 mm; requests a quote (T05–T20, T23, T27).
6. The sales member sees the request with the design read-only and its drawings, sets it to quoted. The webhook
   endpoint receives both events, signed (T29, T34).
7. Isolation: the acme design's share link does not open on `furnidraw.com` or another tenant's host. Acme members
   cannot read another tenant's data. The visitor's guest on acme is not the same identity as on `furnidraw.com`
   (T25, SQL tests).
8. `furnidraw.com` is unchanged: goldens, baseline hashes, buildability, credits, SEO and the Playwright regression
   checks pass, and its toolbar, catalogue and prices are identical.
9. No commit was made and no deploy happened between step 1 and step 7.

**Acceptance criteria.**
- [ ] The scenario passes end to end on development, recorded in the pull request with screenshots.
- [ ] `npm run check` passes. Every published profile certifies in CI.
- [ ] `check-architecture` finds no tenant conditionals.
- [ ] `docs/tenancy.md` explains onboarding a business step by step, and which requests need platform work (tier 3,
      §3) rather than configuration.
