# FurniDraw for makers: foundational work plan

Written 2026-12-07. It builds on [multi-tenant-investigation.md](multi-tenant-investigation.md) (the technical design
for tenancy) and [multi-tenant-tasks.md](multi-tenant-tasks.md) (tasks T01–T40). This document adds the frameworks the
product needs beyond tenancy, and gives **one master order** for all of the work (§5).

---

## 1. Where the product is going

**The paying customer is the maker**: joinery workshops, kitchen, wardrobe and interior studios, and small furniture
manufacturers. Homeowners are the makers' clients. An inbound request from a Belgian woodwork company (kitchens,
laundry rooms, dressings) asked for exactly this: *our construction details, our materials and accessories, in an
editor our clients can use.*

FurniDraw is unusual in having both halves of that:
- **Something a homeowner can use**: Sketch, Auto design, rooms and the 3D experience.
- **Manufacturing truth**: Make, joints and drilling, cut layout, drawings that fail closed, a quote from the
  cutting list.

Professional cabinet software produces production data but is not for consumers. Consumer planners produce nothing a
workshop can build from. **The product is the bridge: a client designs, and the maker receives a buildable, priced,
drawn job in their own construction.**

Every maker gets one pipeline, set up once from a **workshop profile** (their construction, boards, hardware and
prices):

```mermaid
flowchart LR
  C["Client mode<br/>maker's branded configurator<br/>(site, subdomain, showroom)"] -->|"design + request"| P["Pro mode<br/>maker's staff refine, re-quote,<br/>send back, client approves"]
  P --> O["Production<br/>cut lists, drawings, hardware orders,<br/>assembly steps, CNC/ERP exports"]
  Pub["furnidraw.com (tenant zero)<br/>homeowners design"] -->|"have it built near you"| M["Marketplace<br/>matched makers receive leads"]
  M --> P
  L[("Platform supplier libraries<br/>boards · hardware · joint systems")] --> C & P & O
```

**Two revenue lines on one engine**: maker subscriptions (configurator, pro workspace, production outputs) and lead
fees from the public site. Credits remain for tenant zero.

**What scales and what doesn't.** The code scales if every maker is configuration over shared, certified platform
capabilities. Onboarding scales only if most of a maker's profile is *picked*, not typed: from platform-maintained
supplier libraries and maker templates. Each library and capability added for one maker makes the next one cheaper.
That is the moat. It is also why customer-specific code is never acceptable.

### Principles (in addition to the rules in multi-tenant-tasks.md)

1. **Platform capabilities, tenant configuration.** A new construction method, kind, appliance or export is platform
   code with its registry and tests, available to every maker. Makers select and set parameters.
2. **One source of truth per concern.** Geometry from Make and `buildModel`. Money from one money module. Text from one
   message framework. Events from one event registry. Configuration from one versioned-document framework.
3. **Data out of the bundle.** Libraries, textures and tenant data load at runtime and on demand. The JavaScript bundle
   carries code and tenant zero's minimum.
4. **Headless first.** Everything that produces a result (model, checks, quotes, documents, exports) runs without the
   DOM, in the browser, a Worker or a test, with the same output.
5. **Ratchets, not rewrites.** Each framework comes with an architecture rule that new code must follow, and a ratchet
   for old code that may only improve (as `scripts/architecture-baseline.json` does today).

---

## 2. What exists and what is missing

