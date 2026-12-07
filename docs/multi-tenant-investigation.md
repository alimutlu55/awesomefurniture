# FurniDraw as a multi-tenant furniture platform: investigation

Status: investigation only, nothing implemented. Written 2026-12-07 against `b66b64d`.
The plan is [multi-tenant-tasks.md](multi-tenant-tasks.md). It is scoped to what businesses asked for (their construction
details, materials and accessories, for their clients to design kitchens, laundry rooms and dressings). Sections here on
prices, journeys, integrations and admin beyond that are background, not planned work.
Scope: the whole `src/` tree (about 80,000 lines of TypeScript and checked JavaScript), `supabase/migrations`,
`wrangler.jsonc`, `public/_headers`, and the docs this repository keeps (`architecture.md`, `engine.md`,
`furniture.md`, `supabase-architecture.md`, `product-strategy.md`, `credits.md`, `languages.md`).

---

## 1. Summary

**FurniDraw is closer to a configurable platform than its single-tenant deployment suggests.** The registries
(fittings, possessions, hardware, decors, furniture modules, piece presets, builder profiles, rule packs) put most
business data in one place, the engine already separates "what the design is" (`buildModel`) from "what it costs"
(`quote`) and "whether it can be built" (`RULE_PACKS`), and `mountEditor` already turns capabilities on and off by
whether a port is passed. The product strategy (`docs/product-strategy.md` §7d, §10 phase 9) already aims at "partner
embed with their catalog and profile".

**What blocks tenancy is how that data is reached, more than where it lives.** Every registry is a module-level
constant imported directly (the wardrobe catalog by about 80 files, `carcass.ts` by about 65, decors by about 40). Some
geometry constants are computed from hardware entries **when the module is imported** (`carcass.ts`: `DOOR`,
`RAIL_DROP`, `INNER_FRONT_REVEAL`). The saved-project codec validates against those compiled lists. In the database,
every row is owned by a user, and no table has a tenant.

**Recommended direction, the simplest one that holds:**

1. **A tenant is a configuration document, never code.** A versioned *tenant profile* (JSON, schema-validated in the
   codebase) **selects, narrows and parameterises** capabilities the platform already has. New capabilities (a joint
   system, a furniture kind, an export format) are written once as platform code, proven by the existing guards, and
   then switched on per tenant.
2. **The public app is tenant zero.** Its profile is generated from today's registries, so it changes nothing.
   Golden, baseline and buildability tests run under it and must stay identical. This proves the seam without
   special-casing "public".
3. **One deployment, one Supabase project, shared tables with `tenant_id` and RLS.** The tenant is resolved from the
   hostname at the Cloudflare Worker that already fronts the app. Tenant staff see what customers *submit* (quote
   requests created by the Worker), never their drafts. That keeps the RLS model nearly as simple as today's.
4. **Inside the browser, install the tenant's catalog once at startup** and have the existing lookup functions
   (`getDecor`, `hardware`, `fitting`, `piecePreset`, `furnitureModule`, builder profiles, price list) read it. This is
   a deliberate, bounded exception to the codebase's explicit-injection style: one origin is one tenant, the same as
   a locale. Code that runs in the Worker for many tenants at once takes the catalog as an explicit parameter.
5. **Every published profile is certified** by running the existing buildability harness (`verifyPiece`) over the
   tenant's presets, allowed joint systems and size limits. This check runs before the profile is published, and
   again on every platform change. It is what lets shared improvements reach all tenants without breaking any.

**Assumptions in the brief I would push back on** (details in §3):

- "Construction behaviour configurable per tenant" should mean *choosing and tuning certified strategies*, not
  tenant-written construction logic. Make's guarantees (`docs/buildability.md`) do not survive arbitrary rules.
- "Pricing models and calculation rules" should be a *parametric price list* plus two or three pricing modes. It
  should not be a formula language.
- "Customer journeys, ordering workflows, integrations" should start as **one** journey (request a quote) and
  **outbound** signed webhooks. Ordering and payments for tenants (Stripe Connect) are a separate product decision.
- "Self-service administration" should come after two or three pilot tenants are running on internally edited
  profiles. Building the admin UI before the profile schema settles would mean building it twice.
- "Dedicated subdomains or custom domains" has one real cost outside our code: Supabase Auth is per project, so
  sign-in emails, redirect URLs and the Google consent screen are FurniDraw-branded unless we add auth hooks (§6.4).

---

## 2. Current architecture assessment

### 2.1 What is already generic and reusable

| Piece | Where | Why it already suits tenancy |
|---|---|---|
| Layered architecture with enforced import directions | `scripts/check-boundaries.mjs`, `docs/architecture.md` | Domain and application have no DOM, Three.js or packages, so the engine can run in a Worker or headless (the planner already does, `presentation/editor/planner-worker.ts`). |
| Registries with derived consumers | `wardrobe/fittings.ts`, `possessions.ts`, `purposes.ts`, `hardware/hardware-registry.ts`, `materials/decor-catalog.ts`, `furniture/furniture.ts`, `furniture/piece-presets.ts`, `furniture/furniture-taxonomy.ts`, `kitchen/kitchen-units.ts` | Business data is defined once, and consumers ask the registry. A tenant catalog can be another *source* for the same lookups. `check-architecture.mjs` already fails on hand-written kind, possession and hardware lists. The same rule can forbid tenant conditionals. |
| Furniture modules | `furniture/furniture-module.ts` (`sizes`, `allows`, `fittingKinds`, `autoDesign`, `sketch`, `wholeDoors`) | Kind-specific behaviour behind one interface. Tenant narrowing (smaller size ranges, fewer fittings) fits as a wrapper around a module. |
| Builder profiles | `engine/catalog/builder-profiles.ts` | Built for this: "TO ADD A PROFILE (a workshop's own, a supplier's): append one entry". A profile lowers the build model to a construction (`build-model.ts:47`), so Make, hardware, drilling and quotes all follow it. |
| Rule packs | `engine/rules/rule-packs.ts`, `evaluate(model, packs = RULE_PACKS)` | Packs are already a parameter. "A workshop's limits" is named in the comment as an intended pack. |
| Price list shape | `engine/catalog/price-list.ts` | "A supplier or a workshop replaces them with its own list (the same shape)". Boards by construction class, services, labour, margin and hardware `costEur` are already data. |
| `inspect(input, { profiles, currency })` | `engine/inspect.ts:31` | One call returns model, passport, findings and quotes. The editor, agents and tests share it. |
| Default-parameter seams | `make/stock-sheet.ts` `fitsStock(..., stock = STOCK)` | The pattern to copy: a platform default that a caller may replace. |
| Editor mounting | `presentation/editor/mount-editor.ts:68` | ShadowRoot per mount, scoped IDs, its own lifetime. Optional `credits`, `account`, `shareLink`, `analytics` already act as capability toggles. This is a good base for feature flags and later a JS embed. |
| Retirement pattern | `infrastructure/serialization/retired-fixtures.ts` | Shows how to keep opening documents whose vocabulary changed. Profile versioning needs the same thing for retired decors and presets. |
| i18n | `presentation/i18n/` (7 locales × 688 keys, English-source keys, plain text, loaded on demand) | A tenant copy overlay (brand name, CTA wording) layers onto the same dictionary mechanism without touching markup. |
| Theme tokens | `editor.css` (`--acc`, `--ink`, `--bg`, `--panel`, `--line`, ... and a dark theme on `:host([data-theme])`) | A partial design-token system exists. Brand colours can be set on the mount host. |
| Supabase repository contract | `application/ports/project-repository.ts`, `infrastructure/supabase/project-repository.ts` | Persistence sits behind a port with optimistic revisions. Adding `tenant_id` is local to the adapter. |
| RLS and SQL tests | `supabase/migrations/*`, `supabase/tests/session_access.sql`, `credits_ledger.sql` | The habit of testing access rules in SQL exists. Cross-tenant tests go in the same place. |
| One edge entry point | `src/app/worker.ts`, `wrangler.jsonc` | Every request already passes a Worker that sets security headers. That is where the hostname becomes a tenant. |

### 2.2 What is hardcoded today

| Concern | Where | How it is fixed | What it means for a tenant |
|---|---|---|---|
| Board thickness, plinth | `wardrobe/catalog.js:18` `PANEL = 1.8`, `PLINTH` from the leg entry | Module constants, imported by about 65 files (presentation included) | Per-wardrobe `panelThicknessMm` / `shelfThicknessMm` exist (`make-construction.ts`, `carcass.ts`), but kitchens always use `PANEL` (`carcass.ts`: `product === 'kitchen' ? PANEL`). A tenant default thickness needs `PANEL` reads to go through `wardrobePanelThickness(design)`. |
| Carcass deductions derived from hardware | `carcass.ts:84,108,115`, `MIN_HANGING_DEPTH` line 63 | Computed from `HINGE_ENTRY`, `RAIL_ENTRY` **at import time** | Swapping the hinge or rail spec for a tenant would not move these values. They must become lazy, or stay platform constants that tenants cannot change (recommended for now, §8.4). |
| Joint systems and back fixing | `make/make-construction.ts` (`JOINT_SYSTEMS`, `BACK_FIXINGS`) | Closed unions. Per-system behaviour is `=== 'confirmat'`-style branching in about 10 files, presentation included (`make-joints.ts`, `make-fixing.ts`, `make-verify.ts`, `bore-clearance.ts`, `assembly-plan.ts`, `make-commands.ts`, `viewport/hardware.ts`, `hardware-models.ts`, `make-play-3d.ts`, `assembly-plan-text.ts`) | Tenants can choose among the three. A fourth (Lamello Clamex, Minifix variants, a tenant's jig) means touching every one of those files. This is the main refactor for "construction methods" (§8.2). |
| Stock sheet | `make/stock-sheet.ts:7` `STOCK = 2800 × 2070, kerf 4, trim 10` | Constant, but already a default parameter of `fitsStock` | Panel shops differ (2800 × 2070, 3050 × 1300, 2620 × 2070...). Easy tenant parameter. |
| Price list | `engine/catalog/price-list.ts` | Module constants (`BOARD_EUR_M2`, `SERVICES_EUR`, `WORKSHOP`, `HARDWARE_FALLBACK_EUR`) read directly by `quote.ts` | Boards are priced only by construction class, not by decor or supplier. No VAT, rounding or display mode. Currency is `CreditCurrency` (`pln`/`eur`/`usd`), borrowed from the credits module. |
| A second, older cost model | `geometry/wardrobe-rules/costing.js:16-22` (`a * 38 * f`, doors 35/55, `MODS[...].p` from the fittings registry `price`), and the planner's own cost inside the hash-locked `planner/wardrobe-planner.js:85,141,189` | Magic numbers, locked by golden tests and the baseline hash | Auto design ranks layouts with this heuristic. It is *not* a price and must never be presented as a tenant's price. Treat it as a relative-cost heuristic and leave it alone (§8.5). |
| Builder profiles | `builder-profiles.ts` | Three entries, used directly by `engine-service.ts:87` and `piece-quotes.ts:20` | Already the right shape. They need a source other than the constant. |
| Rule packs and their limits | `rule-packs.ts`, `drawings/manufacturing-rules/*` (shelf span, stock size, swing, leaf size...) | Constant list. Limits come from hardware entries or literals. | A tenant cannot add workshop limits (longest part, thinnest part, heaviest door) without code. |
| Decors | `materials/decor-*.ts` (about 720 lines of data) and `public/textures` (30 MB) | Compiled into the bundle. `BoardManufacturer` is a closed union. | A tenant's own board supplier means code today. |
| Codec validation against compiled lists | `serialization/materials-schema.ts:6` (decor ids must be in `decorCatalog`), `project-codec.ts:61,117` (legacy `finish` enum), `:118` (joint enums), `:133-135` (`product`, `piecePreset`, `unit` enums) | Zod enums built from the registries | A design that uses a tenant-only decor or preset will not load in another tenant or in the public app. It will also not load in tenant zero after that tenant removes the item, unless the codec knows the catalog. Projects record no catalog or profile version. |
| Size limits | `wardrobe-module.ts:11`, `kitchen-units.ts` (`sizes`) | Constants | Tenants need to *narrow* these (a sliding-door supplier: 120–360 cm). Narrowing is safe; widening is not. |
| Toolbar and tools | `wardrobe/contextual-actions.js:5` | Computed from `FURNITURE` at import | Hiding Make, Drawings, Sketch or Auto design per tenant needs this to become a function of capabilities. |
| Paid features and monetisation | `credits/credit-catalog.ts`, `unit-economics.ts`, `supabase/migrations/*_credits.sql` | B2C credit packs per user. The margin test assumes our packs. | Tenants most likely do not resell credits. AI images then need a tenant quota or tenant billing. |
| Branding | "FurniDraw" literals in about 35 files (`presentation/marketing` 12, i18n 8, `pdf-writer.ts:66` PDF producer, `public/manifest.json`, `llms.txt`, `robots.txt`, `index.html`, `editor.html`); about 560 hard-coded hex colours (`decor-picker.css` 143, `studio-2d.css` 86, `editor.css` 202 beside 285 token uses) | Literals | Theming works for tokenised CSS only. The marketing site (3,600 lines) is FurniDraw's own and should not be served on tenant hosts. |
| Embedding | `public/_headers`, `infrastructure/http/security-headers.ts:3,7` | `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'` | A retailer cannot iframe the editor on its own site. Needs a per-tenant header. |
| Supabase project | `infrastructure/supabase/project-config.ts`, `wrangler.jsonc` | One project per environment, publishable keys in code | Fine for shared-schema tenancy. It rules out per-tenant projects without a config change. |
| Data ownership | `design_sessions` (`owner_id` only), `session_read` policy (migration line 60: public sessions readable by anyone), `credit_*` per `user_id`, `analytics_events` per user | No tenant anywhere | A design shared on tenant A's domain opens on tenant B's or the public app. Analytics cannot be shown to a tenant. |

### 2.3 Where coupling is tight

1. **Module singletons with import-time derivation.** The fastest path from domain to registry is a direct import,
   and some values are frozen when the module loads (`carcass.ts`, `contextual-actions.js`, `decorCatalog`,
   `HANDLES`, `PIECE_PRESET_IDS`, `FURNITURE_KINDS`). Any per-tenant value read this way is fixed for the whole
   bundle. This is the coupling that matters most for tenancy.
2. **Types derived from data.** `FittingKind`, `PiecePresetId`, `HandleKind`, `JointSystem` and others are literal
   unions from `as const` arrays, and the codec turns them into zod enums. That is good for code (it is why kinds
   cannot drift), but it means **anything a tenant can add at runtime must be a string-keyed record, not a kind.**
   Decor ids already are. Presets, hardware variants and builder profiles would need to be.
3. **Geometry, Make, drawings and the engine are coupled on purpose.** `buildModel` wraps Make, and drawings and
   the cutting list read `pieceBoards`. This is the property to keep ("one source of truth", `engine.md`): a tenant
   parameter that changes geometry must enter *before* Make, so every output agrees by construction.
4. **Presentation reads domain constants for drawing.** About 28 presentation files import the wardrobe catalog and
   about 16 import decors, so the 3D renderer derives part of its geometry itself instead of reading it from the
   model. If a tenant parameter changed geometry in Make and the renderer kept reading `PANEL`, the 3D view and the
   drawings would disagree. So the first tenant parameters should be ones that already flow through `design`
   (`construction.panelThicknessMm` does). The rule "read the build model, never the 3D renderer" (`engine.md`) has
   a mirror image: the renderer should read the design or model, not constants.
5. **Kind conditionals leaked despite the module abstraction.** There are 46 `product === 'kitchen'` /
   `!== 'kitchen'` checks across 11 directories, including `carcass.ts`, `materials`, drawings, commands and the
   codec. It is a useful warning: **tenant conditionals would spread the same way unless a check forbids them from
   day one** (§12.3).
6. **The planner is hash-locked.** `wardrobe-planner.js` (`tests/fixtures/editor-baseline.json`) holds its own
   defaults (`DEFAULTS`, `DENSITIES`, reach 185 cm, cost heuristic). Tenant tuning of Auto design is therefore
   limited to its *inputs* (`planner-config.js`: needs, density, upper, drawers) unless the planner is
   re-characterised. That is a separate project the brief should not depend on.
7. **Pricing is spread across three models**: the legacy `costing.js` (statistics and budget), the planner's
   internal score, and the engine `quote`. Plus credits as a fourth "price". Only the engine quote is a real price.
   Tenant pricing must be the engine quote and nothing else.

### 2.4 Technical debt that affects this work

- Checked JavaScript (not strict) in geometry and presenters (`architecture.md` "Regression strategy"). Threading a
  catalog through those files gets no help from the type checker.
- Five presentation factories have no parameter type, and `bindDividerHeight` bypasses the lifetime (`CLAUDE.md`
  Known gaps). These are minor, but they sit in the editor composition that feature flags will touch.
- `npm run check:decors` predates the material library (`CLAUDE.md` Known gaps). The decor pipeline needs fixing
  before tenant decors flow through it.
- The engine's product events go nowhere (`NO_EVENTS`), and the change history is not saved (`engine.md`). Tenant
  analytics will want both.
- `design_sessions.document` envelope requires `wardrobes` and `units = 'cm'`. That is fine. Note that the project
  `schemaVersion` is 1 and migrations are "add when needed" (`project-codec.ts:246`). Adding a catalog pin is the
  first migration.

---

## 3. Challenging the brief

| Assumption | Assessment | Recommendation |
|---|---|---|
| Any furniture business can be onboarded "without modifying source code" | True only for requirements inside the platform's capabilities, as the brief says. Most early requests from manufacturers will be *new capabilities* (their hinge, their drawer system, their joint, their export format). | Define three tiers and say them out loud to sales. **Tier 1, configuration**: brand, locale, catalog selection, prices, parameters, flags. **Tier 2, data**: new decors, supplier SKUs mapped onto existing hardware roles, presets built from existing kinds. **Tier 3, platform**: a new strategy, kind or export, written once and available to every tenant. Only tiers 1–2 are self-service. |
| Construction behaviour should be configurable per tenant | Make's value is that every piece is *proven* buildable (`verifyPiece`, assembly gate, buildability tests over every preset and joint system). Tenant-defined construction rules would void that proof. | Tenants choose among certified strategies (joints, backs, hinge and runner families) and set parameters inside certified ranges (thicknesses, stock sheet, kerf, setbacks only where proven). A tenant needing a different method gets a platform strategy, built under the existing guards. |
| Pricing models and calculation rules per tenant | A formula language is expensive to secure, test and explain. The cost-plus quote already derives from the cut layout. | Three modes: **cost-plus** (today's quote with the tenant's price list, margin, VAT, rounding), **list price** (price per preset or unit, plus per-fitting adders and size bands: retailers' model), **on request** (no price shown, quote request only). Build list price only when a pilot needs it. |
| Customer journeys and ordering workflows | Ordering means payments to the tenant (Stripe Connect, tax, refunds, disputes). That is a product line of its own. | MVP: one journey, *request a quote*: an immutable design snapshot, passport and quote, optional drawings, contact fields, sent to the tenant by email and webhook. Ordering comes later and separately. |
| Self-service administration early | The profile schema will change a lot with the first tenants. | Phase 1: internal tooling (`scripts/tenant-profile` validate/diff/publish) and profiles stored in the DB. Phase 3: a tenant admin UI on the same schema. |
| Each business on a subdomain or custom domain | Works at the edge. Auth branding and the Google consent screen are per Supabase project (§6.4). Same-origin `localStorage` per host gives separate anonymous identities for free. | Subdomains first (`{tenant}.furnidraw.app`, wildcard certificate). Custom domains through Cloudflare for SaaS custom hostnames once a tenant pays for it. |
| Strict isolation implies separate databases | Separate projects multiply migrations, auth config and cost. Shared-schema RLS is the established Supabase pattern, and this codebase already tests RLS. | Shared schema with `tenant_id`. Keep the repository port so a dedicated-project tier stays possible for an enterprise customer (§9). |
| The public app keeps a separate path | Two paths drift. | The public app is tenant `furnidraw` with the platform default profile. No `if (isPublic)`. |

---

## 4. Target architecture

### 4.1 Concepts

| Concept | What it is | Owned by |
|---|---|---|
| **Platform** | The code: furniture kinds, fitting kinds, hardware *types and variants*, joint strategies, rule packs, exports, the planner, the editor | Us, in this repository |
| **Platform defaults** | Today's registry contents and constants expressed as a profile (`PLATFORM_DEFAULTS`) | Us, generated from the registries, never hand-copied (`CLAUDE.md`: never copy registry contents) |
| **Template** (optional) | A shared starting profile: "panel shop", "kitchen studio", "furniture retailer" | Us |
| **Tenant profile** | A versioned JSON document: overrides and narrowings over a template or the defaults | The tenant (later), us (first) |
| **Catalog** | The resolved, validated, frozen object the app reads: platform defaults ⊕ template ⊕ tenant profile | Built at runtime by `resolveCatalog` |
| **Tenant data** | Designs, quote requests, analytics, members, assets | Database, `tenant_id` on every row |

```mermaid
flowchart LR
  Host["Request host<br/>acme.furnidraw.app / design.acme.com"] --> W["Worker (src/app/worker.ts)<br/>host → tenant → published profile"]
  W -->|"HTML + inlined catalog JSON<br/>per-tenant CSP / frame-ancestors"| B["Browser"]
  W -->|"/api/* with tenant"| API["API: quote requests, AI images,<br/>analytics, account, admin"]
  B --> Boot["src/app/editor.ts<br/>installCatalog(catalog) once"]
  Boot --> Ed["mountEditor({ features, brand, ... })"]
  Boot --> PW["Planner worker<br/>installCatalog on first message"]
  Ed --> Dom["Domain lookups<br/>getDecor · hardware · fitting · piecePreset ·<br/>furnitureModule · builderProfiles · priceList"]
  API --> DB[("Supabase: shared tables + tenant_id + RLS")]
  B --> DB
```

### 4.2 Threading the catalog through the code

There are two options, and the choice matters for about 80 files.

| | A. Install once, read through existing lookups | B. Explicit parameter everywhere |
|---|---|---|
| Change | `getDecor`, `hardware`, `fitting`, `piecePreset`, `furnitureModule`, `builderProfiles()`, `priceList()` read an installed catalog. About 10 lookup modules change. Import-time constants that a tenant may affect become functions. | Every function that reaches a registry takes `catalog`. This touches most of geometry, Make, drawings and presenters, much of it checked JS. |
| Fits the codebase's DI style | No: a deliberate exception | Yes |
| Safe in the browser | Yes: one origin is one tenant, the same as the UI language | Yes |
| Safe in the Worker (many tenants per isolate) | **No**: concurrent requests would share it | Yes |
| Golden and buildability tests | Unchanged: tenant zero is installed by default | Every test call changes |

**Recommendation: A in the browser and planner worker, B on the server.** The server-side domain reads are few:
the AI image prompt (`infrastructure/gemini/decor-swatch-inputs.ts`), codec validation of submitted designs, and
quote snapshots for quote requests. Guards:

- `installCatalog` may be called once per realm (page or worker) and throws on a second call with a different
  tenant. The two-editor example still works because both mounts share the realm's tenant. Two tenants in one page
  is explicitly **not** supported.
- An architecture rule allows `installCatalog` only in `src/app/` and the planner worker, and forbids the installed
  catalog in `src/infrastructure/` and Worker code paths.
- Over time, new strict-TypeScript modules take the catalog explicitly where it is cheap, so option A shrinks rather
  than grows.

### 4.3 What a tenant can and cannot change

The rule that keeps this simple: **a tenant can select, narrow, parameterise inside certified ranges, relabel and
price. A tenant cannot widen, invent kinds or inject behaviour.**

| Can | Cannot |
|---|---|
| Choose which furniture kinds, presets, fittings, decors, handles, joint systems and builder profiles exist | Add a fitting kind, furniture kind or joint system |
| Add decors (pure data: id, supplier, code, construction class, PBR values, texture in tenant storage) | Upload arbitrary CSS, HTML or scripts |
| Add presets built from existing kinds (size, holds, fittings, fronts) | Exceed platform size, thickness or span limits |
| Narrow size limits, choose thickness options, stock sheet, kerf, edge band | Change carcass setbacks and rail drop used by the planner (hash-locked, §8.4) |
| Map supplier SKUs, names and prices onto platform hardware roles and variants | Change a hardware variant's geometry (that is a new variant: platform data) |
| Set prices, margin, VAT, currency, rounding, pricing mode | Write pricing formulas |
| Enable rule packs and set the parameters of the generic workshop-limits pack | Write rule logic |
| Brand tokens, logo, copy overrides, default language, enabled languages, units | Change behaviour by copy (i18n stays plain text) |
| Enable or disable features (Auto design, Sketch, Studio, Make, Drawings, AI images, Share, Accounts, Design check, agent API) | Enable a feature the plan does not include (plan entitlements cap flags) |
| Quote-request destination, contact fields, webhooks | Receive data from other tenants |

---

## 5. Configuration model

### 5.1 Profile shape (sketch)

```jsonc
{
  "schemaVersion": 1,
  "extends": "template:kitchen-studio",           // or omitted: platform defaults
  "brand": { "name": "Acme Kitchens", "logo": "asset:logo.png", "tokens": { "acc": "#0a5c4a", "ink": "#1d1d1b" },
             "drawingTitleBlock": { "company": "Acme Kitchens Sp. z o.o.", "address": "...", "logo": "asset:logo-mono.png" } },
  "locale": { "default": "pl", "enabled": ["pl", "en"], "units": "mm", "copy": { "pl": { "Request a quote": "Zapytaj o wycenę" } } },
  "features": { "autoDesign": false, "sketch": true, "studio": true, "make": "assembly-only", "drawings": true,
                "aiImages": { "enabled": true, "monthlyQuota": 300 }, "credits": false, "share": true, "agentApi": false },
  "furniture": { "kinds": ["kitchen", "piece"], "presets": { "allow": ["sideboard"], "add": [ /* preset data */ ] },
                 "sizes": { "kitchen.base": { "w": [30, 120] } } },
  "materials": { "decors": { "allow": ["egger-*"], "add": [ /* decor data, ids namespaced t:acme:... */ ] },
                 "defaults": { "carcass": "egger-w1100-st9", "fronts": "t:acme:oak-01" } },
  "hardware": { "hinge": { "variant": "soft-close-110", "sku": "BLUM 71B3550", "priceEur": 4.1 } },
  "construction": { "joints": { "allow": ["cam", "dowel"], "default": "dowel" }, "back": { "allow": ["grooved"] },
                    "panelThicknessMm": { "allow": [18, 19], "default": 18 }, "stock": { "length": 2800, "width": 2070, "kerf": 4, "trim": 10 } },
  "manufacturing": { "packs": ["manufacturing", "drilling", "buildability", "engineering", "workshop-limits"],
                     "workshopLimits": { "maxPartMm": 2600, "minPartMm": 60, "maxDoorKg": 18 } },
  "builderProfiles": [ { "key": "acme-fitted", "label": "Made and fitted by Acme", "construction": { "joints": "dowel", "back": "grooved" },
                         "services": { "drill": true, "groove": true }, "labour": { "assembly": true, "installHoursPerPiece": 1, "margin": true } } ],
  "pricing": { "mode": "cost-plus", "currency": "pln", "vat": 0.23, "showPrices": "range", "round": 10,
               "priceList": { "boardEurM2": { "melamine": 12 }, "workshop": { "hourEur": 30, "margin": 0.3 } } },
  "journeys": { "quoteRequest": { "fields": ["name", "email", "phone", "postcode"], "attachDrawings": true,
                                  "notify": ["orders@acme.example"], "webhook": "integration:crm" } },
  "embed": { "frameAncestors": ["https://www.acme.example"] }
}
```

Each section maps onto an existing owner: `brand` to `editor.css` tokens and `sheet-marks.ts`; `locale` to
`presentation/i18n`; `features` to `mountEditor` options and `contextual-actions.js`; `furniture` to
`furniture.ts`, `piece-presets.ts` and the module `sizes`; `materials` to `decor-catalog.ts` and
`configured-materials.ts`; `hardware` to `hardware-registry.ts` variants and `costEur`; `construction` to
`make-construction.ts` and `stock-sheet.ts`; `manufacturing` to `RULE_PACKS`; `builderProfiles` to
`builder-profiles.ts`; `pricing` to `price-list.ts` and `quote.ts`.

### 5.2 Inheritance and overrides

- **Layers**: platform defaults → template (optional) → tenant profile. Per-channel variants (showroom kiosk vs
  website) are a later addition, not MVP. User preferences (language, units) stay where they are.
- **Merge semantics** (one `resolveCatalog` function, fully tested):
  - objects deep-merge;
  - lists are `allow` (glob over platform ids, intersected with the parent), `add` (tenant data) and `default`, never
    a silent replacement;
  - numeric ranges **intersect** with the parent's. A range that does not fit inside the parent is a validation
    error, never clamped silently.
- Platform defaults are **generated from the registries**, so a new platform decor, preset or fix reaches every tenant
  whose `allow` matches it. This is how shared improvements flow automatically. Tenants that pinned an explicit list
  opt out of new items, by design.

### 5.3 Validation

Three levels, all in code under the existing guards:

1. **Schema**: zod, next to `project-codec.ts` (the same style). Unknown keys are rejected, as the project codec does.
2. **Reference integrity**: every id resolves (decors, presets, fittings, hardware variants, builder profile
   constructions are in `JOINT_SYSTEMS`), every default is in its `allow`, ranges sit inside platform ranges,
   currencies are supported, assets exist in the tenant's storage.
3. **Certification**: run the buildability harness under the resolved catalog: every preset and kitchen unit the
   tenant offers × every allowed joint system × the ends of its size ranges, with `verifyPiece`, the assembly plan
   closures, `manufacturing-validation`, and one quote per builder profile (finite, positive). This reuses
   `tests/architecture/buildability.test.ts` and `engine.test.ts` as library code. A critical finding blocks
   publishing.

### 5.4 Versioning and backward compatibility

- Profile versions are immutable rows. A tenant has one `published` pointer, plus drafts.
- A design records `catalog: { tenant, version }` (first project-codec migration, optional field, so every existing
  document still loads as tenant zero).
- Opening a design uses the **current** published profile of the design's tenant. Removing an item is a
  *retirement*: the item stays resolvable for loading, rendering, drawings and quoting, and only disappears from
  pickers. This follows `retired-fixtures.ts`. Validation refuses a profile that deletes an item still referenced
  by a retained version, unless it is retired.
- The codec validates decor, preset and hardware ids **against the catalog it is given** instead of the compiled
  lists (`materials-schema.ts:6`, `project-codec.ts:134`). Kinds (`FITTING_KINDS`, `unit`) stay compiled enums.
- A design opened under a different tenant (a shared link) opens read-only with "made with another catalog". Making
  an editable copy maps unknown items to the tenant's defaults and lists what changed.
- Submitted quote requests store an immutable snapshot of the design, the quote and the profile version, so later
  price or catalog changes never rewrite them. This is the same principle the credits ledger follows ("changing a
  price never rewrites history").
- `profile.schemaVersion` has its own explicit migrations, like the project codec.

---

## 6. Tenant resolution and data isolation

### 6.1 Resolution

1. The Worker reads `Host`, looks it up in `tenant_domains` (cached in Workers KV, invalidated on publish), and gets
   `tenant_id` plus the published profile version. An unknown host returns 404. It never falls back to the public
   tenant.
2. For HTML entries (`/editor/`, the tenant landing), the Worker inlines the resolved catalog JSON with
   `HTMLRewriter`. This avoids a round trip and a flash of FurniDraw branding. It needs `run_worker_first` to cover
   those paths as well as `/api/*` (`wrangler.jsonc`). Static assets stay on the asset binding. Tenant assets (logos,
   textures) come from Supabase Storage, which the CSP already allows (`img-src https://*.supabase.co`).
3. The Worker sets per-tenant headers: `frame-ancestors` from `embed.frameAncestors` (and drops
   `X-Frame-Options` when embedding is allowed), a per-tenant `manifest.json`, `robots.txt` (`noindex` by default on
   tenant hosts), and `llms.txt`.
4. FurniDraw's marketing pages (`presentation/marketing`, the SEO pages) are served on tenant zero only. A tenant host
   serves the editor and a small branded landing page built from the profile.
5. Subdomains use a wildcard certificate. Custom domains use Cloudflare for SaaS custom hostnames with TXT ownership
   verification. A dangling domain must stop resolving to the tenant once verification lapses.

### 6.2 Identity and roles

- **One identity pool** (`auth.users`), as today. Anonymous guests are created per origin automatically: a separate
  `localStorage` per host means a visitor to two tenants gets two guest identities without any code.
- **Personas**: platform operator (us), tenant staff (`owner`, `admin`, `designer`/`sales`), tenant customers
  (guests or accounts). `tenant_members(tenant_id, user_id, role)` holds staff only. Customers need no membership:
  their rows carry `tenant_id`.
- A person with an account at two tenants is one user with designs in two tenants. If a tenant contractually needs
  its customers isolated as identities (separate passwords), that is the dedicated-project tier, not a schema change.

### 6.3 Isolation rules (database)

The key simplification: **staff never read `design_sessions`**. They read *submissions*.

| Data | Written by | Read by | Rule |
|---|---|---|---|
| `design_sessions` (+ `tenant_id`) | The owner from the browser, as today | The owner. A public session is readable only where `tenant_id` matches the requesting host. | `tenant_id` is set on insert from a trigger that checks the tenant exists and is active. A spoofed tenant only mislabels the user's own private row, which grants nothing. The public-read filter is applied in the repository query and in a narrow RPC (`open_shared_session(id, tenant)`) instead of the open `session_read` policy (migration line 60). |
| `quote_requests` | **Only the Worker** (service role), with the tenant resolved from the host | Members of that tenant, and the submitting user | RLS: `exists (select 1 from tenant_members m where m.user_id = auth.uid() and m.tenant_id = quote_requests.tenant_id)`. No client inserts, so no forged submissions into another tenant's inbox. |
| `tenant_profiles`, `tenant_domains`, `tenant_assets` | Tenant admins (through admin RPCs), us | Admins of that tenant. Published profiles are served by the Worker. | Membership role checks. Every change goes into `tenant_audit`. |
| `analytics_events` (+ `tenant_id`) | Worker ingest (`/api/analytics`), tenant from host | Tenant views (security invoker, membership filtered). Platform views for us. | The tenant comes from the server, never from the event body. |
| Credits and payments | Unchanged for tenant zero | — | Credits are off for tenants unless the plan says so. AI images on tenant hosts charge `tenant_usage` (a monthly quota) instead of user credits. |
| Storage `tenant-assets/{tenant_id}/…` | Tenant admins | Public read | Raster images only (no SVG uploads: script risk), size limits, content-type checks. Textures resized server-side. |

### 6.4 Auth limits to plan for

- Redirect URLs: wildcard subdomains work in Supabase's allow list. Each custom domain must be added through the
  management API when it is verified.
- Email: templates and SMTP are per project. Branded emails need the Send Email auth hook, rendering per tenant from
  the redirect URL.
- Google sign-in shows the project's OAuth client (FurniDraw). Accept that, keep Google off for tenants, or use the
  dedicated-project tier.
- Captcha (`auth-captcha.ts`, Turnstile): the site key's allowed hostnames must include tenant domains.

---

## 7. Database model (sketch)

```sql
create table public.tenants (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{2,40}$'),
  name text not null,
  status text not null default 'active' check (status in ('active','suspended','closed')),
  plan text not null default 'pilot',
  published_profile uuid,                               -- fk to tenant_profiles.id, set on publish
  created_at timestamptz not null default now()
);
insert into public.tenants (id, name) values ('furnidraw', 'FurniDraw');   -- tenant zero

create table public.tenant_domains (
  host text primary key,                                -- lowercase, no port
  tenant_id text not null references public.tenants(id),
  kind text not null check (kind in ('subdomain','custom')),
  verified_at timestamptz,                              -- custom domains serve only once verified
  primary_host boolean not null default false
);

create table public.tenant_members (
  tenant_id text not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','designer','sales')),
  primary key (tenant_id, user_id)
);

create table public.tenant_profiles (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references public.tenants(id) on delete cascade,
  version integer not null,
  schema_version integer not null,
  document jsonb not null check (octet_length(document::text) <= 1048576),
  status text not null check (status in ('draft','certified','published','retired')),
  certification jsonb,                                  -- findings and platform build that certified it
  checksum text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (tenant_id, version)
);

create table public.quote_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references public.tenants(id),
  session_id text references public.design_sessions(id) on delete set null,
  requester_id uuid references auth.users(id) on delete set null,
  design jsonb not null,                                -- immutable snapshot
  profile_id uuid not null references public.tenant_profiles(id),
  quote jsonb,                                          -- the engine quote at submission
  contact jsonb not null,                               -- only the fields the profile asks for
  status text not null default 'new' check (status in ('new','in_review','quoted','won','lost','spam')),
  created_at timestamptz not null default now()
);

create table public.tenant_usage (tenant_id text, period date, feature text, used integer, primary key (tenant_id, period, feature));
create table public.tenant_audit (id bigserial primary key, tenant_id text, actor uuid, action text, detail jsonb, at timestamptz default now());
create table public.integration_endpoints (id uuid primary key, tenant_id text, url text, secret_id uuid /* Vault */, events text[], active boolean);
create table public.integration_outbox (id bigserial primary key, tenant_id text, endpoint uuid, event text, payload jsonb,
                                        attempts int default 0, next_at timestamptz, delivered_at timestamptz);

alter table public.design_sessions  add column tenant_id text not null default 'furnidraw' references public.tenants(id);
alter table public.analytics_events add column tenant_id text not null default 'furnidraw';
create index design_sessions_tenant_owner on public.design_sessions(tenant_id, owner_id, updated_at desc);
```

The catalog stays a **document**, not a table per entity. This keeps `supabase-architecture.md`'s rule ("do not
normalize every fitting type into a separate table"), and validation lives in the app codec where the domain types
are. Normalise materials into a `tenant_catalog_items` table only when a tenant brings a supplier feed of thousands
of SKUs that needs search and partial updates.

`account_merge` must keep a guest's designs in their tenant, and merging across tenants keeps each row's
`tenant_id`. Analytics views gain a `tenant_id` dimension. Retention of profiles, quote requests and usage needs a
policy, in the same spirit as `prune_session_revisions`.

---

## 8. Extensibility of construction and manufacturing

### 8.1 Four kinds of variation

| Kind | Example | Mechanism |
|---|---|---|
| Parameter | Stock sheet, kerf, panel thickness options, edge band, plinth height range, install hours | Profile values in certified ranges, read through `construction` on the design (preferred), or from the catalog |
| Strategy selection | Joint system, back fixing, hinge family and variant, drawer runner, handle kinds | `allow` and `default` lists over platform registries |
| Rules | Workshop limits, a country's standard, a hardware maker's limits | Rule packs (`RULE_PACKS`), plus one generic, parameterised `workshop-limits` pack |
| New method | A new connector, a new drawer system, a CNC export | Platform code: one registry entry and its consumers, under the registry tests |

### 8.2 Make joint systems a registry (the main refactor)

Today a joint system is a union, and its behaviour is branched across about 10 files in domain and presentation (§2.2).
Treat it as fittings and hardware are treated: **one entry per joint system** in a `JOINT_SYSTEMS` registry under
`domain/make/`, holding:

- the hardware entries it uses (`CONFIRMAT_ENTRY`, `CAM_ENTRY` + `BOLT_ENTRY`, `DOWEL_ENTRY`);
- its hole pattern per joint (what `make-joints.ts` computes);
- its fixing and verify rules (`make-fixing.ts`, `make-verify.ts`, `bore-clearance.ts` spacing);
- its assembly steps and wording key (`assembly-plan.ts`, `assembly-plan-text.ts`);
- its 3D model key (`viewport/hardware.ts`, `hardware-models.ts`, `make-play-3d.ts`);
- the services it needs (`drill`, `groove`) for builder profiles and quotes.

A `joint-systems.test.ts` then walks every entry through every consumer, as `hardware.test.ts` does. The buildability
test already runs "in all joint systems", so it covers new entries automatically. After this, "a tenant's
construction method" is either a selection among entries or one new entry: no tenant conditional anywhere. Do the
same for back fixings when a third one appears, not before.

### 8.3 Builder profiles, price lists and quotes

- `builderProfiles()` returns the catalog's profiles (platform defaults are today's three). `engine-service.ts:87`,
  `piece-quotes.ts:20` and `inspect.ts:31` read it.
- `PriceList` becomes an object type with today's constants as `PLATFORM_PRICE_LIST`, and
  `quote(model, profile, currency, priceList)`. Add per-decor price overrides (`decorEurM2[decorId]`), per-hardware
  SKU prices, VAT, rounding and display mode.
- Decouple the quote currency from `CreditCurrency`. Quote currencies are the tenant's, and conversion rates are
  dated data.
- The `list-price` mode is a second quote strategy that reads preset prices and adders from the profile. It still
  returns the same `Quote` shape, so the Design check panel, agents and quote requests need no change.

### 8.4 What stays platform-only (for now)

- Carcass deductions and clearances in `carcass.ts` (setbacks, `RAIL_DROP`, reveals) and the planner's constants.
  They feed Auto design, which is hash-locked and golden-tested, and they are computed at import time. Making them
  tenant parameters needs the planner's numerical characterisation first (`architecture.md`). Ask for it only if a
  paying tenant needs it.
- Hardware geometry (cup diameter, boring distance, runner lengths). A different geometry is a new hardware variant,
  which is platform data under `hardware.test.ts`, then selectable by tenants.

### 8.5 Auto design

Tenants can switch it on or off, restrict it to kinds the module allows, and set default demand per preset
(`holds`). Its internal cost heuristic (`wardrobe-planner.js`, `costing.js`) is **not** a price. Rename it in docs and
UI to "relative cost" so it is never shown next to a tenant's quote. Making the planner read the tenant's catalog
(which decors, which fittings) is already possible through its config (`planner-config.js`). Making it read the
tenant's *rules* is the engine's known gap ("The planner does not read the engine yet", `engine.md`) and stays out of
the tenancy project.

### 8.6 Outputs

- Drawings: the title block (`sheet-marks.ts` `SheetSetInfo`) gains company, address and logo from `brand`. The PDF
  producer (`pdf-writer.ts:66`) becomes the tenant name. Release stamps and validation stay platform rules.
- Units: drawings already work in millimetres. The editor's length units already exist (`length-unit-state.ts`). The
  profile sets the default.
- Exports: CSV cut lists, PDF and assembly steps exist (`make-export.ts`, `make-steps-pdf.ts`). New targets (CNC
  formats, ERP CSV layouts) become a small `EXPORT_TARGETS` registry reading `buildModel` (as `engine.md` asks),
  enabled per tenant. A column mapping for CSV is profile data. A new file format is platform code.
- Manufacturing documentation stays English (`languages.md`). Localising it is separate work, and tenants in
  Poland or Germany will ask for it.

---

## 9. Alternatives considered

| Approach | For | Against | Verdict |
|---|---|---|---|
| Fork or separate deployment per tenant | Total isolation, freedom | Drift, N deployments, fixes not shared, contradicts the brief | Reject |
| One codebase, per-tenant build (env at build time) | Very simple for branding, no runtime config | Every change is a deploy, no self-service, N bundles to test | Useful only as a 1-week demo for a first prospect, if at all |
| **Runtime profile, shared schema, `tenant_id` + RLS** | One deployment, configuration-driven, matches the existing Worker and Supabase design, cheap per tenant | Needs careful RLS, plus the catalog seam in the domain | **Recommended** |
| Supabase project per tenant | Strong isolation, per-tenant auth branding, per-tenant region | Migrations × N, auth config × N, client must resolve the project per host, higher cost | Offer later as an enterprise tier. Keep `resolveSupabaseProject` and the repository port so it stays possible. |
| Schema per tenant in one database | Isolation in SQL | PostgREST and RLS tooling assume one schema, migrations × N | Reject |
| Tenant code plugins (sandboxed JS rules or renderers) | Maximum flexibility | Breaks Make's proofs, security review per plugin, test combinatorics, support burden | Reject. Tier 3 platform code instead. |
| Rules or formula DSL for pricing and limits | Flexible without deploys | A language to design, secure, version and explain | Reject for now. Parametric packs and pricing modes cover the known cases. |
| Explicit catalog parameter in all domain code | Purest DI, safe everywhere | About 80 files, much of it checked JS, test churn across goldens | Use on the server and in new strict modules only (§4.2) |

---

## 10. Required refactoring and affected modules

Effort is rough, for one engineer who knows the code: S up to a week, M one to three weeks, L more than three
weeks. All of it is behaviour-preserving under tenant zero, except where marked.

| # | Change | Modules | Effort | Guard |
|---|---|---|---|---|
| 1 | `TenantProfile` schema, `PLATFORM_DEFAULTS` generated from registries, `resolveCatalog` (merge, narrow, validate) | new `src/domain/catalog/`, codec beside `infrastructure/serialization/` | M | Unit tests on merge semantics. Defaults equal today's registries. |
| 2 | Installable catalog behind existing lookups | `decor-catalog.ts`, `hardware-registry.ts`, `fittings.ts` (lookups only), `piece-presets.ts`, `furniture.ts`, `furniture-taxonomy.ts`, `handles.ts`, `builder-profiles.ts`, `price-list.ts`, `stock-sheet.ts`; install in `src/app/editor.ts` and `planner-worker.ts` | M | Golden, baseline and buildability unchanged |
| 3 | Lazy derivations that a tenant can affect | `contextual-actions.js` (toolbar from module and features), `decorCatalog`, `HANDLES`, `PIECE_PRESET_IDS` users | S | `scripts/check-contextual-toolbar.cjs` |
| 4 | Feature flags | `mountEditor` options (`features`), `contextual-actions.js`, menus, `furniture-catalog.ts`, agent API (`src/app/agent-api.ts`) | M | Playwright smoke per fixture tenant |
| 5 | Catalog-aware codec, `catalog` pin in projects, retired items | `project-codec.ts`, `materials-schema.ts`, `editor-mapper.ts`, `design-spec-codec.ts`, `design_sessions` envelope | M | Old documents load. Round-trip tests. |
| 6 | Price list object, quote currency and VAT, per-decor and per-SKU prices | `price-list.ts`, `quote.ts`, `inspect.ts`, `engine-service.ts`, `piece-quotes.ts`, `presentation/insight` | M | `engine.test.ts` under tenant zero unchanged |
| 7 | Joint-system registry | `make-construction.ts`, `make-joints.ts`, `make-fixing.ts`, `make-verify.ts`, `bore-clearance.ts`, `assembly-plan.ts`, `make-commands.ts`, `viewport/hardware.ts`, `hardware-models.ts`, `make-play-3d.ts`, `assembly-plan-text.ts` | L | Buildability and assembly-plan tests unchanged. New `joint-systems.test.ts`. |
| 8 | Workshop-limits rule pack (parameterised) | `engine/rules/`, `RULE_PACKS` from catalog | S | `engine.test.ts` |
| 9 | Kitchen panel stock through `wardrobePanelThickness`, not `PANEL` (only if tenants need kitchen thickness) | `carcass.ts` and the kitchen-conditional sites | M | Behaviour change: kitchen goldens re-recorded with explanation |
| 10 | Brand tokens: replace hard-coded hex in `decor-picker.css`, `studio-2d.css`, `editor.css` with tokens. Set tokens on the mount host. | `presentation/editor/*.css`, `mount-editor.ts` | M | `editor.css` baseline hash refreshed with reason. Visual check. |
| 11 | Copy overlay and brand name placeholders | `presentation/i18n/`, literals in editor, make and drawings | S | i18n parity tests |
| 12 | Drawings title block and PDF metadata | `sheet-marks.ts`, `drawings-viewer.ts`, `pdf-writer.ts`, `make-steps-pdf.ts` | S | Drawing release tests |
| 13 | Worker: host resolution, KV cache, HTML injection, per-tenant headers, manifest, robots, llms, marketing on tenant zero only | `src/app/worker.ts`, `api-router.ts`, `infrastructure/http/security-headers.ts`, `wrangler.jsonc`, `public/_headers` | M | `cloudflare-production.test.ts` |
| 14 | Database: tenants, domains, members, profiles, quote requests, usage, audit, outbox. `tenant_id` on sessions and analytics. Shared-session RPC. | `supabase/migrations`, `supabase/tests` (new `tenant_isolation.sql`) | M | SQL tests for every cross-tenant path |
| 15 | Session bootstrap and repositories: tenant on insert, shared-link checks | `src/app/session-bootstrap.ts`, `design-link.ts`, `infrastructure/supabase/project-repository.ts` | S | `automatic-session.test.ts` |
| 16 | Quote request journey | new `application/quotes/`, `presentation/quotes/`, Worker endpoint, email, outbox | M | End to end on a fixture tenant |
| 17 | AI images on tenant hosts: tenant quota instead of credits. Server prompt reads an explicit catalog. | `infrastructure/gemini/*`, `infrastructure/credits/image-charge.ts`, `api-router.ts` | S | `ai-design-images.test.ts` |
| 18 | Analytics `tenant_id` from the server, tenant views | `infrastructure/analytics/*`, migrations | S | `analytics.test.ts` |
| 19 | Internal tooling: validate, diff, certify, publish profiles | `scripts/tenant-profile.mjs` | S | CI runs it on fixture and published profiles |
| 20 | Tenant admin UI (phase 3) | new `presentation/admin/`, admin RPCs | L | Role tests, audit log |

---

## 11. Incremental roadmap

Each phase ships something usable and keeps tenant zero byte-identical where it should.

**Phase 0: seam and tenant zero (2–3 weeks).** Items 1–3. Exit: the public app runs on an installed
`PLATFORM_DEFAULTS` catalog. `npm run check`, goldens, baseline hashes and buildability are unchanged. No database
change yet. Decide the open questions in §14.

**Phase 1: pilot MVP, "branded catalog with a quote button" (5–8 weeks).** Items 4–6, 8, 10–15 (subdomains only),
16–19. One or two pilot tenants on subdomains. Profiles are edited by us with `scripts/tenant-profile`, stored in the
DB, and certified in CI. Exit: a pilot's customers design with the pilot's decors, presets and prices, and send quote
requests that arrive in the pilot's inbox. RLS tests prove no cross-tenant read.

**Phase 2: construction profiles (4–6 weeks).** Item 7 (joint registry), item 9 if needed, tenant builder profiles,
stock and thickness options, hardware SKU mapping, size narrowing, certification gating publication. Exit: a
workshop tenant gets drawings, cut lists and Make steps in its own construction, with its own prices.

**Phase 3: self-service (6–10 weeks).** Item 20: members and roles, profile drafts with preview
(`?profile=draft` on the tenant host for members only), asset upload, publish with certification, quote inbox,
tenant analytics views, audit log.

**Phase 4: reach and integrations.** Custom domains (Cloudflare for SaaS), embed script on top of `mountEditor`,
outbound webhooks with signed payloads, CSV/ERP and CNC export targets, branded auth emails, tenant billing.

**Phase 5: only on demand.** Dedicated Supabase project tier, list-price mode if not done earlier, ordering and
payments to tenants (Stripe Connect), localised manufacturing documents, planner re-characterisation for tenant
carcass parameters.

---

## 12. Risks, security and testing

### 12.1 Migration risks

| Risk | Mitigation |
|---|---|
| The seam changes golden output or planner behaviour | Tenant zero is generated from the registries. Goldens and baseline hashes are the gate. Seam commits are pure moves, separate from behaviour changes (`CLAUDE.md`). |
| Old projects stop loading | The catalog pin is optional and absent means tenant zero. Codec round-trip tests over the existing fixtures. Retirement instead of deletion. |
| A platform release breaks a published tenant profile | CI validates and certifies **every published profile** (exported nightly into a CI fixture set) on every platform change. A failure blocks the release, not the tenant. |
| 3D view and drawings disagree under a tenant parameter | Tenant parameters that change geometry go through the design (`construction`) into Make, never through constants the renderer reads separately (§2.3.4). |
| Configuration combinatorics | Narrowing-only semantics, three fixture tenants (minimal, maximal, a different locale/currency/units), certification over each profile's own matrix. |
| Bundle size grows with tenant data | Platform data is shared. Tenant data arrives as JSON and textures from storage, loaded on demand. |
| Performance of lookups through an installed catalog | Lookups are by id in frozen maps built once. Cheaper than today's `find` over arrays. |
| Scope creep into ordering and ERP | Phase 4–5 items stay out until a paying tenant asks, as `product-strategy.md` already requires ("no capability ships without a feature that proves it"). |

### 12.2 Security

- **Tenant from the server, never the client** for anything privileged: quote requests, usage, analytics, admin.
  The browser's tenant only labels its owner's own rows.
- **RLS tests** in `supabase/tests/tenant_isolation.sql`: a member of A cannot read B's quote requests, profiles,
  assets or analytics. A customer cannot read another customer's quote. A shared public session of A is not served
  on B's host through the RPC.
- **No tenant HTML, CSS or script.** Tokens are validated colour values. Copy is plain text (i18n already rejects
  HTML). Logos are raster only (SVG can carry script).
- **Custom domains**: TXT verification, periodic re-verification, and removal of dangling hosts.
- **Webhooks**: HTTPS only, block private and link-local ranges (SSRF), signed payloads, secrets in Supabase Vault,
  retries through the outbox with backoff.
- **Per-tenant limits**: API rate limits and AI quotas per tenant as well as per IP (`AI_RATE_LIMITER` exists), so one
  tenant's traffic cannot exhaust another's.
- **Admin actions** need recent authentication and are audited. Profile publishing is a privileged RPC.
- **CSP per tenant**: only `frame-ancestors` and asset hosts vary. Everything else stays the platform policy.
- **Data protection**: the tenant is controller for its customers' data and we are processor. We need a DPA, export
  and deletion per tenant, and a retention policy for quote requests and contact fields.

### 12.3 Testing strategy

- **Equivalence**: all existing tests run under tenant zero and must not change (`golden.test.ts`, baseline hashes,
  `buildability.test.ts`, `credits.test.ts`).
- **Profile unit tests**: schema, merge and narrowing semantics, reference integrity, migrations of
  `profile.schemaVersion`.
- **Certification as tests**: the buildability harness parameterised by catalog, run over fixture tenants and all
  published profiles.
- **Registry test for joint systems** (phase 2), walking each entry through every consumer.
- **SQL isolation tests** as above.
- **Browser smoke per fixture tenant**, using a `Host` header against the Worker in Vite (`api-router.ts` already
  serves both): branding applied, disabled tools absent, quote request round trip.
- **Architecture rule**: `check-architecture.mjs` fails on tenant ids or `tenant ===`-style comparisons anywhere in
  `src/`. This prevents the spread that `product === 'kitchen'` shows (§2.3.5).

---

## 13. MVP versus long-term platform

| Capability | MVP (phases 0–1) | Long term |
|---|---|---|
| Tenant resolution | Subdomains, Worker + KV | Custom domains, embed script, iframe allow-list |
| Branding | Name, logo, colour tokens, copy overlay, default language, units | Per-channel variants, branded auth emails, Google sign-in per tenant (dedicated tier) |
| Furniture | Kinds on/off, presets allow and add, size narrowing | Tenant templates marketplace |
| Materials | Decor allow-list, tenant decors with textures, zone defaults | Supplier feeds, stock availability, lead times |
| Hardware | Platform defaults, price overrides | SKU mapping per role, supplier catalogues, new variants as platform data |
| Construction | Platform defaults, stock sheet and kerf | Joint registry, tenant builder profiles, thickness options, certified parameters |
| Manufacturing rules | Platform packs on/off | Parameterised workshop-limits pack, country packs |
| Pricing | Cost-plus with the tenant's price list, VAT, rounding, hide prices | List-price mode, size bands, discounts per channel |
| Journeys | Request a quote (email + stored inbox) | Quote follow-up, orders, payments to tenant, appointments |
| Outputs | Branded drawings, PDF, CSV cut list | CNC and ERP targets, localised manufacturing documents |
| Integrations | — | Signed outbound webhooks, CRM/ERP connectors |
| Administration | Internal script, profiles in DB, CI certification | Self-service admin, preview, roles, audit, analytics |
| Data | `tenant_id` on sessions and analytics, quote requests, RLS tests | Usage billing, dedicated-project tier, per-tenant region |

---

## 14. Decisions needed before Phase 1

1. **Who uses a tenant's site**: its staff (a sales tool in the showroom), its customers (a public configurator),
   or both? This decides whether accounts, Share and Auto design are on by default.
2. **Billing model for tenants** (subscription, per seat, per quote request) and whether credits and AI images are
   resold, included or off.
3. **Identity isolation**: is one FurniDraw identity across tenants acceptable to pilot tenants, or do they need
   their own user pool (dedicated-project tier)?
4. **Embedding vs own domain** for the first pilots. This decides whether the embed headers or Cloudflare for SaaS
   come first.
5. **Pilot profile**: which first tenant, and which of its needs fall in tier 3 (platform code)? The roadmap's phase 2
   order should follow that tenant.
6. **Data ownership**: confirm controller and processor roles and retention periods for customers' contact details.