| Need | What exists | Missing |
|---|---|---|
| Per-maker configuration | Registries, furniture modules, builder profiles, rule packs, price list shape (§2.1 of the investigation) | Tenancy (T01–T40) |
| Client vs pro use | Optional ports in `mountEditor` | Audiences, roles, one permission policy |
| Localised documents | i18n for the UI (`presentation/i18n`, 7 languages, DOM text adapter) | Domain text is English sentences: `EngineFinding.title` and `why`, manufacturing findings, assembly steps, drawing labels and tables (about 47 domain files). Drawings, Make and PDFs are English only. No Dutch. |
| Money | `price-list.ts` in euro, `perEuro` from the credits' rates, `CreditCurrency` | A money type, tax rules, dated rates, quote documents |
| Supplier catalogues | Decors compiled into code (`materials/decor-*.ts`, 30 MB textures in `public/`), hardware registry with variants, a harvest-and-build pipeline for wall paints (`scripts/paints/`) | Libraries as versioned data loaded at runtime, supplier SKUs separate from hardware geometry, an import pipeline per supplier |
| Kinds of furniture | Wardrobe and kitchen modules, piece presets, piece model with capabilities (`pieces/piece-model.ts`) | Laundry and utility, bathroom vanities, media walls. Kitchen runs do not turn corners. No worktop cut-outs. Design spec and agent API build wardrobes only. |
| Construction strategies | Joints and backs per piece. Hinge and runner variants. | Joint systems as a registry (T13). Drawer systems: one knock-down box on bottom-mounted runners only (`docs/drawer-assembly.md`). Edge banding is not deducted in the cutting list. Top, base and plinth construction are fixed. |
| Production outputs | Drawings, PDF writer, Make CSV and steps PDF, all DOM-free (`presentation/drawings/pdf-writer.ts`, `sheet-marks.ts`, `make-export.ts` use no DOM) | Outputs live in `presentation/`, so the Worker cannot produce them. No export registry, CSV mappings, part labels, DXF or CNC. |
| Design lifecycle | Autosave with revisions (`design_sessions`, `session_revisions`, latest 20 plus daily), undo history in memory (`application/history`) | Status (draft → submitted → quoted → approved → ordered), named versions, comments, approval, client–maker access, an operation log |
| Server runtime and jobs | Worker with `/api/*`, a 15-minute cron (`sweepCredits`) | Headless engine in the Worker, a job queue for heavy work (documents, certification, imports, emails, webhooks) |
| Events and notifications | Analytics event registry (`domain/analytics/analytics-events.ts`), `ProductEvents` port wired to `NO_EVENTS` | Domain events, an outbox, email and in-app notifications, webhooks |
| Administration | — | Schema-driven configuration UI with draft, preview, certify, publish for every versioned document |
| Operations | Logs, IP rate limits, security headers, RLS tests | Per-tenant metering, quotas, rollout flags, backups and restore per tenant, staging |
| Marketplace | — | Maker directory, matching a design to makers who can build it, translating a design between catalogues, lead routing |
| API | Agent API, WebMCP, design spec (wardrobes), `#spec=` links | Tenant-scoped API keys, REST for designs and quotes, an embed SDK |

---

## 3. Frameworks

Each framework lists its tasks. Tasks follow the same format and rules as
[multi-tenant-tasks.md](multi-tenant-tasks.md): one pull request each, **tenant zero unchanged** unless marked
*behaviour change*, tests in proportion. IDs are `F<framework>.<n>`.

### F1 Tenancy and configuration

Covered by T01–T40. Two changes to that list:
- **T07** depends on **F2.1** for audiences (feature flags are evaluated by the permission policy, not on their own).
- **T32**'s profile editor is built on **F12** (schema-driven forms), not hand-built pages.
- **T29** (webhooks) is replaced by **F11.3**, the same webhooks on the event framework.

### F2 Audiences, roles and permissions

**Need.** One design is used by a client (simple configurator), the maker's staff (pro tools), and us (operators).
What each may see and do must be decided in one place, or every feature will grow its own checks.

**Framework.**
- **Audience** of the editor session: `client`, `pro`, `operator`. It comes from the host and the signed-in user's
  membership, never from the URL alone.
- **Capability**: a named action (`make.open`, `drawings.export`, `design.editConstruction`, `quote.send`,
  `design.approve`, `admin.publishProfile`...) in one registry, `src/domain/access/capabilities.ts`.
- **Policy**: `can(capability, { audience, role, plan, features, design })` is a pure function. It answers for
  everything: the toolbar, menus, the command guard, the agent API, Worker endpoints. RLS mirrors it for data.
- A profile sets which capabilities each audience gets, within the plan's entitlements.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F2.1** Capability registry and `can()` policy; toolbar, menus and command guard ask it; replaces ad hoc checks for credits, account, share | M | Every toolbar action and paid gate maps to a capability. A test walks every capability through every place that shows it. Tenant zero unchanged. |
| **F2.2** Audience resolution: client by default; pro for signed-in members of the tenant (after T31); the editor shows its mode and pro users can preview client mode | M | A member sees Make and Drawings, and a client on the same host does not. A forged `?mode=pro` grants nothing. |
| **F2.3** Server enforcement: every Worker endpoint and admin RPC checks the same capability; SQL tests mirror it | S | For each capability, a test shows the endpoint refuses without it. |
| **F2.4** Architecture rule: no feature checks outside `can()` (flags, roles, plans) in presentation and application | S | `check-architecture` fails on a direct `features.` or `role ===` check outside the access module. |

### F3 Messages and localisation of everything the domain says

**Need.** Makers are local. Their clients read findings, prices and instructions in their language, and their
workshop reads drawings and Make steps in theirs. Today the domain writes English sentences (`EngineFinding.title`,
`why`; manufacturing findings; assembly steps; drawing tables). The UI adapter translates only exact English strings
in the DOM, so dynamic sentences and documents stay English (`docs/languages.md`).

**Framework.**
- The domain returns **messages**, not sentences: `{ key: 'finding.shelfSag', params: { mark: 'W1', mm: 4.6, kg: 18 } }`.
  Keys live in one catalogue per area. English is one locale, not the source of truth in code.
- One **formatter** in presentation and outputs turns messages into text with `Intl` (numbers, units, dates, currency)
  and the locale's dictionary. Documents (drawings, PDFs, CSV headers) use the same formatter, so the Worker can
  produce them in any language.
- Locales are data and load on demand. Add `nl` (Dutch) because Belgium, the Netherlands and Flanders are a likely
  first market.
- A tenant's copy overrides (T19) apply to message keys as well as UI strings.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F3.1** Message type, key catalogues, formatter with `Intl` and units; architecture rule: new domain code returns messages; ratchet lists the 47 files with English sentences | M | The formatter renders the same English as today for migrated messages. The rule fails on a new English sentence in `src/domain`. |
| **F3.2** Engine findings and fixes as messages (`engine/rules`, `manufacturing-rules`, `make-verify.ts`) | M | Design check reads identically in English and fully in French and Polish. |
| **F3.3** Make: assembly steps, parts and hardware names, instructions (`make-instructions.ts`, `assembly-plan-text.ts`) as messages | M | Make in French has no English text except product names. |
| **F3.4** Drawings and documents: sheet titles, tables, notes, stamps, cutting and hardware lists, PDF text | L | A full drawing set in French and Polish. The stamp and release rules are unchanged. |
| **F3.5** Dutch locale for the UI and all message catalogues; a locale completeness check in CI | M | Dutch passes key parity. Missing keys fail the check. |

### F4 Money, tax and quotes as documents

**Need.** Makers sell in their currency, with their country's VAT (including reduced rates for some renovation work),
their rounding and their terms. A quote is a business document with a number, a validity and lines, not only a figure
in a panel.

**Framework.**
- `src/domain/money/`: `Money` in minor units with a currency; dated FX rates as data; rounding rules.
- **Tax rules** as data per country: rates and the conditions for reduced rates. The profile chooses which apply and
  how prices show (with or without VAT).
- **Quote document**: number (per-tenant sequence), date, validity, client, lines grouped as in `QuoteGroup`,
  options, totals with tax, terms text, and the design version it was made from. Every pricing mode (cost-plus, list)
  produces it.
- The engine quote stops depending on `CreditCurrency` and `unit-economics.ts`. Credits keep their own.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F4.1** Money type, FX and rounding; the engine quote uses it (T10 builds on it) | M | No floating-point totals in quotes. Tenant zero amounts unchanged to the cent. |
| **F4.2** Tax rules as data; standard and reduced rates per country; price display with or without tax | S | Belgian 21% and a reduced rate, Polish 23% and German 19% cases pass. |
| **F4.3** Quote documents: numbering per tenant, validity, terms, PDF (via F8), stored with the design version | M | A quote document is reproducible from its stored data, after prices change. |

### F5 Supplier libraries

**Need.** Onboarding is where scale is won or lost. A maker should *pick* "Egger boards, Blum hardware, 18 mm with
dowels" and get most of their profile. Today decors are compiled into the code, hardware SKUs are part of the
geometry entries, and textures ship in `public/`.

**Framework.**
- Separate **what a thing is** (platform code) from **what can be bought** (library data):
  - *Hardware type and geometry* stays in `hardware-registry.ts` (a concealed 110° hinge with a 35 mm cup, a
    450 mm full-extension runner). A *library product* (Blum 71B3550, Hettich Sensys 8645i) points at a type and
    variant, with its code, name, supplier, packaging and list price.
  - *Decor identity* (Egger H1318 ST10) is separate from *stock products* (18 mm chipboard, 19 mm MDF, 38 mm
    worktop), as the comment in `decor-catalog.ts` already says.
- A **library** is a versioned data package (`board:egger`, `hardware:blum`, `joints:standard`) with a schema, a
  source, a version and a changelog. Libraries live in the database or as static JSON chunks on the CDN, loaded on
  demand, never in the bundle.
- An **import pipeline** per supplier, as `scripts/paints/` does for wall paints: harvest, normalise, validate,
  build, publish. Textures are processed once (sizes, compression) into storage.
- Profiles **subscribe** to libraries (`materials.libraries: ['board:egger@2026.12']`), allow from them, and
  override prices. Platform updates to a library reach every subscriber at its next certified publish.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F5.1** Library format and schema; loader with caching; the catalog (T02) resolves libraries as a source | M | Tenant zero's decors and hardware load from libraries and are identical to the compiled ones. |
| **F5.2** Move the compiled decor data into board libraries (one per manufacturer) and textures to storage; keep tenant zero offline-safe with a small default set in the bundle | L | Bundle size drops measurably. The Finish panel, renderer, drawings and quotes are unchanged. `check:decors` brought up to date (a known gap in `CLAUDE.md`). |
| **F5.3** Split hardware into types (code) and products (library); move brand and source text into a generic hardware library | M | `hardware.test.ts` still walks every type. Products resolve to types. Make and the hardware list show product codes. |
| **F5.4** Import pipeline framework (`scripts/libraries/`) with one board supplier and one hardware supplier as the first two | M | Re-running an import is idempotent and produces a reviewable diff. |
| **F5.5** Texture pipeline: resize and compress on import, mobile-friendly sizes, served from storage with long cache | M | A phone loads a tenant's Finish panel within the existing loading-state budget (`docs/loading-states.md`). |
| **F5.6** Maker templates: "panel shop", "kitchen studio", "joinery workshop", "retailer" profiles built from libraries | S | Each template certifies (T17). A new tenant from a template needs only brand and prices to go live. |

### F6 Kinds of furniture

**Need.** Makers sell the built-in furniture of a home: kitchens, laundry and utility rooms, dressings, wardrobes,
bathroom vanities, media walls, home offices. Each new kind must be data and a small module, not a project.

**Framework.**
- **Fitted runs**: the kitchen module already has units on a run sharing a worktop and plinth
  (`kitchen-runs.ts`, `kitchen-units.ts`). Generalise it into *run furniture* with categories: kitchen, laundry,
  utility, bathroom vanity, office. Saved data keeps `product: 'kitchen'` for compatibility. The category and room
  come from the taxonomy (`furniture-taxonomy.ts`), and the user-facing name follows the category.
- **Appliances** as a registry of their own: size, service needs (water, drain, power, ventilation), the housing they
  need, and their drawing symbol. Washing machine, tumble dryer and a stacked tower join the oven, fridge and
  dishwasher.
- **Corners and worktop cut-outs**, the two known kitchen gaps, because every kitchen and laundry needs them.
- **Design spec for every kind**, so agents, imports, templates and the marketplace can describe any design
  (`domain/spec/design-spec.ts` builds wardrobes only).
- The target from `product-strategy.md`: a new kind is a module plus data, with its tests, in about two weeks.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F6.1** Appliance registry: move appliance facts out of fittings into entries with services and housings; add washing machine, tumble dryer and a stacked tower | M | Existing kitchen appliances are unchanged in 3D, drawings and Make. A laundry base unit and a stacked tower certify. |
| **F6.2** Run furniture: categories for kitchen, laundry, utility and vanity over the kitchen module; Add sheet, names and taxonomy from the category | M | A laundry room is designed from the Add sheet with laundry wording. Kitchen projects load unchanged. |
| **F6.3** Corner runs: L and U runs with corner units, a worktop that turns, plinth and end panels | L | Corner kitchens certify, draw and quote. `corner-*` tests and buildability pass. |
| **F6.4** Worktop cut-outs for sinks and hobs in the model, drawings and cutting list | M | A cut-out appears in the worktop's part, drawing and machining. |
| **F6.5** Design spec and agent API for kitchens and run furniture | M | A spec builds a kitchen with appliances. `design-spec.test.ts` covers it. |
| **F6.6** Furniture kind checklist and test kit: one test file that walks a new module through Add, sizes, Make, drawings, quotes, certification and spec | S | Adding a test module fails with the missing step named, as `fittings.test.ts` does for fittings. |

### F7 Construction strategies

**Need.** Makers differ most in how they build. The platform must offer the common methods, each certified, and add
new ones as entries rather than branches.

**Framework.** One registry per construction concern, each walked through every consumer by its own test, each
certified by the buildability harness in every combination a profile allows:

| Concern | Today | Registry |
|---|---|---|
| Carcass joints | Union with branches in about 10 files | `JOINT_SYSTEMS` (T13–T14) |
| Back | `nailed` or `grooved` | `BACK_FIXINGS` entries (when a third appears: screwed, inset rebate) |
| Base | 8 cm plinth, or none for wall units | `BASE_SYSTEMS`: plinth, adjustable legs with clip-on plinth, frame, wall-hung |
| Top and sides | Fixed (top between sides) | `CARCASS_LAYOUTS`: top over sides, top between, sides to floor |
| Drawers | Knock-down box on bottom-mounted runners | `DRAWER_SYSTEMS`: bottom-mount, side-mount, undermount with metal sides (the box sides come from the system) |
| Edge banding | Not deducted in the cutting list | `EDGE_RULES`: which edges are banded, with what thickness, deducted from cut sizes |
| Drilling line | System 32 at 37 mm | A parameter of the joint and hardware systems |

| Task | Size | Acceptance criteria |
|---|---|---|
| **F7.1** Generic construction registry kit: a shared shape for entries, the consumer-walk test helper, and certification across combinations (T17 extended) | M | The joint registry (T13) is re-expressed with the kit unchanged in output. |
| **F7.2** Edge banding rules and deduction in the cutting list, cut layout and quotes (*behaviour change*: cut sizes shrink by the banding) | M | Cut sizes deduct banding per edge. Goldens for the cutting list re-recorded with the explanation. Known gap closed. |
| **F7.3** Base systems: legs with clip-on plinth as a second system | M | A kitchen on legs certifies, draws and lists legs and clips. |
| **F7.4** Drawer systems: side-mount and undermount with metal sides, beside today's box | L | Each certifies in every joint system. Make steps, hardware and drilling follow the system. Known gap closed. |
| **F7.5** Carcass layouts: top over sides | M | Wardrobes and units in both layouts certify. Goldens unchanged on the default. |

### F8 Production outputs

**Need.** Production output is what makers pay for once the configurator has brought the client. It must be
produced in the maker's construction and language, on demand or on the server, and fit their workshop's tools.

**Framework.**
- Move the DOM-free document code (`presentation/drawings/` marks, sheet layout, PDF writer; `presentation/make/`
  exports and steps PDF) into an **outputs** layer that the Worker may import. Only viewers stay in presentation.
- `EXPORT_TARGETS` registry: each target reads `buildModel` (never the renderer), declares its format and parameters,
  and is enabled per tenant. First entries: drawing set PDF, cutting list CSV with a column mapping, hardware order
  list per supplier, part labels (PDF for label printers, with part number and a QR code to the part in Make),
  assembly steps PDF, and a job package (ZIP of the above).
- Later entries: DXF per part, and CNC formats agreed with design partners. Each is a platform entry.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F8.1** Outputs layer: move DOM-free document code out of presentation (pure move commits); boundaries allow application and the Worker to use it | M | Byte-identical PDFs and CSVs before and after. `check:boundaries` updated. |
| **F8.2** `EXPORT_TARGETS` registry and test walk; existing exports re-expressed as entries | M | Each target generates headlessly in a test from the golden designs. |
| **F8.3** CSV mappings per tenant (columns, names, units, decimal separator) | S | The `workshop` fixture's mapping produces its layout. |
| **F8.4** Hardware order list per supplier, from library products (F5.3) | S | Quantities match Make's hardware. |
| **F8.5** Part labels with QR codes to the part | M | Every part in the cutting list has one label. The QR opens that part. |
| **F8.6** Job package: one archive of the drawing set, lists, labels and steps for a design version | S | Generated in the Worker for a quote request (T27) within the job time limit. |
| **F8.7** DXF per part, then CNC formats with design partners | L | Defined with partners. Each format is validated by importing it into the partner's software. |

### F9 Design lifecycle and collaboration

**Need.** A client's design becomes a job: submitted, refined by the maker, quoted, approved, ordered, built. Today a
design is an autosaved document with private revisions and a public share link.

**Framework.**
- **Project status**: `draft → submitted → in_review → quoted → approved → ordered → in_production → delivered`, with
  allowed transitions per capability (F2). Status lives on the design row, not in the document.
- **Named versions** on top of `session_revisions`: "Sent to client v2", "Approved". A quote (F4.3) and an approval
  point at a version, never at "latest".
- **Design access**: `design_access(design, user or tenant role, level)` so a client and the maker's staff can work on
  one design without making it public (the reserved `session_follows` table is replaced by this).
- **Comments** pinned to a piece, part or point, with mentions and resolution.
- **Approval**: the client signs off a version and its quote. The snapshot is immutable.
- **Operation log** (`product-strategy.md` §7c) beside snapshots: "what changed between v2 and v3" in a carpenter's
  words (the engine's `scene-diff.ts` already produces this for the open editor).

| Task | Size | Acceptance criteria |
|---|---|---|
| **F9.1** Status and transitions, enforced by capability and in SQL | M | A client cannot move a design to `ordered`. Every transition is audited. |
| **F9.2** Named versions and version history UI | M | Restoring a version creates a new revision. Approved versions cannot be pruned (`prune_session_revisions` respects them). |
| **F9.3** Design access for clients and staff; private collaboration without public links | M | SQL tests: access only through grants or tenant role. The public share keeps working for tenant zero. |
| **F9.4** Comments pinned to pieces and parts, with notifications (F11) | L | Comments survive edits that keep the piece. Removed pieces' comments are kept and marked. |
| **F9.5** Approval: client signs off a version and quote; immutable record | M | The approved version, quote and drawings are reproducible. |
| **F9.6** Change summary between versions from `scene-diff.ts` | S | The summary is shown on each version and in notifications. |

### F10 Headless engine and jobs

**Need.** Certification, documents, imports, emails and webhooks are too heavy or too slow for a request, and some
must run where no browser is open (a quote request's documents, a nightly re-certification).

**Framework.**
- **Headless engine bundle**: `buildModel`, `inspect`, certification and outputs import cleanly into a Worker. Measure
  it against Cloudflare's Worker size limit and split it into its own Worker if needed.
- **Job framework**: a `jobs` table (type, tenant, payload, status, attempts, result) or Cloudflare Queues, with one
  handler per job type registered in one registry, idempotent, retried with backoff, observable. The existing cron
  becomes the scheduler for periodic jobs.
- Results (PDFs, archives) go to private storage with signed links.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F10.1** Headless engine in the Worker: import, size budget, a smoke endpoint for operators | M | `inspect` of a golden design in the Worker matches the browser's output. |
| **F10.2** Job registry, queue, retries, dead letters; the credit sweep and analytics pruning move onto it | M | A failing job retries and lands in dead letters with its error. No job runs twice to completion. |
| **F10.3** Job types: certify profile, generate documents, import library, deliver webhook, send email | M | Each has a test with a fake clock and storage. |
| **F10.4** Private storage for generated files with signed, expiring links | S | Links expire. Another tenant's link is refused. |

### F11 Events, notifications and integrations

**Need.** Many features react to the same moments (a design submitted, a quote sent, a version approved): emails,
in-app notices, webhooks, analytics. Without one framework each feature grows its own plumbing.

**Framework.**
- **Domain events** in one registry, like `analytics-events.ts`: name, version, payload schema. Commands emit them
  through the `ProductEvents` port (today `NO_EVENTS`). Server-side events go to an **outbox** in the same transaction
  as the change.
- **Consumers** subscribe by event: the notifier (email, in-app), webhooks (T29), analytics. Each delivery is a job
  (F10).
- **Notification templates** are messages (F3) rendered per locale and brand.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F11.1** Event registry and outbox; `ProductEvents` wired to it | M | A test walks every event through every consumer it declares. |
| **F11.2** Notifier: email and in-app, templates as messages, per-user preferences | M | A submitted design notifies the maker. A sent quote notifies the client, in their language. |
| **F11.3** Webhooks on the event framework (replaces T29's own outbox) | S | Same acceptance as T29. |

### F12 Versioned documents and configuration UI

**Need.** Profiles, libraries, templates, price lists and plans are all versioned configuration with draft,
validate, certify, publish and roll back. Building each by hand would not scale, and makers need a usable admin.

**Framework.**
- One **versioned document** service: a type registers its schema, validator, certifier and diff, and gets storage,
  drafts, preview tokens, publish, rollback and audit for free.
- A **schema-driven form** renderer: forms for profile sections are generated from the zod schemas with field
  metadata (labels as messages, help, units, pickers for library items), so a new configuration section needs no new
  page.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F12.1** Versioned document service on `tenant_profiles` generalised (profiles first, libraries and templates next) | M | Profiles use it with no change in T21–T32 behaviour. |
| **F12.2** Schema-driven form renderer with library pickers, units and validation messages | L | Every profile section renders from its schema. Adding a field to the schema adds it to the admin. |
| **F12.3** Generic diff and preview for any registered document type | S | The publish screen shows a readable diff for profiles and libraries. |

### F13 Operations at scale

**Need.** Many tenants on one deployment need fair limits, visibility per tenant, safe rollouts and recoverable data.

**Framework.**
- Every log line, metric and job carries `tenant_id`. One dashboard per tenant for us. Metering of what plans count
  (AI images, documents, leads, storage).
- **Platform rollout flags**, separate from tenant features: a platform change can go to chosen tenants first.
- Staging environment with anonymised data. A tenant restore runbook. Per-tenant export and deletion (T30).

| Task | Size | Acceptance criteria |
|---|---|---|
| **F13.1** Tenant id in logs, metrics and errors; usage metering table | S | A tenant's usage over a month is queryable. |
| **F13.2** Rollout flags (platform), with tenant targeting | S | A change enabled for one tenant does not reach others. |
| **F13.3** Staging environment and data anonymisation; documented restore of one tenant | M | A restore drill on staging succeeds and is recorded in `docs/production-setup.md`. |

### F14 Marketplace: homeowners to makers

**Need.** Homeowners on furnidraw.com design things no maker receives today. Makers on the platform want leads. A
lead is only useful if the maker can build the design with their own catalogue and construction.

**Framework.**
- **Maker directory**: service area, kinds, price level, construction capabilities, all from the profile and
  membership.
- **Catalogue translation**: map a design from one catalogue to another (decors by colour and category, hardware by
  type, construction by the maker's defaults) and certify the result. This generalises T08's "editable copy".
- **Matching**: makers whose area and kinds fit and whose translated design certifies. The homeowner sees a
  comparable price from each.
- **Lead routing** with consent, fees per lead (metered by F13), and the maker's inbox (T34).

| Task | Size | Acceptance criteria |
|---|---|---|
| **F14.1** Catalogue translation with a report of every substitution, and certification of the result | L | Golden designs translate to each fixture tenant and certify, or say exactly why not. |
| **F14.2** Maker directory and matching | M | A design in Brussels matches only makers serving Brussels who can build it. |
| **F14.3** "Have it built" journey on tenant zero, consent and lead routing to makers' inboxes | M | A homeowner's request reaches matched makers with their own prices. Consent is recorded. |
| **F14.4** Lead metering and fees | S | Leads are counted per tenant and month. |

### F15 Quality and safety at scale

**Need.** More tenants, libraries and kinds multiply combinations. Guards must grow with them automatically.

**Framework.**
- **Certification in CI** for every fixture and published profile (T17), and for every library version.
- **Visual regression** of the editor and documents per fixture tenant (desktop and phone).
- **Performance budgets**: editor start, Finish panel with tenant textures, Auto design, document generation, on a
  mid-range phone.
- **Architecture ratchets** for each framework: no tenant conditionals (T04), no feature checks outside `can()`
  (F2.4), no English sentences in new domain code (F3.1), no catalogue constants read by the renderer, no export
  outside `EXPORT_TARGETS`.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F15.1** Visual regression per fixture tenant for the editor and a drawing set | M | A deliberate token change is caught. Tenant zero baselines are stable. |
| **F15.2** Performance budgets in CI with a phone profile | M | A regression over budget fails the check. |
| **F15.3** Library certification in CI (every library version against every template) | S | A broken library entry fails with the entry named. |

### F16 Platform API and SDK

**Need.** Makers' websites, CRMs and ERPs, partners and agents need a stable way in.

**Framework.** Tenant-scoped API keys with capabilities (F2). REST for designs, versions, quotes and documents over
the same application services as the editor. The embed SDK (T37) and the agent API become one documented SDK.

| Task | Size | Acceptance criteria |
|---|---|---|
| **F16.1** API keys per tenant with capabilities, rotation and audit | M | A key with read access cannot write. A revoked key is refused immediately. |
| **F16.2** REST endpoints for designs, versions, quotes and documents; OpenAPI description | L | Contract tests pass. Rate limits per key. |
| **F16.3** One SDK: embed, events and the agent API, with versioned docs | M | The `retailer` fixture's site embeds through the SDK and receives events. |

---

## 4. Generalisations at a glance

| From (today) | To (framework) | Task |
|---|---|---|
| Registries as module constants | Catalog resolved per tenant from platform code, libraries and profile | T01–T03, F5.1 |
| Optional ports in `mountEditor` | Capabilities and one `can()` policy | F2 |
| English sentences in the domain | Messages and one formatter for UI and documents | F3 |
| `price-list.ts` constants, `CreditCurrency` | Money, tax rules, price lists, quote documents | T10, F4 |
| Decors and hardware SKUs in code | Hardware types in code, products and decors in versioned libraries | F5 |
| Kitchen module | Run furniture with categories; an appliance registry | F6.1, F6.2 |
| `'confirmat' \| 'cam' \| 'dowel'` branches | Construction registries with a shared kit | T13, F7 |
| Documents in presentation | Headless outputs layer and `EXPORT_TARGETS` | F8 |
| Autosaved document plus public share | Lifecycle, versions, access, comments, approval | F9 |
| A cron sweep | Job registry and queue | F10 |
| `NO_EVENTS`, per-feature plumbing | Event registry, outbox, consumers | F11 |
| Hand-built admin per document | Versioned document service and schema-driven forms | F12 |
| T08's editable copy | Catalogue translation | F14.1 |

---

## 5. Master order

Follow this order. Tasks in the same step may run in parallel on separate branches if their *Depends on* allow it. A
step's exit criterion must hold before the next step starts.

| Step | Tasks | Exit criterion |
|---|---|---|
| **0. Validate (business, in parallel)** | 10–15 discovery calls with makers in 2–3 countries; sign 3–5 paid design partners | Partners' construction, libraries and outputs written down; the pilot order of F6 and F7 chosen from them |
| **1. Seams** | T01, T02, T03, T04, F3.1, F4.1, F8.1, F2.1 | Tenant zero byte-identical; the four new architecture rules in place |
| **2. Configurable editor** | T05, T06, F2.2 (audience stub: client only), T07, T08, F5.1, F5.3, T09, F4.2, T10, T11, T12, T15, T16, T17, F6.6 | Fixture tenants certify and run on one host |
| **3. Brand and language** | T18, T19, T20, F3.2, F3.3, F3.5 | `workshop` fixture fully in its language, brand and units |
| **4. Edge and data** | T21, T22, T23, T24, T25, T26, F13.1, F10.1 | Fixture tenants on their own hosts with isolated data |
| **5. First design partners live** | F10.2, F10.4, F11.1, F11.2, T27, T28, F6.1, F6.2, F5.6, F8.2, F8.3 | Partners' clients design kitchens, laundries and dressings and send requests. Partners receive them with documents. |
| **6. Maker pipeline** | T30, T31, F2.2 (pro), F2.3, F2.4, F9.1, F9.2, F9.3, F9.5, F9.6, F4.3, T34, F11.3, F8.4, F8.5, F8.6, F10.3 | The full loop: submit, refine in pro mode, quote document, client approval, job package |
| **7. Construction breadth** | T13, T14, F7.1, F7.2, F7.3, F7.4, F7.5, F6.3, F6.4, F3.4 | Partners' construction methods all certified, corner kitchens, localised drawings |
| **8. Scale onboarding** | F12.1, F12.2, F12.3, T32, T33, T35, F5.2, F5.4, F5.5, F15.1, F15.2, F15.3, F13.2, F13.3 | A maker onboards themselves from a template with no help from us |
| **9. Reach** | T36, T37, T38, F16.1, F16.3, F6.5, F9.4 | Makers' own domains and sites, comments, SDK |
| **10. Network** | F14.1, F14.2, F14.3, F14.4, F16.2, T39, F8.7 | Homeowners on furnidraw.com are matched to makers who can build their design |
| **11. Sign-off** | T40, extended with step 6's loop and step 10's marketplace | The onboarding scenario passes end to end with no code change and no deploy |

Steps 0–5 are the path to the first paying makers. Steps 6–8 make the product worth keeping and cheap to sell. Steps
9–10 make it a network.

---

## 6. What not to build

- Tenant code, plugins or a rule or pricing language (investigation §9).
- A separate deployment, branch or database per maker, except a future dedicated-project tier for an enterprise
  contract.
- Parametric carcass constants in the hash-locked planner, until a design partner needs it and the planner has been
  re-characterised (investigation §8.4).
- Generic CAD features (free modelling, arbitrary shapes): the product is built-in furniture made of panels, proven
  buildable.
- Ordering and payments to makers (Stripe Connect) until partners ask for them. Quotes and approval come first.
