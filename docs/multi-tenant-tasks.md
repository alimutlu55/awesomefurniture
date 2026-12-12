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
- every **dimension** of how a piece is built is a **parameter** a business sets within proven limits, and the limits
  follow from the hardware and methods it uses;
- every **library** is a **collection** a business narrows, extends with its own items (one by one or by spreadsheet),
  gives defaults and retires from; brand products the platform already holds are picked, not retyped;
- every **construction method** is a **choice among registered methods**;
- its clients design **kitchens, laundry rooms and dressings** with only that business's details;
- every client design is checked as it is drawn, and everything a business offers is certified before it is published;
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
analytics per business; changes to credits and paid features; collaboration, approvals, API, webhooks, CNC exports;
a business's own kitchen clearance standard in the drawings (today NKBA or a 900 mm reference, `view-policy.ts`);
translations of a business's own item names (they show as the business enters them, in every language; the
platform's own names stay translated). Each can be planned separately when a business asks for it.

## First customer (the current milestone)

Decided by the owner on 2026-12-10 (relayed from the owner's product session `session_01AfDXVjEYxEywR31LZUGH9F`,
applied by the orchestrator). The work now aims to win the current customer: a personalised studio with its
construction details, materials and accessories, where its clients design kitchens, laundry rooms and dressings.
**Everything is still built generically.** The customer appears only as data: its profile, its assets and B00's
`real-*.json` fixture, never in code. The milestone's tasks and their order are in "Order of work" under the Overview.
A task marked **Conditional (after the call)** starts only when the owner says so after B00's call with the customer;
a task marked **Deferred** waits for a later milestone. Splits keep the original id for the part in the milestone; each
part left for later takes the next free id.

---

## How everything becomes configurable

Five frameworks carry everything that differs between businesses. Each is a registry in code, read through the
installed catalog, saved in the business profile, edited by a generated admin form and covered by certification.

| What differs between businesses | Framework | A business does | Built in |
|---|---|---|---|
| A number: board, back, front and shelf thickness, plinth or leg height, setbacks, reveals and gaps, rail drop, drilling line, worktop thickness, end panels, unit heights and depths, wall unit height, size limits, stock sheet, kerf, trim | **Parameter registry** | Sets a default and narrows the range | B01, B07, B08–B17 |
| A library: materials and their stock thicknesses, material families, handle and accessory finishes, front styles and profiles, glass, hardware of every type, handles, interior fittings, kitchen unit types, presets, appliances, furniture kinds, categories | **Collection registry** | Chooses what is offered, adds its own items, sets defaults, retires items | B02, B18–B25, B33 |
| A way of building: joint method, back fixing, base (plinth, legs), edge banding, drawer system, carcass layout | **Method registry** | Allows some methods, picks the default | B26–B31 |
| A feature: Auto design, Sketch, Make and assembly, technical drawings, AI images, Studio rooms, the Design check... | **Feature registry** | Turns each one on for its clients, its own staff, or both, within what its agreement includes | B45, B38 |
| Who the studio is: name, logo, accent colour, default length unit and language | **Profile `studio` section** | Fills it in | B03, B35 |

The **admin** (B42) draws its forms and its spreadsheet import from these registries, and **certification** (B59) runs
their combinations, so a parameter, collection or method added later appears in both with no admin or certification
code.

### When a business asks for something

1. **A value or item the frameworks already cover** (19 mm boards, its own oak, its own hinge with its datasheet
   dimensions, legs instead of a plinth): the business enters it in the admin. No code, no deploy.
2. **A number the platform does not yet treat as a parameter**: register it once (`defineParameter`) and read it
   through the piece's construction. Every business can then set it.
3. **A new kind of thing** (another joint method, a hardware type with a new mechanism, a new appliance): add one
   entry to the method or collection registry with its tests. Every business can then choose it.

Never a branch for one business, never a copy of a feature for another.

---

## Decisions

These were settled by reading the code, not assumed. Each task follows them. Paths and lines are as of this plan's
commit.

**D1. Settings are resolved at three stored levels, plus one derived.** Business default → piece → part.
- Piece: kitchen settings are saved per unit (`plinthHeight`, `frontThickness`... on the unit's state, mapped in
  `editor-mapper.ts:46`); wardrobe stock under `construction` (`make-construction.ts`).
- Part: a shelf or divider can already override its thickness (`thicknessMm`, `project-codec.ts:59`,
  `wardrobeItemThickness` in `carcass.ts`).
- Kitchen runs are **not** a stored level: they are worked out from where units stand, and units join a run only when
  their plinth, worktop material and thickness are equal (`kitchen-runs.ts:9`, `:99`, `:113`). "The same for the whole
  run" is a command that writes every unit of the run, never a new stored level.

Each parameter declares the levels it may be set at.

**D2. A piece's construction is resolved once and passed down.** The code reads construction through about 140 lines
naming `PANEL` in 66 files, many in functions that take numbers, not a design (`boardDepth(d, setback, rearFace =
BACK_PANEL)`, `plinthAndBase(thickness, plinthHeight = PLINTH, frontThickness = PANEL)` in `construction-details.ts:35`).
Calling a lookup per use would be slow in the planner and the 3D view, and would force a design into every function.
So `pieceConstruction(design)` returns every resolved value of a piece in one frozen object, built once where work on a
piece starts (a build, a render pass, a plan, a command) and passed down; functions receive that object or the values
they need. It is **not** cached by object identity: editor states are changed in place (`inspector-presenter.js:74`,
`front-actions.ts:44`), so such a cache would serve stale values. It grows out of today's accessors in `carcass.ts`
(`wardrobePanelThickness`, `wardrobeShelfThickness`, `plinthOf`, `backFaceOf`).

**D3. A design keeps the construction it was made with.** Today a new piece saves nothing it did not change:
`constructionOf` (`make-construction.ts`) and the kitchen readers fall back to built-in defaults. On the public app those
defaults change only with a platform change, as today. On a business's studio, the business can change its defaults
at any time, so **a piece created there is stamped with the business's resolved values**, and later default changes
never move existing designs. Since B91 every profile states every value, and the stamp writes a stated default only
where the piece would not already read it. The public app does not stamp, so its saved files stay as they are.

**D4. Board thickness belongs to the material's stock.** Every material has a finished `thicknessMm`
(`decor-types.ts:14`). Fronts and worktops already fall back to it (`kitchenFrontThickness`, `installation-parts.ts:25`;
`worktopThickness`, `configured-materials.ts:80`), but carcass boards use `PANEL` whatever the carcass material says.
Today every material allowed in the carcass zone is 18 mm (`decor-base.ts`, `decor-factory.ts:23`; read from the data,
not run), so the two agree by coincidence. The platform already offers one decor in several thicknesses by deriving
extra materials with their own ids (`-worktop-38`, `-backing-6`, `-backsplash-12`, `-compact-12`,
`decor-catalog.ts:11`). So: a material is offered in one or more **stock thicknesses**; a board's thickness is the
stock chosen for its zone and must be one the material comes in; the thickness parameters choose among those stocks.
Today's derived ids keep loading.

**D5. Limits between settings come from the hardware.** Hardware entries already declare the board thickness they
work with (`boardThicknessMm: { min: 16, max: 25 }` on connectors, `connectors-hardware.ts:20`; nails: max 8 mm, used by
`supportsNailedBack` in `carcass.ts`), and variants carry their geometry (`cup`, `sizesMm`, `projectionMm`, `loadKg`,
`track`: `HardwareVariantSpec`, `hardware-types.ts:284`). A parameter's range for a piece is its platform range
narrowed by every rule of the hardware and methods that piece uses. The editor and the admin show only values that can
be built.

**D6. Each client design is checked live; certification is an early warning.** The engine already evaluates the design
as it is drawn (`engine.refresh` in `editor-runtime.ts:257`; rule packs `manufacturing`, `drilling`, `buildability`,
`engineering` in `rule-packs.ts:13`), the assembly gate blocks a piece that cannot be built (`assembly-gate.ts`), and
drawings fail closed on a critical finding (`drawing-release.ts`). Clients resize and rearrange freely, so no check at
publish can cover every design. The live check is the guarantee and must read the piece's resolved construction (D2).
Certification at publish proves that every offered item works at its defaults and at the ends of its ranges, and says
which combinations it did not try.

**D7. Own hardware carries its own geometry.** A business's hinge or runner is a variant with its datasheet values
(cup diameter and depth, boring distance, lengths, load), checked against its hardware entry's rules, not "the same as
a platform variant". A new mechanism (not new numbers) is a platform entry (step 3 above).

**D8. Brand products are a shared layer.** The platform's hardware is generic: no maker's products are named (only a
reference in a source note, `sliding-hardware.ts:87`). Materials name eight makers (`BoardManufacturer`,
`decor-types.ts:1`). Businesses mostly use the same makers' products. So collections have three layers: **platform**
items, **supplier libraries** (a maker's products, entered once by the platform for every business), and a business's
**own** items. A business picks from the first two and adds only what is truly its own.

**D9. Builder profiles stay quoting scenarios.** `BUILDER_PROFILES` (`engine/catalog/builder-profiles.ts`) carry a
construction, but it is used only to price "build it three ways" (`engine-service.ts:87`); the design's own construction
is what is built and checked. Prices are outside this plan, so a business's construction is **not** a builder profile.
On a business's studio those three-way quotes are hidden, because they would show methods the business does not offer
(B35).

**D10. Saved profiles survive platform changes.** A key stays reserved once a business saves it. Renamed parameter,
collection and slot keys are retained in `formerKeys`. Splits, unit or meaning changes and structural changes use
the profile version chain. Unknown versions are rejected. Profile section keys are permanent.

**D11. Settings and items reach the browser in two parts.** The page receives the business's settings and the ids and
names of its offered items. Item details, pictures and textures load per collection when first needed, so a library of
thousands of materials does not slow the first paint.

**D12. Features are switched in one place, at three layers, for two audiences.** Today a tool appears when its
furniture kind supports it (`autoDesign` and `sketch` on the furniture module, `furniture-module.ts:27`, read by
`toolsOf` in `contextual-actions.js`), and paid uses are counted by credits (`CREDIT_FEATURES`: AI image, technical
drawings, `credit-catalog.ts:42`); nothing switches a feature per business. So:
- a **feature registry** declares each feature once: key, label, help, the features it needs (assembly needs Make), the
  furniture kinds it applies to (still asked from the module, as today), whether it costs the platform money per use,
  and its default for a new business;
- a feature is on for a piece only when all three layers allow it: the **platform** (it exists and applies to this
  kind), the business's **agreement** (set by the operator, never by the business; B62) and the business's **choice**;
- the choice is per **audience**: the business's clients, its own signed-in staff, or both. A workshop can design with
  Make and drawings in-house while its clients only design;
- every surface asks the registry and nothing else: toolbar actions, menus, panels (not mounted when off), keyboard
  shortcuts, deep links and starter links, the agent API, and **the server**, which refuses a feature's endpoint for a
  business that does not have it (today `/api/design-images`, `api-router.ts:32`) and never trusts the page;
- a design keeps everything a switched-off feature made (a sketch, a room): it is kept, shown, and saved back unchanged,
  never stripped.

**Credits are a feature too** (decided 2026-12-07). On a business's studio, paid features work exactly as on the
public app: clients buy credits and spend them, with today's prices, packs and rules. Credits themselves (the wallet,
buying packs, spending) are a feature in the registry, switched per business like any other. The paid features (AI
images, technical drawings) declare `requires: credits`, so a business with credits switched off has no paid features
and nothing on its studio asks a client to pay. The wallet stays per account, as today. Other ways of paying (the
business paying, an allowance) are not planned; when one is, it is another feature, not a change to these.

**D13. Businesses are isolated.** Each business's designs, drafts, members, profiles and files belong to it alone
(decided 2026-12-08). A design is only ever opened under the business it was made with: B38 stores `business_id` on
each design, lists only that business's designs on its host, keeps browser drafts per business and opens a shared link
on its own host only. So no task handles one business's design under another's catalog, and a design file records no
catalog. The database enforces it (B37 for designs; B60 and `business_isolation.sql` for a business's own rows).

---

## Rules for every task

1. **In order; two at a time where they do not touch the same code.** A task starts when everything in its *Depends on*
   is merged. At most two tasks are in progress, and only a pair listed under "Parallel pairs" (below the Order of
   work) runs together (decided by the owner, 2026-12-10: "run things in parallel if possible, if risks sequentially"). Each task is one pull
   request from a branch `claude/biz-<task id>-<short-name>` against **`feature/business-studios`**, which holds both
   the code and the plan. The agent never pushes to `develop`, `main` or `feature/business-studios`. The reviewer
   reviews the pull request, merges it into `feature/business-studios` by fast-forward to the reviewed commit (never a
   branch name that may have moved), marks the task done, and writes the next handoff in `docs/handoffs/`. `develop` and
   `main` do not carry this work until the owner merges the whole feature at once (decided 2026-12-08: `develop` was
   reset to `main`, `ce0c846`, and everything up to `911bcd1` moved to `feature/business-studios`). Door, drawer and
   hinge work made on `develop` is brought into `feature/business-studios` when the owner asks (rebased on 2026-12-09,
   `a120897`). Decided 2026-12-09: `feature/business-studios` replaces the former plan branch
   `claude/furnidraw-multitenant-saas-kchlnn`, which is no longer used (B11 was the last task merged through it and was
   rebased onto `feature/business-studios`). The next task starts from `feature/business-studios`. A task's *Status* in
   the Overview says `Handoff ready`, then `Done`.
2. **The public app must stay the same.** Its version-only profile resolves against today's registries, and each
   parameter keeps its existing fallback. Unless a task says *behaviour change*, these stay
   green **without re-recording**: `tests/architecture/golden.test.ts`, the hashes in
   `tests/fixtures/editor-baseline.json`, `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`. A task
   that must refresh a hash says so and why.
3. **No business-specific code.** Code never names or compares a business (`business === 'acme'`). B06 enforces this.
4. **No new hardcoded construction value or closed list.** A number a woodwork company could choose differently is a
   registered parameter; a list a company could narrow or extend is a registered collection; a way of building is a
   registered method. B06's coverage guard enforces this; a constant that is truly not a company's choice (maths,
   physics, a unit conversion, a proven platform limit, or not a construction choice at all, such as an animation
   timing) is classified as such with a reason.
5. **Registries stay the source.** Never copy registry contents into profiles, fixtures or code. Generate them.
6. **Choose and narrow, never widen.** A business picks values inside the platform's proven range, offers a subset of
   platform and supplier items, adds own items described in a collection's fields, and allows a subset of methods. A
   wider range or a new mechanism is a platform change, made once.
7. **Read construction through the piece.** Domain code reads `pieceConstruction(design)` (D2), never the catalog
   directly, so a saved design keeps its own construction (D3).
8. **Verify, don't assume.** Before changing a reader, read it. Prove equivalence with today's behaviour by test, not
   by argument. When the code disagrees with this plan, follow the code, correct the plan in the same pull request and
   say so.
9. **Moves are separate from behaviour changes** (`CLAUDE.md`, How we work).
10. **Test in proportion.** Run the tests a task names; run `npm run check` where it says so. In cloud sessions run
    Playwright scripts with `/opt/node-tools/node_modules/playwright`.
11. **Docs.** Each task updates `docs/business-studios.md` (created in B01) and adds a row to `CLAUDE.md` "Where a change
    goes" when it creates a new place for changes.
12. **Human steps** (applying migrations, DNS, secrets, talking to businesses) are written into the pull request; the
    task is done when the human confirms them.
13. **Report honestly** what was verified and what was not.
14. **Fit the framework.** Every change goes through the parameter, collection, own-item, slot, feature and method
    frameworks, or extends one of them in one general place the next tasks reuse. No one-off path for one library. Before
    a task starts, the reviewer checks that what it depends on is really in the code and that its plan text is still true
    (`docs/handoffs/ORCHESTRATOR.md`).
15. **Definition of done** (decided by the owner for the First customer milestone, 2026-12-10). A task is done only when:
    - it is registry-first, with no branch on a business or a kind;
    - every entry it adds is admin-ready: label, unit, help, group, own-item fields and slots where they apply;
    - a test-only entry goes through every consumer;
    - its tests run on the `joinery`, `kitchen-studio` and `minimal` fixtures, and the customer appears only as data
      (profile, assets, a `real-*.json` fixture from B00);
    - B06's guards and the ratchets are green, and the public app is unchanged;
    - any split follows a framework seam (a registry, a family, a port), not a file boundary.

**Defaults.** A business's studio lives at `<business>.<BUSINESS_BASE_DOMAIN>` (a Worker variable). Its clients are
guests by default, as on FurniDraw today. One sign-in system for everyone; a business's staff are its members.

**Fixtures** in `tests/fixtures/businesses/`, used by automated tests throughout. The sample profiles exercise each
framework with values other than the public app’s. B00 adds real workshop examples when it resumes. The table is the
target: **each value is added by the task that registers what it sets** (B45 adds the feature switches, B08 the 19 mm
stock, B58 the dowels, and so on). What each fixture holds today is in its README.

| Fixture | What it exercises |
|---|---|
| `joinery.json` | Kitchens, laundry rooms and dressings. 19 mm carcass stock, 8 mm grooved backs, 22 mm fronts, 2 mm reveals, 120 mm legs, own unit heights; own oak and lacquer with textures; own hinge and handle with datasheet geometry (own runner: B30); a supplier library's handles; own washing machine model; own laundry preset; own category names; dowels, legs with a clip-on plinth, 1 mm edge banding on visible edges, side-mount drawer runners, top between the sides |
| `kitchen-studio.json` | Kitchens only. 18 mm stock, 100 mm plinth, narrowed base unit widths; a narrow selection of platform materials and accessories; cam joints only |
| `minimal.json` | Dressings only (B81): sessions start in the walk-in room with a hanging unit, and Add furniture offers the four dressing presets under the Dressings tile. One material, one handle, one value or method wherever a choice exists, to catch anything that assumes more |
| `real-*.json` | From B00: the construction sheets of real businesses, replacing placeholders where they cover the same ground |

---

## Overview

| ID | Task | Part | Depends on | Size | Status |
|---|---|---|---|---|---|
| B00 | Real construction sheets from businesses | 0 Discovery | — | S (human-led) | First customer: the owner's call and intake with the customer. Human-led; no worker runs it. |
| B01 | Parameter registry and piece construction | 1 Frameworks | — | M | Done (in `feature/business-studios`, 2026-12-07) |
| B02 | Collection registry | 1 | B01 | M | Done (in `feature/business-studios`, 2026-12-07) |
| B03 | Business profile generated from the registries | 1 | B01, B02 | M | Done (in `feature/business-studios`, 2026-12-07) |
| B04 | `resolveCatalog` and profile migrations | 1 | B03 | M | Done (in `feature/business-studios`, 2026-12-08) |
| B05 | Install the catalog; stamp new pieces | 1 | B04 | L | Done (in `feature/business-studios`, 2026-12-08). B06 completed the stamping follow-ups. |
| B06 | Guards: no business code, nothing left hardcoded | 1 | B05 | M | Done (in `feature/business-studios`, 2026-12-08) |
| B07 | Limits between settings from the hardware | 1 | B06 | M | Done (in `feature/business-studios`, 2026-12-08) |
| B45 | Feature registry and switches | 1 | B05 | M | Done (in `feature/business-studios`, 2026-12-08) |
| B64 | The business directory test runs in worker containers | 1 | — | S | Done (in `feature/business-studios`, 2026-12-10) |
| B65 | Bring `main` into `feature/business-studios` | 1 | — | M | Done (in `feature/business-studios`, 2026-12-10) |
| B69 | Setting limits are a range or a list, and they bind clients' edits | 1 | B56 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B70 | No silent fallback, 1: saving, the codecs and the app | 1 | B23, B67, B68 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B78 | No silent fallback, 2: the commands and the stamp take the catalog | 1 | B70 | L | Done (in `feature/business-studios`, 2026-12-10) |
| B79 | No silent fallback, 3: the editor's ports, and the rule everywhere | 1 | B78 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B76 | The editor's fields show the business's limit | 1 | B69 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B77 | Choosing a material keeps the business's thickness limit | 1 | B69 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B08 | Board thickness: domain | 2 Every dimension a parameter | B07, B19 | L | Done (in `feature/business-studios`, 2026-12-09) |
| B09 | Board thickness everywhere else: drawings, Make, sketch, commands, studio, viewport, editor | 2 | B08 | L | Done (in `feature/business-studios`, 2026-12-09) |
| B10 | ~~Board thickness: viewport and editor~~ | 2 | — | — | Merged into B09 |
| B11 | Plinth and base height | 2 | B07 | M | Done (in `feature/business-studios`, 2026-12-09) |
| B12 | Backs, setbacks and the groove lip | 2 | B07 | M | Done (in `feature/business-studios`, 2026-12-09) |
| B13 | Fronts: thickness and hinge choice | 2 | B07 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B49 | Fronts: reveals, inner fronts and handle height | 2 | B13 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B14 | Interior: rail drop, hanging depth, cargo frames, kitchen shelves | 2 | B07 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B50 | Fitting size limits from the fitting entries | 2 | B14 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B15 | Unit size limits | 2 | B07 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B51 | Default unit sizes, preset sizes and the wall unit's height | 2 | B15 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B52 | Kitchen worktop overhang, and sinks and hobs on the worktop | 2 | B07 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B54 | Kitchen end panel thickness and vent grille | 2 | B52 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B53 | Storage piece sizes and limits | 2 | B51 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B16 | Stock sheet | 2 | B06 | S | Done (in `feature/business-studios`, 2026-12-10) |
| B17 | Auto design reads the piece's carcass: board thickness and base | 2 | B09, B11 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B55 | Auto design reads the piece's interior | 2 | B17, B12, B14, B50 | M | Conditional (after the call) |
| B56 | Registry finish-off: parameter groups, unique labels, values in the studio's unit | 2 | B16 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B18 | Saved designs that know their catalog | 3 Every list a collection | B06 | M | Done (in `feature/business-studios`, 2026-12-08) |
| B19 | Materials and their stock thicknesses | 3 | B18 | L | Done (in `feature/business-studios`, 2026-12-08) |
| B20 | Front styles: real geometry from their numbers | 3 | B18, B68, B69 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B82 | Own finishes, material families and glass | 3 | B20 | M | Done (in `feature/business-studios`, 2026-12-11) |
| B83 | Sliding-door choices become collections | 3 | B20 | S | Done (in `feature/business-studios`, 2026-12-11) |
| B84 | One own material, several stock thicknesses | 3 | B19 | S | Done (in `feature/business-studios`, 2026-12-11) |
| B21 | Hardware: own hinges and handles | 3 | B18 | L | Done (in `feature/business-studios`, 2026-12-08) |
| B48 | Hardware: the other types | 3 | B21 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B22 | Supplier libraries | 3 | B19, B21 | M | Deferred |
| B23 | Offered fittings, unit types, presets and ready-made sketches | 3 | B18, B24 | L | Done (in `feature/business-studios`, 2026-12-10) |
| B24 | Furniture kinds and categories | 3 | B18 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B25 | Spreadsheet import and export for every collection | 3 | B19, B21 | M | Conditional (after the call) |
| B47 | Appliances collection | 3 | B23 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B57 | Appliance models | 3 | B47 | M | Deferred |
| B63 | Own storage presets | 3 | B23 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B67 | The spec and the agent API take a business's own items | 3 | B21, B23 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B68 | Per-door pickers and item-setting commands keep to the offer | 3 | B19, B21 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B71 | An own item's values are fixed under its id | 3 | B19, B21 | S | Done (in `feature/business-studios`, 2026-12-10) |
| B72 | Saved stocks for drawer bottoms and parts | 3 | B71 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B73 | Own kitchen unit types | 3 | B63 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B74 | Own presets carry a layout | 3 | B63 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B75 | Own presets in Sketch | 3 | B63, B74 | S | Done (in `feature/business-studios`, 2026-12-10) |
| B26 | Method registry kit | 4 Construction methods | B06 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B58 | Joint and back methods: domain | 4 | B26 | L | Conditional (after the call) |
| B27 | Joint methods: editor and 3D | 4 | B58 | M | Conditional (after the call) |
| B28 | Base methods: plinth, legs | 4 | B11, B26, B48 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B85 | Own legs' height range | 4 | B28 | S | Done (in `feature/business-studios`, 2026-12-11) |
| B29 | Edge banding | 4 | B19, B27 | M | Conditional (after the call) |
| B30 | Drawer systems | 4 | B21, B27 | L | Conditional (after the call) |
| B31 | Carcass layout and drilling line | 4 | B27 | M | Conditional (after the call) |
| B32 | The live check reads the piece | 4 | B26, B28, B48 | M | Done (in `feature/business-studios`, 2026-12-11) |
| B59 | Certification sweep and coverage | 4 | B32, B17, B55, B19–B24, B63, B29–B31, B48, B58 | M | Deferred |
| B33 | Washing machine and tumble dryer | 5 Kitchen, laundry, dressing | B23, B24, B47 | M | Done (in `feature/business-studios`, 2026-12-11) |
| B34 | ~~Dressings~~ | 5 | — | — | Merged into B33, then split out as B81 |
| B80 | Laundry presets and the Laundry category | 5 | B33 | M | Done (in `feature/business-studios`, 2026-12-11) |
| B81 | Dressings: the category, presets and the walk-in start | 5 | B23, B24, B74 | M | Done (in `feature/business-studios`, 2026-12-11) |
| B92 | Door openings ready for fitting fronts | 5 | B91 | M | Deferred (moved to `develop`, 2026-12-12: handoff `docs/handoffs/kitchen-units-hang-doors.md` there) |
| B93 | Kitchen units hang doors | 5 | B92 | L | Deferred (moved to `develop`, 2026-12-12: handoff `docs/handoffs/kitchen-units-hang-doors.md` there) |
| B94 | One toolbar for every front, checked in the browser | 5 | B93 | M | Deferred (moved to `develop`, 2026-12-12: handoff `docs/handoffs/kitchen-units-hang-doors.md` there) |
| B35 | The studio by address, from profile files | 6 Many businesses | B05 | L | Done (in `feature/business-studios`, 2026-12-08). Live pilot setup pending. |
| B36 | ~~Studio opens as the business~~ | 6 | — | — | Merged into B35 |
| B66 | The public app is a configured studio: FurniDraw's studio is its profile | 6 | B35, B45, B70, B78, B79 | M | Done (in `feature/business-studios`, 2026-12-11) |
| B88 | What tells FurniDraw from a business is its features | 6 | B66 | M | Done (in `feature/business-studios`, 2026-12-11) |
| B86 | FurniDraw is a directory entry | 6 | B66, B88 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B89 | Every host is served from its entry | 6 | B86 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B87 | No catalog fallback | 6 | B66, B90 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B91 | Every profile is complete | 6 | B87 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B37 | Database: businesses and each design's business | 6 | B35 | M | Done (in `feature/business-studios`, 2026-12-10) |
| B90 | The server enforces features and reads the business's catalog | 6 | B89 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B38 | Designs belong to their business | 6 | B35, B37, B45, B66, B88, B86, B89, B90 | L | Done (in `feature/business-studios`, 2026-12-11) |
| B60 | Database: addresses, members, stored profiles, audit | 6 | B37, B59 | M | Deferred |
| B61 | Directory from the database | 6 | B38, B60 | M | Deferred |
| B46 | ~~The server enforces features per business~~ | 6 | — | — | Merged into B38 |
| B39 | Staff sign-in | 7 Self-service | B38, B60 | M | Conditional (after the call) |
| B62 | Operator page and business admin shell | 7 | B39, B61 | L | Deferred |
| B40 | ~~Business admin: sign-in and members~~ | 7 | — | — | Merged into B39 |
| B41 | Drafts: preview, certify, publish, roll back | 7 | B59, B62 | M | Deferred |
| B42 | Admin generated from the registries | 7 | B41, B25 | L | Deferred |
| B43 | Pictures and textures | 7 | B41 | M | Deferred |
| B44 | Acceptance: two businesses side by side | 8 | all | M | Deferred |

**Milestones.**
- **First customer** (current, decided by the owner for the First customer milestone, 2026-12-10): B00, B17, B56, B24, B23, B65, B64, B67, B68, B69, B76, B77, B70, B78, B79, B63,
  B71, B47, B33, B80, B81, B20, B48, B26, B28, B85, B32, B66, B88, B86, B89, B37, B90, B38, B87, B91, then the pilot with the customer. See "First customer" at the top.
- **M1 Frameworks** (B01–B07, B45): foundation for later tasks. B07 narrows the public editor's thickness ranges.
- **M2 Pilot** (M1 + B18, B19, B21, B35): a real business's studio, from a profile file, on a preview address,
  with its materials and hardware. Show it to the businesses from B00 before the long refactor in Part 2 is finished.
- **M3 Construction** (Parts 2 and 4): every dimension and method configurable.
- **M4 Self-service** (Parts 5–7) and **M5 Acceptance** (B44).

Parts 2, 3 and 4 can run in parallel after M1, as their dependencies allow. Task ids are stable: a task added later
takes the next free number and is listed in the part where it belongs; a task merged into another keeps its row, struck
through, pointing at the task that now holds it.

**Order of work** (decided by the owner for the First customer milestone, 2026-12-10). Each task starts only when its *Depends on* is done. The
loop takes the first task in this list that qualifies (`docs/handoffs/LOOP.md`, step 2b); while one task is in progress,
only a task paired with it below may start beside it.
1. **First customer:** B00 (human-led: the owner's call and intake) and B17 (in progress), then
   B56 → B24 → B23 → B65 → B64 → B67 → B68 → B69 → B76 → B77 → B63 → B71 → B72 → B73 → B74 → B75 → B70 → B78 → B79 → B47 → B33 → B80 → B81 → B84 → B20 → B82 → B83 → B48 → B26 → B28 → B85 → B32 → B66 →
   B88 → B86 → B89 → B90 with B38 (B38 merges after B90) → B87 → B91 (added by the owner, 2026-12-11) → B92 → B93 → B94 (added by the owner, 2026-12-12: kitchen units on the wardrobe door system). (B66 split into B66, B86 and B87, and B88 from B86; B87 after B38; B90 split from B38, B87 after B90; decided by the orchestrator, 2026-12-11.) Then the pilot with the customer. (B20 split into B20, B82, B83 and B84; B84 runs beside B81; decided by
   the orchestrator, 2026-12-11.) (B70 after B63 and B71, so it catches their callers and B71's codec
   change lands first; decided by the orchestrator, 2026-12-10.)
2. **Conditional (after the call):** B55, B58, B27, B29, B30, B31, B25, B39. Started only when the owner says so.
3. **Deferred:** B22, B57, B59, B60, B61, B62, B41, B42, B43, B44.

Done before this order: B45; the pilot code B18 → B19 → B21 → B35; the dimensions B08–B16 and B49–B54.

**Parallel pairs** (decided by the owner, 2026-12-10: "run things in parallel if possible, if risks sequentially"). Two tasks run at the same time only if their pair is listed here; every other task runs
alone. Chosen by the files each touches (checked by the orchestrator at `dc4dfef1`), not only by *Depends on*:
- **B37** with any task: a Supabase migration and `database.types.ts`, no editor code.
- **B65** with B64: B65 is one merge of `main` and nothing else (rule 9); B64's test and Vite config are not on `main`.
- **B64** with B67.
- **B67** with B71: the spec and front problems, against the retirement check. Not with B68: B68's commands take the
  items through `DesignCommandOptions`, which `build-from-spec.ts` fills from B67's `SpecOffer.known` (decided by the
  orchestrator, 2026-12-10).
- **B68** with B63; **B63** with B71; **B69** with B71.
- **B76** with B72: B76 is the editor's fields (`kitchen-construction-fields.ts`, `wardrobe-shelf-thickness.ts`); B72 is
  drawer boxes, drawings and stock selection (decided by the orchestrator, 2026-12-10).
- **B47** with B26; **B33** with B28; **B32** with B66.
- **B88**, **B86** and **B89** run alone, one after the other: each changes the page entry, the directory build or the
  serving the next one reads. B87 runs after B38 (decided by the orchestrator, 2026-12-11; this replaces the B86 with
  B87 pair).
- **B84** with B81: B84 is the materials collection's own-item fields and stocks (`material-collections.ts`,
  `material-stocks.ts`, joinery's materials); B81 is the taxonomy, piece presets, the profile's starting room and
  `minimal.json` (decided by the orchestrator, 2026-12-11).
- **Alone:** B92, B93 and B94 (the door code every piece shares, one after the other), B91 (every profile, every collection and the tests' installs), B73, B74, B75 (each widens the same preset and unit lookups B63 opens), B72 (drawer boxes, the drawings' boards and the stock selection that the board tasks share), B77 (the same stock
  selection as B72), B70, B78 and B79 (the call sites of every layer and most test files), B38 (saving, sharing and the server; needs B66 and B37), B20, B82, B83 and
  B48 (all add collections and own items: the same registries, fixtures and own-item tests), B69 with anything but
  B71 (the parameter forms every later parameter task uses).
- Files nearly every task edits (`CLAUDE.md`, `docs/business-studios.md`, the business fixtures, `scripts/closed-lists.json`,
  `collections.ts`, `parameter-registry.ts`, `editor-runtime.ts`, `mount-editor-bindings.js`): each task only adds its own
  lines there, and never reorders or reformats. When one of a pair merges, the other merges the new base into its branch
  and is reviewed again on what the merge changed.

---

## Part 0: Discovery

### B00 Real construction sheets from businesses

**Size** S, human-led · **Depends on** —

**Handoff** [B00 real construction sheets](handoffs/B00-real-construction-sheets.md).

B00 is the first task of the First customer milestone (decided by the owner for the First customer milestone, 2026-12-10): the owner's call and intake with the
customer. It is human-led; no worker runs it. The agent part (the `real-*.json` fixture and the gap list) follows the
intake. Its answers decide whether the Conditional tasks start.

**Goal.** Test every framework against what real businesses build, not against guesses.

**Do.**
- The owner asks Walnutsgroove and one or two other businesses for their construction sheet: board materials and
  stock thicknesses per part, back and its fixing, joint method, base (plinth or legs, heights), fronts (thickness,
  overlay or inset, reveals), edge banding, drawer system and runner brand, hinges and handles (brands and codes),
  carcass layout, standard unit sizes, appliances they house, and the presets they sell most.
- An agent turns each sheet into `tests/fixtures/businesses/real-<name>.json` (anonymised if the business asks) and a
  short gap list: each value mapped to a parameter, collection or method of this plan, or marked **not covered**.
- Every *not covered* item becomes a change to this plan in the same pull request: a new parameter, item field or
  method, in the task where it belongs.
- **Open question to settle from the sheets: solid wood.** B19 added plywood to the material registry and load checks.
  Record where each workshop uses solid wood. Structural solid wood needs its own plan for grain direction, humidity
  movement, cut lists and load checks. Record front and worktop uses separately and assign any gaps to the relevant tasks.

**Acceptance criteria.**
- [ ] At least one real sheet is turned into a fixture and a gap list.
- [ ] Every gap is placed in a task of this plan, or written down as outside the request with the reason.

---

## Part 1: Frameworks (no visible change)

### B01 Parameter registry and piece construction

**Size** M · **Depends on** —

**Status: done.** Pull request #44, merged into `develop` on 2026-12-07 (`0174406`) and into the plan branch. Built:
`src/domain/construction/` (`parameter-registry.ts`, `parameters.ts`, `piece-construction.ts`, `field-descriptors.ts`),
`domain/kitchen/kitchen-parameters.ts`, `domain/make/board-parameters.ts`,
`infrastructure/serialization/parameter-schema.ts`, `tests/architecture/parameters.test.ts` with its fixtures,
`docs/adding-a-parameter.md`, `docs/business-studios.md`. The *As built* notes below record where it differs from this
section. Follow-ups, assigned: `carcass.ts`'s accessors read the registry and board `appliesTo` asks `isKitchen` (B08);
`docs/business-studios.md` lists four frameworks where the plan has five (B02).

**Goal.** One way to declare any dimension a business may choose, so that the profile, the design, the editor fields,
the admin and certification all follow from one declaration; and one resolved construction per piece (D1, D2). It
generalises `KITCHEN_CONSTRUCTION_LIMITS` (`domain/kitchen/construction-limits.ts`), `SHELF_THICKNESS_MM`
(`make/make-construction.ts`) and `kitchen-construction-fields.ts`.

**Do.**
- `src/domain/construction/parameter-registry.ts`: `defineParameter({ key, unit, platform: { min, max, step }, levels,
  saved, fallback, range, appliesTo, group, label, help })`.
  - `unit` is the unit the value is saved in today (`cm` for kitchen settings, `mm` for board stock); helpers convert to
    and from millimetres.
  - `levels`: where it may be set (`business`, `piece`, `part`), D1.
  - `saved` reads the value where the design saves it **today**; `fallback` is today's value when nothing is saved,
    taken from today's code and never retyped; `range` narrows the platform range for one piece.
  - `appliesTo` says whether the setting exists for a piece; it asks the unit, module or a trait, never a list of kinds.
- `PARAMETERS`; `parameter(key)`; `param(design, key)`; `parameterRange(design, key)`. *As built:* the lookups are made
  by `parameterRegistry(list)` in `parameter-registry.ts` and bound to the platform's list in `parameters.ts` (the entry
  files import `defineParameter`, so the registry file cannot import the list; a test binds its own list the same way).
- `src/domain/construction/piece-construction.ts`: `pieceConstruction(design)` returns every applicable parameter's
  value for the piece in one frozen object, with no identity cache (D2). *As built:* today's accessors in `carcass.ts`
  keep their signatures and do **not** read it yet; nothing outside its test calls `pieceConstruction`. Later tasks
  (B08, B09) move callers one by one.
- Storage does not change: existing settings keep their saved fields. Parameters with no saved field today (from B08 on)
  are saved sparsely in `construction.params`.
- Re-express the ten kitchen construction settings, the wardrobe board stock and the shelf thickness as entries, with
  unchanged behaviour. `kitchen-construction-fields.ts`, `kitchen-construction.ts` and the codec read the entries.
  *As built:* twelve entries (the ten kitchen settings, `carcassThickness`, `shelfThickness`); `endPanelThickness` is
  registered with `field: false` because it is saved and loaded but has no field. Two flags were added to the entry for
  what the saved format does with an older value (`belowMin: 'raise'`, `zeroMeansUnset`); the codec builds each rule with
  `parameterSchema` (`infrastructure/serialization/parameter-schema.ts`). `KITCHEN_CONSTRUCTION_LIMITS`,
  `kitchenConstructionRange`, `SHELF_THICKNESS_MM` and `WARDROBE_STOCK_MAX_MM` are gone; the whole wardrobe's 28 mm
  limit is `carcassThickness`'s `range`, its saved format limit 18–40 mm is the platform range.
- `src/domain/construction/field-descriptors.ts`: the number descriptor only (B02 and B42 add others).
- Add the files to `REGISTRY_FILES` in `scripts/check-architecture.mjs`; start `docs/business-studios.md` and
  `docs/adding-a-parameter.md`.

The detailed handoff is [handoffs/B01-parameter-registry.md](handoffs/B01-parameter-registry.md).

**Acceptance criteria.**
- [ ] `tests/architecture/parameters.test.ts`: every entry is sound; `param`, `parameterRange` and `appliesTo` equal
      today's readers for every kitchen unit type, preset and some wardrobes; saved designs round-trip unchanged.
- [ ] `pieceConstruction` equals the per-key values, is frozen, and reflects a change made in place to the design.
- [ ] A test-only parameter gets a field, a saved value, a range and a place in `pieceConstruction` with no other code.
- [ ] The kitchen Size panel and the panel thickness field behave exactly as before; goldens unchanged;
      `npm run check` passes.

### B02 Collection registry

**Size** M · **Depends on** B01 (it extends `field-descriptors.ts`) · Handoff: `docs/handoffs/B02-collection-registry.md`

**Status: done.** Pull request #45, merged into `develop` on 2026-12-07 (`fb81d46`) and into the plan branch. Built: `src/domain/catalog/` (`collection-registry.ts`, `resolve-collection.ts`,
`collections.ts`), the entries next to their registries (`materials/material-collections.ts`,
`wardrobe/front-collections.ts`, `kitchen/kitchen-collections.ts`, `furniture/furniture-collections.ts`),
`field-descriptors.ts` extended (text, code, choice, colour, asset, `checkField`), `FurnitureModule.newDesign`,
`ACCESSORY_FINISH_CATALOG` in `configured-materials.ts`, `tests/architecture/collections.test.ts` and
`accessory-finishes.test.ts`, `docs/adding-a-collection.md`; `docs/business-studios.md` lists five frameworks. As built,
beyond this section: a collection takes an optional `layerOf` (how an item becomes `supplier:<name>`, used from B22);
`resolveCollection` takes an optional `lookup` that answers choice fields from other collections (B04 supplies it);
`known` holds every platform **and supplier** item, `offered` only the platform layer unless `allow` names a supplier
layer or id; own items are referred to by their full id (`b:<business>:<id>`) in `defaults` and `retired`; the result is
frozen, an own item at its top level only, and the platform's items are the registry's own objects and are left as they are; a number field has no
`optional` flag (the other kinds may). B03's codec calls `checkField`, never restating its rules.

**Goal.** One way to declare any library a business may narrow or extend, with the same operations everywhere:
**allow**, **add own**, **default** per slot, **retire**; and the three layers of D8.

**Do.**
- `src/domain/catalog/collection-registry.ts`: `defineCollection({ key, label, items, idOf, labelOf, pictureOf, slots,
  ownItem })`:
  - `items` reads today's registry (decors, finishes, handles...) and is never a copy; each item keeps the registry's
    own object and gets a `layer`: `platform`, `supplier:<name>` (B22) or `own`;
  - `slots` are where a default applies. Defaults are **per furniture kind** in every slot, because they already differ
    (a new wardrobe is Oak, a new kitchen unit White). A slot's platform default is read from a new piece of that kind
    (`FurnitureModule.newDesign()`, added here), or absent where the slot follows another (backing follows the carcass);
  - `ownItem` (fields as descriptors, `build`, `check`) is declared by the task that builds each library's own items
    (B19 materials, B20 finishes and front profiles, B21 hardware and handles, B23 presets and unit types, B24
    categories), not here.
- `src/domain/catalog/resolve-collection.ts`: `resolveCollection(collection, choice, { business })` applies the four
  operations to one collection and returns **known** items, **offered** items and the default per slot and kind, or
  every problem with its path. B04 calls it per collection.
- Field descriptors gain text, code, choice (another collection's ids, or a fixed list for platform geometry only),
  colour and asset, with one `checkField` that is the only place their rules live (the domain has no zod).
- Register fifteen libraries, behaviour unchanged: materials, handle finishes, accessory finishes, front styles, front
  overlays, handles, hinges, sliding systems, interior fittings, kitchen unit types, kitchen presets, piece presets,
  furniture kinds, furniture categories, rooms.
- Not registered here: the other hardware, because its variants mean three different things (alternatives such as
  hinges; parts of one set such as the cargo mechanism; sizes chosen by the code such as screws and dowels), which B21
  sorts out; glass, which is materials (B20); material families, derived from materials (B20); front reveals, a
  parameter (B49).
- Accessory finishes have names and colours only in presentation (`ACCESSORY_LOOKS`, `handles-panel.ts`), so they move
  to a domain `ACCESSORY_FINISH_CATALOG` first, as a move.
- `docs/adding-a-collection.md`; `docs/business-studios.md` lists five frameworks.

**Acceptance criteria.**
- [ ] `tests/architecture/collections.test.ts` walks every collection: each item has an id, label and layer; each
      slot's platform default is an item the slot accepts and equals what today's creators give a new piece of every
      kind and kitchen unit type.
- [ ] A test-only collection gets allow, own items, defaults and retire with no other code; every failure has a path.
- [ ] No list is copied: the test checks each collection's items are the registry's own objects, in its order.

**Verify.** New test; typecheck, architecture, boundaries; `npm run check` once.

### B03 Business profile generated from the registries

**Size** M · **Depends on** B01, B02 · Handoff: `docs/handoffs/B03-business-profile.md`

**Status: done.** Pull request #46, merged into `develop` on 2026-12-07 (`7a8dacf`) and into the plan branch. Built:
`src/domain/language/app-languages.ts` (`APP_LANGUAGES` moved from presentation, which re-exports it),
`src/domain/catalog/business-profile.ts` (`BusinessProfile`, `STUDIO_FIELDS`, `businessParameters`,
`checkParameterChoice`, `checkCollectionShape`), `src/infrastructure/serialization/business-profile-codec.ts`
(`businessProfileSchema`, `parseBusinessProfile`, `serializeBusinessProfile`, `deserializeBusinessProfile`,
`MAX_BUSINESS_PROFILE_BYTES`), the `business` level on the six parameters, the fixtures `joinery`, `kitchen-studio`
and `minimal` with a README, `tests/architecture/business-profile.test.ts`. As built, beyond this section: the codec
checks choice fields that point at a collection only for shape (`deferCollectionLookup`); B04 supplies the real
lookup. A profile's values are in each parameter's registered unit, so one profile mixes centimetres (kitchen) and
millimetres (boards). Left for later: an empty per-kind object (`defaults: { fronts: {} }`) is accepted, and a `studio`
section without a name is refused at `studio.name` with zod's generic message rather than "is required" (B07, when
the admin shows these messages). The sections were listed by hand in the profile type and the codec; B04 turns them
into a registry before B26 and B45 add theirs.

**Do.**
- `src/domain/catalog/business-profile.ts`: a profile with `schemaVersion: 1` and three optional sections, each
  **derived from a registry**, never hand-listed:
  - `studio`: fields declared in `STUDIO_FIELDS` for the generated admin. A name is required when the section is
    present. Logo (`asset:` reference), accent colour, default length unit (`LENGTH_UNITS`) and default language
    (`APP_LANGUAGES`, moved to the domain) are optional;
  - `parameters`: per parameter with the `business` level, one range (`min`, `max`) and defaults **per furniture kind**
    (`defaults[kind]`), accepted only for kinds whose new piece the parameter applies to (from B15: one of the kind's new
    pieces, `FurnitureModule.newDesigns()`, so a wall-unit parameter takes `defaults.kitchen`);
  - `collections`: per collection key, B02's `CollectionChoice` (`allow`, `own`, `defaults[slot][kind]`, `retired`).
- Sections appear with their registries: B26 adds `methods`, B45 adds `features`. `{ "schemaVersion": 1 }` is a valid
  profile that changes nothing. The profile does not name its business (the directory does, B35, B37).
- **The `business` level.** No parameter had it after B01. Six get it: `plinthHeight`, `frontThickness`,
  `worktopThickness`, `cornerStrip`, `carcassThickness`, `shelfThickness`. Not the end panels (0 means "no panel", so a
  default would panel every unit; B54 splits presence from thickness), not the vent grille (it follows the
  unit's width; B54), not `fridgeSplit` (it follows the fridge; B57).
- `src/infrastructure/serialization/business-profile-codec.ts`: zod, strict, generated from the registries in the style
  of `project-codec.ts`. It checks **shape and field values**: unknown keys, types, platform range and step, plain
  text, `#rrggbb`, `asset:` references, an own item on a collection that takes none, slots and kinds that do not exist.
  Value rules come from `checkField` and the domain section checks. The codec caps JSON at 2 MB in UTF-8 (D11).
  B04 calls `resolveCollection` to match allow entries, check whether a default is offered and look up retired IDs.
- The placeholder fixtures in `tests/fixtures/businesses/` with a README; values for things registered later are added
  by the task that registers them. `minimal` sells dressings since B81: the walk-in start and the four dressing presets.

**Acceptance criteria.**
- [ ] The fixtures parse, resolve and round-trip byte for byte.
- [ ] Unknown keys, HTML, raw URLs, bad colours, a value outside the platform range or off its step, a kind a parameter
      does not apply to and a wrong `schemaVersion` fail, each with the field's path.
- [ ] Registering a test-only parameter or collection makes it valid in a profile with no codec change.

**Verify.** New `business-profile.test.ts`; typecheck, architecture, boundaries; `npm run check` once.

### B04 `resolveCatalog` and profile migrations

**Size** M · **Depends on** B03 · Handoff: `docs/handoffs/B04-resolve-catalog.md`

**Status: done.** Pull request #47, merged into `develop` on 2026-12-08 (`81a7460`) and into the plan branch. Built:
`src/domain/catalog/` (`profile-sections.ts` with the `studio`, `parameters` and `collections` entries,
`parameters-section.ts`, `collections-section.ts`, `resolve-catalog.ts`, `platform-catalog.ts`, `profile-renames.ts`,
`profile-shape.ts`), `domain/construction/former-keys.ts`, `formerKeys` on parameters, collections and slots, `kinds`
on `resolveCollection`, `infrastructure/serialization/business-profile-migrations.ts` and the codec built from the
sections (`PROFILE_SECTION_SCHEMAS`), with `profile-sections.test.ts`, `resolve-catalog.test.ts` and
`business-profile-migrations.test.ts`. As built: the catalog reads `catalog.studio`, `catalog.parameters.get(key)` and
`catalog.collections.get(key)`; a section whose choices are keyed entries gives its schema as `{ checkedEntries }` so one
bad entry does not hide another's problems; the codec reports rename conflicts together with the schema's problems.
Left for B05: the domain accepted any `schemaVersion`, `get` accepted any key at compile time, and the public business
was `platform` here but `furnidraw` in B18 and B35.

**Do.**
- **The profile's sections become a registry first** (`src/domain/catalog/profile-sections.ts`).
  - B03 listed `studio`, `parameters` and `collections` by hand in the profile type and the codec. Each section is now
    an entry with its check, its resolution and its renames; the codec takes one zod schema per section from a map
    typed by the section keys.
  - The profile type and the catalog type are derived from the list. The codec, `resolveCatalog` and the migrations
    loop over it.
  - B26 (`methods`) and B45 (`features`) each add one entry and one schema.
  - `resolveCollection` takes the furniture kinds as an option, as the other checks do.
- `src/domain/catalog/resolve-catalog.ts`: `resolveCatalog(profile, { business })` applies a profile to the platform,
  generically. It returns the catalog or every problem at its full path (`collections.materials.allow[0]`,
  `parameters.plinthHeight.max`, `studio.name`).
  - The business identity comes from the caller and supplies the namespace for own items.
  - Parameters: `checkParameterChoice` for each business parameter; every parameter resolves to its range and
    per-kind defaults.
  - Collections: each goes through B02's `resolveCollection` (allow, own items as `b:<business>:<id>`, defaults per
    slot and kind, retire), whose rules are not repeated.
- **Own items that point at another collection** (choice fields): the catalog supplies the lookup.
  - It answers from the other collection's known items and checks the target slot's acceptance rule if named.
  - Collections resolve in the order their declarations require. A cycle, self-reference or unknown target is a
    registry error. If a target fails to resolve, dependent lookups can still find platform items and requested own IDs.
- **Known** items (everything that resolves, so saved designs keep opening) and **offered** items (what clients pick),
  in every collection.
- **Public catalog.** `platformCatalog()` resolves `{ "schemaVersion": 1 }` on first use and caches it. That profile
  inherits all registry choices. Parameter defaults stay per piece, so `defaultFor(kind)` returns `undefined` when the
  piece should use the registered fallback. A wall unit has no plinth, and front thickness follows the front material.
- **Profile migrations (D10).** `src/infrastructure/serialization/business-profile-migrations.ts`:
  - a chain from each schema version to the next (empty today), run by the codec before its schema;
  - a renamed parameter, collection or slot key declared once on its entry (`formerKeys`) and kept permanently,
    with conflicts reported at the former key's path;
  - a split, a unit change or a change of meaning is a version step.
  `docs/adding-a-parameter.md` and `adding-a-collection.md` explain how to rename a key.

**Acceptance criteria.**
- [ ] A test-only profile section works in the codec, the migrations and the catalog with no edit to any of them;
      B03's tests pass unchanged.
- [ ] Resolving `{ "schemaVersion": 1 }` equals the registries item for item and parameter for parameter.
- [ ] Each fixture resolves; `minimal` offers only what it allows.
- [ ] Widening, an unknown id, a default not offered and an own item that fails its checks each fail with a path.
- [ ] A profile using former parameter, collection and slot keys migrates and resolves like one with current keys.
- [ ] The catalog freezes the objects it creates and leaves registry objects, platform items and the caller's profile
      untouched. Lookups work by key and item ID.

**Verify.** New `profile-sections.test.ts`, `resolve-catalog.test.ts` and `business-profile-migrations.test.ts`.
Run the typecheck, architecture and boundary checks, then `npm run check` once.

### B05 Install the catalog; stamp new pieces

**Size** L · **Depends on** B04 · **Run** `npm run check` · Handoff: `docs/handoffs/B05-install-and-stamp.md`

**Status: done.** Pull request #48, merged into `develop` on 2026-12-08 (`0964b9d`) and into the plan branch.
B06 removed the redundant public-business check and extended parameter stamping to standalone installation parts.
A filler added first follows the same plinth and height defaults as a base unit.

**As built.**
- B04's notes:
  - `resolveCatalog` refuses any version but the current one;
  - `get(key)` takes only registry keys;
  - the public business is `furnidraw` everywhere (`PUBLIC_BUSINESS`).
- `src/domain/catalog/active-catalog.ts`:
  - `installCatalog({ business, profile })` once per runtime: the same one again is a no-op, a different one throws;
  - `activeCatalog()`, which falls back to the public catalog;
  - `installedCatalogSource()` for the workers.
  `src/app/editor.ts` installs the public catalog. The planner worker and the spec worker (which builds the welcome's
  pieces) install the page's catalog from their first message and refuse jobs before it. The spec builder currently
  creates wardrobes, so its worker test verifies the kitchen-studio profile's wardrobe defaults.
- **Business values reach a piece only by being written into it (D3).** `param()` is read only by the kitchen Size
  fields and `pieceConstruction()` by nothing: the model is built from the design's own fields. So `param()` stays
  `saved ?? fallback`, and a business default reaches the model only through stamping.
- **A parameter and a library slot know how they are set.**
  - `assign(design, value)` on every parameter with the `business` level. The piece-level code moves out of the
    commands (the plinth raises the unit; board stock refits with `fitPanelThickness`, moved to the domain).
  - `assign(design, id)` on every slot with a field on the design. A slot without one refuses a business default (the
    hinge, until B21).
- **Stamp.** `stampNewPiece(design)`:
  - writes the explicit slot defaults first, then applicable parameter defaults in registry order. The result reports
    defaults that fall outside the piece's range or that the piece cannot take;
  - applies to new wardrobes and kitchen units. Reset stamps their fresh defaults and keeps the piece's dimensions;
  - copies keep the source's settings. Corner covers, fillers and end panels also keep their neighbour's settings
    where applicable. Standalone fillers and end panels take business finish defaults and applicable parameter defaults;
  - does nothing on the public app.
  A source scan classifies calls to the creation primitives and identifies copies and validation-only calls.
- **Shelf thickness** (*behaviour change*): a saved shelf thickness is dropped only when it equals the piece's own board
  stock, so 18 mm shelves under 19 mm boards save.
- **Lookups are routed in each library's task** (B19–B24), together with its own items and offered pickers, not here.
  B19 covers materials, B20 finishes and front styles, B21 hardware and handles, B23 kitchen units and presets, and
  B24 furniture kinds and taxonomy.

**Acceptance criteria.**
- [ ] Golden, baseline, buildability, assembly-plan and engine tests pass **without re-recording**; on the public app a
      new piece is deep-equal to today's.
- [ ] Under `kitchen-studio`, a new unit is saved with its plinth; a copy keeps its source's; `param()` reads the saved
      value whatever catalog is active.
- [ ] Every business parameter and every settable slot round-trips through `assign`.
- [ ] Every creation point is found by search and classified; each stamping point has a behaviour test.
- [ ] A second, different install throws; the same one twice is a no-op; both workers install before their first job.

**Verify.** `npm run check`; `scripts/check-add-item-flow.cjs`.

### B06 Guards: no business code, nothing left hardcoded

**Size** M · **Depends on** B05 · Handoff: `docs/handoffs/B06-guards.md`

**Status: done.** Pull request #49, merged into `develop` and the plan branch on 2026-12-08 (`7e304a9`). The baseline records 245 identifier-use lines across 81 files, 33 planned constants,
and 77 closed collection lists. The classifier covers 56 exported numbers in 23 files and 127 lists overall
(77 collection entries and 50 platform entries). The measured source counts differ from the handoff for
`PANEL` (140 lines in 60 files), `PLINTH` (20/15), `STOCK` (15/8), `FRONT_REVEALS_MM` (8/4),
`MIN_HANGING_DEPTH` (6/3), and `SYSTEM_LINE` (4/1). These counts include identifier tokens in type expressions
and count each identifier once per line. The exported-number scan also finds `CARGO_MOVIX_SPECS`, an object
of hardware dimensions and numeric fallbacks, and `DEFAULT_BOX`, a frozen numeric object.
The list scan covers registry-derived enums, literal unions, literal format discriminators, and matching domain lists.

The provisional migration assignments are `HANDLE_HEIGHT_MM` to B13 (full-height front hardware; it is in fact the
door handle's height from the floor, and moved to B49 when B13 was split),
`DEFAULT_BOX` to B55 (planner input; B17 was split, 2026-12-10), `FIT_MINUTES` and
`BOARD_MINUTES` to B58 (labour estimates), and `STAND_UP_CLEARANCE` to B31 (carcass assembly).
Each fixed constant and platform list has an individual explanation in the classification files.

**Do.** Extend `scripts/check-architecture.mjs` and `scripts/check-boundaries.mjs`, and add
`tests/architecture/configurability.test.ts`. Everything that may only go down is recorded in
`scripts/architecture-baseline.json`, the one ratchet store. First, B05's two leftovers: remove the public-business check
from `stampNewPiece` (refactor), and let standalone fillers and end panels take parameter defaults (*behaviour change*,
businesses only).
- **No business code.** Fail on comparisons that name the public business or compare a `.business` field with a string
  literal in `src/`. Also fail on `b:<business>:` ids outside `src/domain/catalog/`; `installCatalog` calls outside `src/app/`, `planner-worker.ts` and `spec-worker.ts`; `activeCatalog()` in
  `src/infrastructure/`; and `active-catalog.ts` reachable by import from the server Worker (`src/app/worker.ts`, which
  imports `api-router.ts`), which serves many businesses and receives the catalog as a parameter. Comparing two
  businesses (a saved design's with the open studio's) is allowed.
- **Constants ratchet.** The guard **counts, when it is created**, per file, the non-import lines naming each construction
  constant Part 2 turns into a parameter, and stores the counts in `scripts/architecture-baseline.json`: `PANEL`,
  `PLINTH`, `BACK_PANEL`, `BACK_REAR_LIP`, `PARTITION_SETBACK`, `FITTING_SETBACK`, `INNER_FRONT_GAP`,
  `INNER_FRONT_REVEAL`, `DOOR`, `RAIL_DROP`, `MIN_HANGING_DEPTH`, `SYSTEM_LINE`, `FRONT_REVEALS_MM`, `STOCK`, and the
  literals in `wardrobe-planner.js` line 14 (`LIFT_TRAVEL`, `FLOOR_CLEAR`, `FOLD_T`, and its own `RAIL_DROP`). Names are
  counted as identifier tokens in code, excluding comments, strings and import or export declarations. A count may
  only go down. Part 2 brings each to zero.
- **Coverage.** Every exported number, or object of numbers, in the construction modules (`domain/wardrobe/carcass.ts`,
  `catalog.js`, `front-styles.ts`, `domain/kitchen/`, `domain/make/`, `domain/furniture/`, `domain/planner/`,
  `hardware/*` rules) is either a parameter's fallback source or listed in `scripts/fixed-constants.json` with a reason
  (`maths`, `physics`, `unit`, `platform-proven-limit`, `not-construction`, or `planned` with the task that turns it
  into a parameter or method rule). Each new numeric export needs a classification. A `planned` entry may only
  be removed.
- **Closed lists.** A `z.enum` or literal union over items of a registered collection or methods, in
  `src/infrastructure/serialization/` or `src/domain/`, fails (ratchet: `frontProfile` in `materials-schema.ts:14`,
  `BoardManufacturer`, `DecorCategory`, the finish enums, `JOINT_SYSTEMS`, `BACK_FIXINGS`, and the others found). Lists
  that are the platform's own geometry (`TargetZone`: where a material can go) are classified, not opened. Parts 3 and 4
  bring the ratchet to zero.

**Acceptance criteria.**
- [ ] Each rule has a failing sample in a test; the current tree passes with the recorded counts.
- [ ] Adding `export const NEW_GAP = 3` to `carcass.ts` fails, naming the two ways to fix it.

**Verify.** `npm run check:architecture`, the new test.

### B07 Limits between settings from the hardware

**Size** M · **Depends on** B06 · Handoff: `docs/handoffs/B07-hardware-limits.md`

**Goal.** A business or client can only pick values that can be built with the hardware and methods in use (D5).
**The hardware wins on the public app too** (owner's decision, 2026-12-08): ranges wider than the platform's own
hardware entries narrow. This is a *behaviour change*; every new piece still starts inside its new ranges.

**Do.**
- `src/domain/hardware/piece-hardware.ts`: the hardware a piece uses, derived from the design (its joint system's
  connector, a nailed back's nail, its fittings' hardware through `FITTING_HARDWARE_KEYS`, hinges for hinged doors that
  are not glass, handles, sliding entries, the kitchen unit's own). A test checks it against Make's buy list.
- A parameter names the boards it sizes (`boards`, as hardware `mountsOn` roles). `parameterRange(design, key)`
  intersects the platform range, the entry's rule and the `boardThicknessMm` of every entry the piece uses that mounts
  on those boards, and says which entry set each bound (`limitedBy`).
- `resolveCatalog` narrows a business's ranges to the limits and fails, naming the entry, when a default cannot be
  built on a new piece of that kind.
- A saved board outside the hardware it uses gets a critical manufacturing finding (one general rule, which takes over
  `leaf-size.ts`'s hinged-leaf thickness check).
- The hand-written `WARDROBE_STOCK_MAX_MM` (28) goes. `supportsNailedBack` already reads the nail entry; the back's own
  limit comes with its parameter in B12.

**Acceptance criteria.**
- [x] A wardrobe's carcass range is 18–25 mm, limited by its joint system's connector; a business default of 27 mm
      fails, naming it.
- [x] A recorded table gives every parameter's old and new range for a new wardrobe, a wardrobe with drawers, every
      kitchen unit and every preset; each new range lies inside the old one and each new piece's own value inside its
      new range.
- [x] A saved 28 mm wardrobe opens and gets one critical finding naming the connector; glass fronts get none.

**Verify.** `piece-hardware.test.ts`, `parameter-limits.test.ts`, `parameters.test.ts`, `resolve-catalog.test.ts`,
the manufacturing-validation tests, `npm run check`.

**As built.** The public ranges below are recorded with every unchanged parameter and piece in
[the range fixture](../tests/fixtures/parameter-limits.json). The fixture covers every kitchen unit, kitchen
preset and storage preset. Each initial setting remains inside its recorded range.

| Setting and new pieces | Before | After | Hardware bounds, min / max |
|---|---:|---:|---|
| Carcass stock, wardrobe, wardrobe with drawers and all storage presets | 18–28 mm | 18–25 mm | — / `confirmat` |
| Shelf stock, same pieces | 18–40 mm | 18–25 mm | — / `confirmat` |
| Fronts, base, upper and tall units and corner preset | 0.4–5 cm | 1.6–2.8 cm | `hinge` / `hinge` |
| Fronts, filler unit and preset | 0.4–5 cm | 1.4–5 cm | `screw` (4 × 30) / — |
| Fronts, drawers, oven-under, cargo, cargo-tall, oven-tower and larder presets | 0.4–5 cm | 1.6–2.5 cm | `runner` / `runner` |
| Fronts, lift preset | 0.4–5 cm | 1.6–2.5 cm | `liftFitting` / `liftFitting` |
| Fronts, dishwasher, fridge-under, fridge and fridge-tall presets | 0.4–5 cm | 1.6–2.2 cm | `applianceKit` / `applianceKit` |
| Fronts, base, upper, tall, microwave and hood presets without cut fronts | 0.4–5 cm | 0.4–5 cm | — |

Make can switch connectors for access, uses the bolt with cams and buys a separate kit for appliance fronts.
Make fixes kitchen fillers, blind panels and end panels with a 4 × 30 mm screw through the adjacent
carcass board. The minimum is the screw length less that board, plus 2 mm of material in front of the tip
(`fixedPanelScrew`), with no maximum from this fixing. The board is read from the piece
(`fixedPanelThroughMm`). With 18 mm stock the minimum is 14 mm. With 25 mm stock the minimum is 7 mm.
Hettich lists the physical 4 × 30 mm size. The generic screw range stays on its other mounting roles. The cabinet hanger's listed back target was removed because its fixings go into the
sides and wall. [Hettich screw catalogue](https://catalog.hettich.com/General/FFA_2022_HIN/catalogs/FFA_2022_en_IN/pdf/complete.pdf#page=264)

Manufacturing reads explicit board roles assigned where the boards are made. Drawer bottoms and sliding
infill have their own roles to identify the hardware they take. The glass clamp is bought under Make's hinge kind, while the wood-hinge thickness range does not apply
to the glass leaf. The mounting plate still attaches to the upright.

The profile uses one `kitchen` default. `rangeFor(design)` narrows the offer per unit and preset. The
`joinery` fixture keeps its 2.2 cm default. Its 1.8–2.6 cm offer ends at 2.2 cm for the four appliance
presets in the table, at 2.5 cm for runner- or lift-limited fronts, and at 2.6 cm for hinged fronts,
fillers and presets without cut fronts.

Saved design fixtures with new findings include `kitchen:thin-front` (4 mm wood front, hinge), `wardrobe:stock-30` and
`wardrobe:shelf-18-stock-30` (30 mm stock, confirmat), `wardrobe:stock-18-saved`
(18 mm nailed back), and `wardrobe:part-overrides` (24 mm nailed back and 36 mm shelf).
B12 still owns the dedicated back-thickness parameter. Tests that previously expected 26–40 mm edits now
use the hardware limits. The legacy fixture and saved-file hashes still describe the original format.

### B45 Feature registry and switches

**Size** M · **Depends on** B05

**Goal.** A business turns features on or off for its clients and its staff without code, and a feature added later is
switchable everywhere with no other change (D12).

**Do.**
- First list what is a feature, **from the code**: every toolbar action, menu entry, panel, mode and endpoint, each
  either assigned to a feature or classified as **core** (always on: Add, Size, Undo, Finish...) with a reason. Write the
  list into `docs/business-studios.md`. Expected candidates, to confirm: Auto design, Sketch, Make, assembly, technical
  drawings, AI images, credits (the wallet, buying, spending), Studio rooms (walls, fixtures, furnishings, wall paints),
  the Design check, the welcome and moods, sharing, saving to an account.
- **Credits (D12).** The `credits` feature covers the wallet, the buy sheet and every place a price or balance is shown
  (`src/presentation/credits/`, `design-image-credits.ts`). AI images and technical drawings `require` it. With credits
  on, everything works and is charged exactly as on the public app; with credits off, the wallet and both paid features
  are gone. Default for a new business: on, as on the public app.
- `src/domain/features/feature-registry.ts`: `defineFeature({ key, label, help, requires, appliesTo, costsPerUse,
  defaultFor: { clients, staff } })`. `appliesTo` reads the furniture module's capabilities, so `autoDesign` and
  `sketch` on the module stay the platform layer.
- Add the `features` profile section in `PROFILE_SECTIONS` and its schema in `PROFILE_SECTION_SCHEMAS` (B04).
  Each feature has `clients` and `staff` switches. The catalog also gains `agreement`, the features the operator
  allows, with all features available in the public app. `featureOn(catalog, key, audience, piece?)` resolves the
  platform rules, agreement, business choice and `requires`.
- Every surface asks `featureOn`: `contextual-actions.js` (`toolsOf` and the menus), panel and binding mounts (a feature
  that is off is not mounted, so it has no listeners), keyboard shortcuts, deep links and starter links, the agent API.
  The audience comes from the session: staff are the business's signed-in members (B39); until then everyone is a
  client.
- Designs keep what a switched-off feature made (D12): a test opens a design with a sketch and a room under a profile
  with Sketch and Studio off, and saves it back unchanged.
- An architecture rule: an action key in `contextual-actions.js` or a mounted panel that is neither a feature's surface
  nor classified as core fails.

**Acceptance criteria.**
- [x] `tests/architecture/features.test.ts` walks every feature: off, no surface reaches it (toolbar, menus, shortcuts,
      deep links, agent API); on, every surface does.
- [x] Under `minimal` with Sketch and Auto design off, the wardrobe toolbar shows neither, and no other way in opens
      Sketch: Draw your own, a spec's `layout`, the agent API. (There is no `?tool=` link.) Under `joinery`, Make and drawings are on for staff only.
- [x] Under `kitchen-studio` with credits off, no wallet, price, AI image or paid drawing appears anywhere; switching
      credits on brings them back, charged as on the public app.
- [x] A test-only feature added to the registry is switchable on every surface with no other code.
- [x] The public app shows exactly today's tools (a test compares the toolbar for every selection).

**As built.**
- Registered 13 features (`auto-design`, `sketch`, `make`, `assembly`, `credits`, `drawings`, `ai-images`, `studio`,
  `design-check`, `welcome`, `moods`, `sharing`, `account`) with `paidAs` linking to `CreditFeatureKey`, alongside
  `CORE_ACTIONS` and `CORE_PANELS` in `src/domain/features/feature-registry.ts`. Dropped no-op candidates that have no
  separate switchable surface, keeping core geometry, save/draft persistence, and unit/language menus always on.
- Confirmed there is no `?tool=` link in the codebase; `#spec=` links carrying a `layout` while `sketch` is off refuse
  with `{ path: 'wardrobes[k].layout', message: 'Sketch is not available here.' }`, `?checkout=` / `?order=`,
  `?welcome=`, and `#design=` are ignored when their owning features (`credits`, `welcome`, `sharing`) are off.
- `src/domain/features/feature-on.ts` exports pure `featureOn`, `featuresOn`, and `featuresPort`; `src/app/audience.ts`
  exports `sessionAudience` (returning `'clients'` until B39) and `appFeatures`.
- Added the `features` section in `PROFILE_SECTIONS` and `PROFILE_SECTION_SCHEMAS` (checking unknown keys and `requires`
  conflicts), plus `agreement?: readonly FeatureKey[]` on `CatalogSource` and `resolveCatalog` context (reporting
  switched-on out-of-agreement features in `catalog.notes`).
- Added `scripts/architecture/features.mjs` in `npm run check:architecture` to fail on any unclassified contextual
  action key or presentation panel/dialog.
- Recorded the public surfaces in `tests/fixtures/public-surfaces.json` and exercised client/staff/credits/preservation
  switches across `minimal.json`, `joinery.json`, and `kitchen-studio.json`.

**Verify.** New test, `scripts/check-add-item-flow.cjs`, `npm run typecheck:editor`, `npm run check:architecture`.

### B64 The business directory test runs in worker containers

**Size** S · **Depends on** — (added by the orchestrator, 2026-12-10, at the owner's request relayed from the owner's
product session `session_01AfDXVjEYxEywR31LZUGH9F`; scheduled after B23 and B65 (the owner put B65 first, 2026-12-10))

**Goal.** `tests/architecture/business-directory-build.test.ts` › "Vite dev middleware chain enforces business routing
(D13)" fails with `TypeError: fetch failed` in every cloud worker container (B51, B52, B24 and the orchestrator saw it on
their own bases), while CI passes it. Workers write the one red test off, so a real failure there would be missed. The B24
worker also hit Vite's file watcher crawling `/proc` (ENOSPC) in `check-businesses.cjs`.

**Do.**
- Find why the test's local fetch fails in the container (the proxy environment applied to a loopback request, the
  address the dev server listens on, or both) and make the test independent of it: it talks to the dev server it
  started, on the address that server reports, without going through a proxy.
- The Vite dev checks (this test and `scripts/check-businesses.cjs`) do not watch the file system (`server.watch`
  off for them), in the config they build, not in a scratch copy.
- The test still proves the routing it proves today. Do not skip it, loosen its assertions or catch the error.

**Acceptance criteria.**
- [ ] `node --import tsx --test tests/architecture/business-directory-build.test.ts` passes in a cloud worker container
      and in CI, with the same assertions as before.
- [ ] `node scripts/check-businesses.cjs` runs in a container without ENOSPC.

**Verify.** `business-directory-build.test.ts`, `scripts/check-businesses.cjs`, CI `check`.

**Handoff:** [docs/handoffs/B64-directory-test-in-containers.md](handoffs/B64-directory-test-in-containers.md). The
cause is name resolution, not the proxy: the container cannot resolve `joinery.localhost` (`ENOTFOUND`), and `fetch`
cannot set `Host`. One helper, `scripts/vite-dev-server.mjs` (`startDevServer`: the real config, `watch: null`, no HMR,
requests through `node:http` with a `lookup` to the server's address), used by the test and by `check-businesses.cjs`,
which now starts its own server (decided by the orchestrator, 2026-12-10).

**As built** (`3f8d6ea`): `scripts/vite-dev-server.mjs` exports `startDevServer({ port? })` → `{ server, port, request,
close }` (strict port when given; closes the server if `listen()` fails). The D13 test sends its nine requests through
`request` and asserts no watched paths; `check-businesses.cjs` starts its own server on `BUSINESS_TEST_PORT` or 4173 and
closes it with the browser. Any later check that needs the dev server uses this helper, not `createServer` or `fetch`.

### B65 Bring `main` into `feature/business-studios`

**Size** M · **Depends on** — (added by the orchestrator, 2026-12-10, at the owner's request relayed from the owner's
product session; started by the owner in the orchestrator's session, 2026-12-10: "Start B65, and run it before B64".
It runs right after B23, which was already in progress)

**Goal.** The public app's newest fixes on `main` are not in the branch, and the branch is merged to `main` in one go,
so each day apart makes that merge harder. Missing at 2026-12-10 (checked by subject): `5a24a30` "Doors and drawers:
move only the selected front" (`accordion-gestures.ts`), `9c5c8aa` "Doors and drawers: keep only Open and Close labels"
(`front-motion-state.ts`), `ab2a933` "Doors: keep Open when a hinge barely moves" (`front-animation.ts`).
`git rev-list` counts 78 commits on `main` not in the branch, most of them pre-rebase copies from the 2026-12-09 move
(`a120897`).

**Do.**
- Establish the real set by content (`git cherry`, or patch ids), not by the count, and list it in the PR.
- One merge of `origin/main` into the task branch, nothing else in it (rule 9). Conflicts resolved so both behaviours
  hold: the business values read through the parameters and the fixes' behaviour.
- Golden, buildability and baseline hashes green (a hash refreshed only where a merged fix changed the file, with the
  commit named); the door and drawer motion checks those commits name.

**Acceptance criteria.**
- [ ] Every commit of the content set is in the branch; nothing else changes.
- [ ] `npm run check` passes in CI; the motion checks of the three commits pass.

**Handoff:** [docs/handoffs/B65-bring-main.md](handoffs/B65-bring-main.md). Verified by the orchestrator at `a99eb6e1`
(2026-12-10): the content set is `5a24a30e`, `9c5c8aad`, `ab2a933a` (`main`'s deploy merge `b550bd4b` has `develop`'s
`b047d654` tree, already in the branch). The merge conflicts in `accordion-gestures.ts` (keep the board thickness read
through the piece), `contextual-toolbar.js`, `mount-editor-bindings.js` and `tests/item-resize.test.cjs`. Merged,
`mount-editor-bindings.js` is 403 lines (limit 400): decided by the orchestrator, the keyboard help moves to
`editor/keyboard-help.js` in its own commit after the merge (rule 9).

**As built** (`b88e1cc`): one merge of `origin/main` at `ab2a933a` (`9e94f35e`); the content set is the three motion
commits (`5a24a30e`, `9c5c8aad`, `ab2a933a`, 35 files). Four conflicts resolved as the handoff named: the business
board thickness (`wardrobePanelThickness`), the features gate (`allowed`, `allowAutoDesign`), `room?.surface` and the
offer kept, `main`'s `frontBlocks`, `closeFronts`, `frontMotion` and `toolbar.sync` added; `open-doors` and
`bindDoorsOpenToggle` are gone. The keyboard help moved to `presentation/editor/keyboard-help.js`
(`renderKeyboardHelp({ $, document })`), so `mount-editor-bindings.js` is 394 lines. Baseline hashes unchanged.

### B69 Setting limits are a range or a list, and they bind clients' edits

**Size** M · **Depends on** B56 (added by the orchestrator, 2026-12-10, from the coupling audit relayed by the owner's product session `session_01AfDXVjEYxEywR31LZUGH9F`, file:lines verified at `cb1c4893`). Owner's decision, in their words: "yes there should be configurable limits of
course but it doesn't have to be ranges sometimes it can be ranges sometimes it can be selections like 18mm, 25mm etc".
Runs before B63, B47, B20, B26 and B28: they add parameters (front-style numbers, method parameters, leg heights) that
should be born with this.

**Split** (decided by the orchestrator, 2026-12-10, after tracing every reader at `1b843158`: about 27 files). **B69** is
the limit itself: the profile's two forms, one resolver, the port, the commands, the stamp, the spec and the agent guide,
and the D4 check. **B76** is the editor's number fields (they show the business's range or list). **B77** is choosing a
material (a board's thickness comes from the material, and it must stay inside the business's limit).

**Goal.** A business's limit on a setting is a range or a list of allowed values, and it binds what a client may set.
Today a parameter choice is only `{ min, max, defaults }` (`catalog/business-profile.ts:25`), and only the stamp reads
the business's range (`rangeFor(design)`, `stamp.ts:83,113,163`). The commands read the platform's `parameterRange`
(platform range narrowed by hardware): `kitchen-construction.ts:32`, `make-commands.ts:36,76` (and the carcass, shelf
and drawer `assign` calls at :33, :63, :68), `construction/front-reveal-choices.ts:9` (`setFrontReveal`,
`front-commands.ts:100`; the door-style picker, `door-style-picker.ts:59`). The agent guide lists the platform's reveals
(`agent-api.ts:157`). So on joinery's base unit a client can set a 0–22 cm plinth against the business's 10–16, and a
1.6–2.8 cm front against 1.8–2.6.

**Do** (the design is in `docs/handoffs/B69-parameter-limits.md`).
- Profile: per parameter, either `{ min, max, defaults }` or `{ values: [...], defaults }`, never both. Listed values
  rise, each once, lie inside the platform range and on its step; defaults must be among them. A value read at creation
  takes a range only. The profile codec and `checkParameterChoice` check both forms (one check, used by both);
  `checkParameterPairs` reads a list's first and last values as its ends.
- One resolver: `ResolvedParameter.limit` (the business's choice within the platform) and `limitFor(design)` (also the
  piece's rule and hardware) return `ParameterLimit`, a range or a list. They replace `range` and `rangeFor`.
- One port, `ParameterLimits` (`limitFor`, `refusal`, the studio's name), on `CatalogPort` as `limits`, on
  `DesignCommandOptions` and `SpecOffer`, and passed to `createMakeCommands`. Every command above asks it; no command
  keeps `parameterRange` for a business-limited setting. A refusal by the business names the studio ("Atelier du Bois:
  Front thickness is 1.8 or 2.5 cm here."); a value the piece cannot be built with keeps today's message.
- The stamp reads `limitFor`. The spec's build refuses a reveal outside the business's limit, and the agent guide lists
  the business's reveals. The door-style picker offers the business's reveals and still shows a saved one that is not
  among them.
- D4: a listed value of a stock-backed thickness (a parameter with `stock`) must be a stock some offered material comes
  in for that role: a new catalog check.
- The catalog checks need no other change: none tries a range's ends today (the profile checks that do are
  `checkParameterChoice`, `checkParameterPairs` and `checkEach`, above). B42's forms render a range or a list from the
  same `ParameterLimit`, with no admin code.
- Out of scope: wider limits for staff only; the editor's number fields (B76); choosing a material (B77).

**Acceptance criteria.**
- [ ] Under joinery the base unit's plinth command refuses 20 cm with "Atelier du Bois: Plinth height is 10–16 cm
      here." and takes 14; front thickness refuses 2.8 and 1.6 (the hardware's 1.6–2.8 cm still has today's message
      outside it).
- [ ] A profile with `frontThickness: { values: [1.8, 2.5] }` (and an own 25 mm front material) refuses 2.2 with the
      studio's name, takes 2.5, and a saved design at 2.0 opens and keeps 2.0. `frontReveal: { values: [2, 4] }` gives
      the picker two buttons (plus a saved 3 mm, shown chosen), and the spec refuses `"reveal": 3`.
- [ ] A listed value off the platform step, outside the platform range, repeated or out of order, a list beside
      `min`/`max`, a default not in the list, and a listed stock thickness no offered material comes in are each refused
      with their path.
- [ ] The public app is unchanged: goldens, baseline hashes, B07's range table.

**Verify.** `parameters.test.ts`, the profile codec tests, the joinery and kitchen-studio fixture tests, the new limit
tests, `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.

**As built** (`663f93cf`, PR #80, two review rounds): `construction/parameter-limit.ts` (`ParameterLimit`, `allows`,
`limitValues`, `limitEnds`, `limitText`); `ParameterChoice.values` with its checks (a `values` that is not a list is
refused at its path, never thrown on); `ResolvedParameter.limit` / `limitFor` replace `range` / `rangeFor`, a list keeping
the values inside the piece's range with `limitedBy` naming the hardware; `catalog/parameter-limits-port.ts`
(`ParameterLimits { studio, limitFor, refusal }`, `NOTHING_ALLOWED`) on `CatalogPort.limits`. Beyond the handoff: when
the business's own limit leaves a buildable piece no value, the refusal is the studio's (`not-offered`: "<studio>:
<label> is <limit> here, and this piece cannot be built with any of it (<hardware>)."), and one `hardwareNames` helper
names an entry holding both ends once. `editor-runtime.ts` holds a `limitSaid` flag so the make field's generic toast is
dropped when the command already reported; B76 removes it. D4 check `listedStocksAreOffered` with `BOARD_STOCK_ZONES`.

### B70 No silent fallback, 1: saving, the codecs and the app

**Size** M (was L before the split) · **Depends on** B23, B67, B68 (added by the orchestrator, 2026-12-10, from the coupling audit relayed by the owner's product session `session_01AfDXVjEYxEywR31LZUGH9F`, file:lines verified at `cb1c4893`). The owner does not want a second path: a caller that forgets to pass
the business's configuration must not get the public app's.

**Goal.** Every port, item lookup and offer is passed in. Today a default argument hands a forgetful caller the
platform's configuration:
- `stamp.ts:41,47,53` `catalog = activeCatalog()`; every production caller leaves it out (`kitchen-commands.ts`,
  `editor-state.ts`, `sketch-commands.ts`, `sketch/sketch-wiring.ts`).
- `scene-commands.ts:40` `catalog = defaultCatalogPort()`; left out by `scene-measurements.ts`, `cabinet-size-range.ts`,
  `tactile-edits.ts`, `spec/build-from-spec.ts`, `projects/build-starter-design.ts`.
- Presentation: `defaultFeaturesPort()`, `defaultCatalogPort()` and `PLATFORM_STUDIO` defaults in `mount-editor.ts:79`,
  `editor-runtime.ts:86–87`, `mount-editor-bindings.js:38`, `decor-picker.ts:32`, `handles-panel.ts`,
  `add-menu-presenter.js`, `shape-inspector.ts`, `agent-api.ts:260`, `project/starter-design.ts`.
- Infrastructure: `known: KnownItems = platformKnownItems()` in `guest-handover.ts:102`, `browser-drafts.ts:65`,
  `indexeddb-project-repository.ts:21`, `memory-project-repository.ts:12`, `records.ts:15`, `design-spec-codec.ts:100`,
  `project-codec.ts:357,362,367,371`, `supabase/project-repository.ts:22,70`.
- `materials = decorCatalog` taken as the offer: `spec-worker-client.ts` (the in-page path), `experience.ts`,
  `home-figures.ts`, `wardrobe-planner.ts`, `sketch-design.ts`, `sketch-commands.ts`, `configured-materials.ts`,
  `cabinet-piece.ts`, `decor-browser.ts`, `material-panel.ts`.
- Commands that read `activeCatalog()` themselves: `appearance-commands.ts:45`, `board-finish-command.ts:30,71`,
  `make-commands.ts:16`; and `spec-worker.ts:21` reads it after `installCatalog`.
- Auto design's `fittings` option (B23) on `createWardrobeGeometry` and `createDesignCommands`: absent means every
  fitting.

**Do.**
- Make each of these required; the caller passes what it holds. `src/app` (and the two design workers) are the only
  places that read the installed catalog and hand it on. Delete `defaultCatalogPort()` and `defaultFeaturesPort()`.
- Commands get the materials collection (offered plus `isRetired`) or `CatalogPort` from their factory, as
  `kitchen-construction.ts:25` does. `installCatalog` returns the catalog, and the spec worker keeps that value.
- One build path for a spec, in the worker or in the page, with the same inputs.
- Guards: extend `scripts/architecture/catalog-boundary.mjs` so `activeCatalog()` and `installedItems()` are used only
  in `src/app`, `src/domain/catalog` and the two worker entries (it checks only `src/infrastructure` and the Worker
  today); a rule that fails on a platform port or catalog as a default argument (`= activeCatalog()`,
  `= platformKnownItems()`, `= defaultCatalogPort()`, `= defaultFeaturesPort()`, `= PLATFORM_STUDIO`, `= decorCatalog`).
- `activeCatalog()` still returns the platform's catalog when nothing is installed, and the id lookups still fall back:
  making both throw needs the public app to install its own profile, which is B66.

**Acceptance criteria** (B70's part; B78's and B79's are in their sections).
- [x] No platform default is left in `src/infrastructure` or `src/app`; the rule `platform-defaults.mjs` covers both and
      fails on each form.
- [x] The agent API's `schema` and WebMCP tools name the business's items.
- [x] The public app is unchanged: goldens, baseline hashes, the welcome, the agent API's tests.

**Verify.** The changed tests, `configurability.test.ts`, golden, `check:architecture`; CI runs the rest.

**Split** (decided by the orchestrator, 2026-12-10, from an inventory at `3efd16db`: about 150 test lines call the scene
commands without a catalog, about 155 the project codec without `known`, and 316 `createEditorState`; one PR cannot hold
them). By layer:
- **B70** (this task): `known` required in the codecs, persistence, the guest handover and the design links; the agent
  API publishes the business's spec schema (today `designSpecJsonSchema` is the platform's, contradicting B67); a rule,
  `scripts/architecture/platform-defaults.mjs`, that fails on a platform default in the folders it lists, starting with
  `src/infrastructure/` and `src/app/`.
- **B78**: the stamp functions, the scene, kitchen and sketch commands, `createEditorState` and the commands that read
  `activeCatalog()` take the catalog from their factory; Auto design's `fittings` and the `materials` defaults are
  required; the rule also covers `src/domain/` and `src/application/`.
- **B79**: the presentation defaults go, `defaultCatalogPort()` and `defaultFeaturesPort()` are deleted, and the rule and
  the boundary cover every layer.

The Goal and Do lists above are the whole of B70 as first planned; B78 and B79 take the parts the split names.

**Handoff:** [docs/handoffs/B70-no-platform-default-saving.md](handoffs/B70-no-platform-default-saving.md) (written by the
orchestrator at `3efd16db`). Decided by the orchestrator, 2026-12-10: `known` is required, before any defaulted
argument (`handOver(…, known, fetcher = fetch)`, `designLink(scene, href, known, name)`); tests and scripts pass
`platformKnownItems()` by name; the agent API's `schema` and WebMCP tools use `designSpecJsonSchema(known)`; the server
Worker's fronts and materials schemas stay the platform's until B38.

**As built** (PR #87, `f7743bc1`, two review rounds): `known` is required in the project and spec codecs, the browser
drafts, the records, the Memory, IndexedDB and Supabase repositories (`known` before their defaulted arguments),
`loadPublicSession`, `handOver(client, project, storage, known, fetcher = fetch)`, `designLink(scene, href, known, name)`
and `designFromLink(hash, known)`; tests and scripts pass `platformKnownItems()`. `designSpecJsonSchema(known)`: the agent
API's `schema()` and the WebMCP tools publish the installed business's items (`business-agent-schema-joinery.test.ts`);
the `designSpecSchema` constant is gone. The rule `scripts/architecture/platform-defaults.mjs` (rule 9 of
`check-architecture.mjs`) reports a parameter, destructuring, `??`, `??=`, `||` or `||=` default naming the platform's
catalog, items, ports or studio, in `PLATFORM_DEFAULT_FOLDERS` (`src/infrastructure/`, `src/app/`). The server's image
contract names its platform front-decor test as a module constant until B38.

### B78 No silent fallback, 2: the commands and the stamp take the catalog

**Size** L · **Depends on** B70 (split from B70, decided by the orchestrator, 2026-12-10)

**Goal.** No function in `src/domain` or `src/application` falls back to the platform's configuration. The inventory at
`3efd16db` (the B70 split) found:
- `stamp.ts` `stampNewPiece`, `kitchenUnitStart`, `storagePieceStart`, `storagePieceSize` with `catalog = activeCatalog()`;
  the stamp needs `StampCatalog` (`parameters` and `collections`), which `CatalogPort` does not hold;
- `createSceneCommands`' `catalog = defaultCatalogPort()` (left out by `build-from-spec.ts`, `build-starter-design.ts`,
  `cabinet-size-range.ts`, `tactile-edits.ts`);
- `createEditorState` and `resetCabinetState` read `activeCatalog()` (B74's offered fittings) and stamp through the
  default;
- `board-finish-command.ts:82` and `make-commands.ts:23` read `activeCatalog()`;
- `createDesignCommands`' and `createWardrobeGeometry`'s `fittings` ("absent: every fitting"), and
  `preset-layout.ts`' `everyFitting`;
- `materials = decorCatalog` in `sketchToDesign`, `createSketchCommands`, `boardFinishGroups`, and `buildFromSpec`'s
  optional `materials`;
- `kitchen-commands.ts:39` `presetOf = kitchenPreset`.

**Do.**
- The scene commands take what the stamp needs (decide in the handoff: a `CatalogPort` that also gives the stamp's
  sections, or the catalog beside the port) and hand it to the kitchen, sketch and piece commands and to
  `initialDesign`. `createEditorState(preset, catalog)`.
- The commands that read `activeCatalog()` take the materials or the port from their factory.
- `fittings` and `materials` are required; a business that offers every fitting passes `undefined` as its limit through
  `fittingLimitOf`, never by leaving the option out.
- Check the inventory's lead: `cabinet-renderer.js:39` builds its geometry without `fittings` and configures the shared
  planner with it (`:363`). If Auto design can then plan a fitting the business does not offer, fix it here with a test.
- The rule's folders gain `src/domain/` and `src/application/` (`src/domain/catalog/` keeps its singletons).

**Acceptance criteria.**
- [x] The rule passes with `src/domain/` and `src/application/` listed; no `activeCatalog()` call is left in
      `src/application`.
- [x] The public app is unchanged: goldens, baseline hashes, the welcome.

**Verify.** `npm run check` (broad change).

**Handoff:** [docs/handoffs/B78-no-platform-default-commands.md](handoffs/B78-no-platform-default-commands.md) (written by
the orchestrator at `0464c2ee`). Decided by the orchestrator, 2026-12-10: `CatalogPort` gains `stamp` (the parameters and
collections the stamp needs), so one object reaches every factory; `createEditorState(catalog, preset?)`; `SpecOffer`
gains `port` and `buildFromSpec` loses its `materials` option; `createWardrobeGeometry`'s `fittings` stays optional (a
geometry that only measures needs no offer) and the limit is required where a plan is made or the planner configured;
tests pass `catalogPort(platformCatalog())` by name.

**As built** (PR #88, `55250e71`, two review rounds): `CatalogPort.stamp` gives the stamp its parameters and collections;
`stampNewPiece`, `kitchenUnitStart`, `storagePieceStart` and `storagePieceSize` take it with no default.
`createEditorState(catalog, preset?)`, `emptyCabinet(catalog)`, `resetCabinetState(current, initialDesign, catalog)`,
`createEditorModel(catalog, …)`, `kitchenStartingScene(catalog)`, `newSketchPiece(catalog, preset?)`;
`createSceneCommands`' `catalog` and `createKitchenCommands`' `presetOf` and `catalog` are required. `SpecOffer.port`:
`buildFromSpec` reads its scene commands, new pieces and materials from it (no `materials` option). The drawer stock and
Make commands take the offered materials; `createDesignCommands`' `fittings` is a required key; `everyFitting` is gone
(the registry's own preset check passes `registryOffersAll`). `createSketchCommands({ active, checkpoint, catalog })`
reads its materials and fittings from the catalog; `mountWardrobePlanner` and `startMarketing` take the catalog only.
`boardFinishZones(design)`; a cabinet piece's `finishGroups()` lists `knownDecors()`. The planner's draw-time
`configure` keeps no limit (`planner-configure-limit.test.ts`). The rule covers `src/domain/` and `src/application/`,
reports `kitchenPreset`, and exempts only the definitions in `PLATFORM_DEFINITIONS`, each in its own file. Presentation
changed only where a signature forced it (the runtime, size sliders, tactile canvas, inspector, sketch wiring,
marketing); B79 takes the rest.

### B79 No silent fallback, 3: the editor's ports, and the rule everywhere

**Size** M · **Depends on** B78 (split from B70, decided by the orchestrator, 2026-12-10)

**Handoff:** [docs/handoffs/B79-no-platform-default-editor.md](handoffs/B79-no-platform-default-editor.md) (written by
the orchestrator at `f19522c9`, after running the rule over `src/presentation/` and listing every caller of
`defaultCatalogPort()` and `defaultFeaturesPort()`). Decided by the orchestrator, 2026-12-10: `mountEditor` and
`createDesignWorkspace` take a required `specOffer` (its `port` is the catalog), `features` and `studio`, and the
`EditorCatalog` union goes; every presentation default becomes required and both default ports are deleted;
`installCatalog` returns the catalog and the spec worker builds with it, so no file in `src/presentation` calls
`activeCatalog()`; the rule's folders become `src/`, and a new `activeCatalogIssues` in the boundary check replaces
`infrastructureCatalogIssues`; tests and scripts name the platform's ports, with one script helper allowed outside `src/`.

**Goal.** The presentation's defaults go: `mount-editor.ts`, `editor-runtime.ts`, `mount-editor-bindings.js`,
`decor-picker.ts`, `handles-panel.ts`, `add-menu-presenter.js`, `shape-inspector.ts`, `material-panel.ts`,
`decor-browser.ts`, `sketch-wiring.ts`; `defaultCatalogPort()` and `defaultFeaturesPort()` are deleted; and
`spec-worker.ts` keeps the catalog `installCatalog` returns.

**Do.**
- Each port is required; `src/app` (and the two worker entries) hand on what they installed. `installCatalog` returns
  the catalog.
- One build path for a spec, in the worker or in the page, with the same inputs.
- The rule's folders gain `src/presentation/`. The boundary check fails on `activeCatalog()` outside `src/app`,
  `src/domain/catalog` and the two worker entries. `installedItems()` stays allowed in the domain's id lookups
  (`piecePreset`, `findDecor`, `hinge`, `handle`, `unitTypeOf`): reading lookups through `installed-items.ts` is the
  framework (B19), so the plan's wider rule is narrowed to that (decided by the orchestrator, 2026-12-10).
- `activeCatalog()` still returns the platform's catalog when nothing is installed, and the id lookups still fall back:
  making both throw needs the public app to install its own profile, which is B66.

**Acceptance criteria.**
- [x] None of the defaults above is left; the rule covers every layer and fails on each form, and the boundary check
      on an `activeCatalog()` in `src/presentation` or `src/application`.
- [x] The public app is unchanged: goldens, baseline hashes, the welcome, the agent API's tests.

**Verify.** `npm run check` (broad change).

**As built** (PR #89, `109200fa`, two review rounds): `mountEditor` and `createDesignWorkspace` take `specOffer`,
`features` and `studio`, all required (`MountEditorOptions`, `WorkspaceOptions`); the editor's catalog is
`specOffer.port`, and the `EditorCatalog` union is gone. `startEditor(…, features, studio, specOffered)` has no default
and no throw. The panels and presenters take their catalog, materials and offer (`bindDecorPicker`, the handles and
material panels, `appendDecorBrowser`, `createAddMenuPresenter`, `createShapeInspector`). `defaultCatalogPort` and
`defaultFeaturesPort` are deleted. `installCatalog` returns the catalog; the spec worker builds with `specOffer(catalog)`.
The rule's folders are `['src/']`; `activeCatalogIssues` (boundary check) reports `activeCatalog` outside `src/app/` and
`src/domain/catalog/`. Tests name the platform's ports; Playwright scripts spread `platformMount()` from
`scripts/lib/platform-mount.mjs`. `appCatalog()` stays for `src/app/editor.ts`.

### B76 The editor's fields show the business's limit

**Size** M · **Depends on** B69 (split from B69 by the orchestrator, 2026-12-10).

**Goal.** After B69 the commands refuse what the business does not allow, but the editor's number fields still offer
the platform's range: the kitchen unit's construction fields (`kitchen-construction-fields.ts:26,63`: plinth height,
corner strip, front and worktop thickness) and the wardrobe's carcass and shelf thickness
(`wardrobe-shelf-thickness.ts:20,34`). A client can drag a slider to a value the command then refuses.

**Do.**
- Each field reads `limits.limitFor(key, design)` (B69's port) and shows a range as today's number field and slider
  with the business's ends, and a list as choice buttons built like the reveal's (`door-style-picker.ts`, the
  `door-hang-seg` buttons); no new control.
- A saved value outside the current limit (D3) is shown, marked chosen, and the field still lets the client move to an
  allowed value.
- Remove `editor-runtime.ts`'s `limitSaid` flag (B69): once the panel thickness field offers only allowed values, the
  command's refusal is the one message.
- Out of scope: B42's admin forms.

**Acceptance criteria.**
- [ ] Under joinery the base unit's plinth field runs 10–16 cm and the front thickness field 1.8–2.6.
- [ ] A profile with `frontThickness: { values: [1.8, 2.5] }` shows two buttons on a kitchen unit; a saved 2.0 shows as a
      third, chosen.
- [ ] The public app's fields are unchanged (the mobile check that covers the kitchen panel passes).

**Verify.** The field tests, `npm run typecheck:editor`, the Playwright script that covers the kitchen construction
panel.

**Handoff:** [docs/handoffs/B76-limit-fields.md](handoffs/B76-limit-fields.md) (written by the orchestrator at
`30f06d7a`). Decided by the orchestrator, 2026-12-10: one pure `fieldChoices(limit, saved)` in
`domain/construction/field-choices.ts`; a range field does not widen to a saved value outside it (the number field shows
it, the slider sits at its end); the wardrobe field asks `limits.refusal` before `apply`, which removes `limitSaid`.

**As built** (`49f82da8`, PR #82, one review round): `domain/construction/field-choices.ts` `fieldChoices(limit, saved)`
gives a field a `range` (its ends, title, disabled) or a `list` (the values plus a saved one outside it). The kitchen
fields take `limits` through `BindKitchenConstructionPorts` and keep it in `mounted`; the wardrobe's panel and shelf
fields take `limits` and ask `refusal` in `commit` before `apply` (a value the piece cannot be built with now reads B69's
"Choose … here: anything else cannot be built …"; "Enter a whole number …" stays for a value that is not a whole
millimetre). A list shows `door-hang-seg` buttons from one presentation helper, `editor/value-buttons.ts`
`syncValueButtons` (made in review from two copies). `commitPanelThickness` is exported for its test; `limitSaid` is gone
from `editor-runtime.ts`, and `parameterRange(` from `src/presentation`. `check-businesses.cjs` gained a joinery step for
the fields.

### B77 Choosing a material keeps the business's thickness limit

**Size** M · **Depends on** B69 (split from B69 by the orchestrator, 2026-12-10).

**Goal.** A stock-backed board takes its thickness from the material chosen for it. That path reads the platform's
range: `board-finish-command.ts:38` (drawer stock), `make/board-stock-selection.ts:229` (`applyBoardMaterial`'s shelf
range) and `make/front-stock.ts` (the front's). So under a business's 19–22 mm carcass a client can choose a 30 mm
material, and the carcass becomes 30 mm.

**Do.**
- `resolveCabinetBoardDecor` and the palette and paint commands that set a board material check the chosen stock's
  thickness against the business's limit (`ParameterLimits.refusal`) for the parameter whose `stock` role the zone
  fills, with the studio's message.
- `applyBoardMaterial` and the front stock selection take the limit in place of `rangeForParameter`.
- Out of scope: sheet sizes per material (D4, later).

**Acceptance criteria.**
- [ ] Under a profile with `carcassThickness: { min: 19, max: 22 }` and an offered 30 mm carcass material, choosing that
      material is refused with the studio's name; a 22 mm one is taken.
- [ ] A list limit refuses a material whose stock is not listed.
- [ ] The public app is unchanged: goldens, baseline hashes.

**Verify.** The board-finish and paint command tests, the stock-selection tests, `npm run typecheck`.

**Handoff:** [docs/handoffs/B77-material-limits.md](handoffs/B77-material-limits.md) (written by the orchestrator at
`d9735929`). One check in the application compares the piece before and after the choice and asks `limits.refusal`
for each changed stock thickness, in place of swapping `rangeForParameter` inside the stock selection (decided by the
orchestrator, 2026-12-10). Differs from the handoff (worker, in the PR): only a `not-offered` refusal counts, because the
platform's own piece check would refuse a 6 mm glass front over drawers (the runner's 1.6–2.5 cm) that the public app
takes today; adding a drawer asks the check too, since `ensureDrawerStock` can move the boxes to an 18 mm sibling.

**As built** (`becffd7b`, PR #83, one review round): `application/commands/stock-limits.ts` `stockLimitRefusal(limits,
before, after)` asks `refusal` for each `stock` parameter whose value the choice changes, and counts only the business's
(`not-offered`): a value the piece cannot be built with stays the stock selection's to refuse (on the platform a 6 mm glass
front over drawers is taken today, which B69's piece check would refuse). Glass is skipped (`make/stock-role-material.ts`
`cutFromBoardStock`, added in review). Asked by `resolveCabinetBoardDecor` (which now takes `limits`), the palette (built
whole by `dress`, which in review learned to write the front thickness and slab profile the stock selection chose, a
fix of an older gap) and `resolveDrawerStockForFitting` / `ForItems` (`ensureDrawerStock` can move drawer boxes to an 18 mm
sibling), so the item and layout commands take `limits`. The platform walk (over 10,000 choices) is identical.

---

## Part 2: Every dimension a parameter

Each task here: registers its parameters (fallbacks from today's code), makes `pieceConstruction` carry them, moves the
callers to it (D2), lowers the ratchet to zero for its constants, adds values to the fixtures, and proves a non-default
value end to end: built, drawn, set out in Make, and passing the live check. Goldens and baseline hashes stay unchanged
at the defaults. **Which constants a task owns** is recorded twice and the two agree: the name-to-task map in
`scripts/architecture/constant-uses.mjs` (uses counted by the `constantUses` ratchet) and the `planned:<task>` reasons
in `scripts/fixed-constants.json`. A task removes every `planned:<its id>` entry and its ratchet rows; the
`constantUses` and `plannedConstants` baseline keys go when their last row does.

### B08 Board thickness: domain

**Size** L · **Depends on** B07, B19 · **Run** `npm run check`

**Handoff** [B08 board thickness](handoffs/B08-board-thickness-domain.md). Use sample studios for implementation and verification.

**Do.**
- Board thickness per zone follows D4: `carcassThickness`, `shelfThickness`, `drawerThickness` are the stock thickness
  of the zone's material, chosen among the stocks it comes in (`stocksOf`, B19: items with the same maker, code and
  surface; choosing a thickness swaps the zone's item for that stock), with today's values as fallbacks. Kitchens get it too:
  `wardrobePanelThickness` (`carcass.ts`) stops returning `PANEL` for kitchens.
- Move the board geometry and its readers to the resolved values. This includes wardrobe and kitchen geometry,
  the physical boards used by `pieceBoards`, Make stock geometry, and the engine build model. B09 migrates the
  remaining readers. Save any new per-piece value through the existing project codec and mapper so it survives reload.
  A shelf may use a different stock of the same carcass material. Record that explicit shelf SKU on the existing
  materials object, using the carcass zone and the same materials collection.
- **One source for board thickness.** After B01 the board entries (`make/board-parameters.ts`) and the `carcass.ts`
  accessors (`wardrobePanelThickness`, `wardrobeShelfThickness`, `wardrobeItemThickness`) each hold the same fallback
  logic; B01's baseline test proves they agree today. Make the accessors read the registry, so the logic lives once.
  This needs the import cycle B01 avoided (`kitchen-parameters.ts` imports `plinthOf` from `carcass.ts`) broken first,
  for example by moving `plinthOf` next to the kitchen entries. In the same change, the board entries' `appliesTo` asks
  the furniture module (`isKitchen`) instead of comparing `product !== 'kitchen'`.
- **A second cycle from B07.** `parameter-registry.ts` imports `parameter-limits.ts`, which imports
  `wardrobe/carcass.ts` (`fixedPanelThroughMm` reads `wardrobePanelThickness`) and `hardware/piece-hardware.ts`. Once the
  `carcass.ts` accessors read the registry, that is a loop. Break it in the same change: for example, the limits take
  the panel thickness as an argument, or the accessors move next to the board entries. Keep
  `fixedPanelThroughMm(design)` reading the piece's own carcass thickness.

**Acceptance criteria.**
- [x] The migrated board-geometry paths no longer read `PANEL`. Reduce their ratchet entries. B09 removes
      the remaining allowances outside the planner.
- [x] A kitchen base unit and a wardrobe in a 19 mm stock: `pieceBoards`, `buildModel` and `verifyPiece` give 19 mm
      boards, internal widths follow, and the live check finds nothing.
- [x] Choosing a material that has no 19 mm stock in a 19 mm piece is refused with a clear message.
- [x] Goldens, buildability and engine tests pass without re-recording.
- [x] The same B07 screw rule gives a filler front minimum of 14 mm with an 18 mm carcass and 7 mm with a
      25 mm carcass, using `fixedPanelThroughMm`.

*As built:* Low-level board thickness readers (`savedCarcassThicknessMm`, `carcassThicknessMm`, `savedShelfThicknessMm`, `shelfThicknessMm`, `savedDrawerThicknessMm`, `drawerThicknessMm`, `hasCarcass`, `hasLegacyWholePieceStock`, and centimetre helpers) live in the leaf module `src/domain/make/board-values.ts` (re-exported by `carcass.ts`), and `furnitureKind` / `isKitchen` moved to `furniture-module.ts` so `carcass.ts`, `parameter-limits.ts` and `parameters.ts` remain acyclic. `CARCASS_THICKNESS` and `SHELF_THICKNESS` extend to kitchen cabinets (`base`, `upper`, `tall`) alongside the new `DRAWER_THICKNESS` (`construction.drawerThicknessMm`, `boards: ['drawer-box']`, filtering out 6 mm bottom `nail` and `drawerLock` limits in `parameter-limits.ts`). Stock-backed selection (`src/domain/make/board-stock-selection.ts`) resolves offered siblings via `stocksOf`, persists explicit shelf SKUs in `materials.shelfDecorId` (checked with `sameBoardStock`), unlinks `linkedDecors` when carcass and front SKUs diverge, and validates multi-role material changes together. `CollectionSlot.assign` passes the resolved catalog item from `stampNewPiece` so explicit catalogs work without global installation. `cabinet-boards.ts`, `kitchen-design.ts`, `kitchen-fronts.ts`, `drawings/fronts.ts` and `drawer-box.ts` build from the resolved thicknesses while preserving the 16 mm legacy kitchen shelf fallback, legacy whole-piece numeric overrides, and independent fronts/backing on stock-backed carcass selections. Covered by `parameter-board-thickness.test.ts` and `parameter-board-thickness-catalog.test.ts`.

**Verify.** `npm run check`; new `parameter-board-thickness.test.ts`.

### B09 Board thickness everywhere else: drawings, Make, sketch, commands, studio, viewport, editor

**Size** L · **Depends on** B08 (B10 is merged into this task)

**Handoff** [B09 board thickness everywhere else](handoffs/B09-board-thickness-everywhere.md).

**Do.** A mechanical move once B08 has the source. One commit per layer, so each is reviewed on its own.
- Domain and application: migrate the remaining `PANEL` readers (and `PANEL as T` aliases, `SKETCH_BOARD = PANEL`, and literal `1.8` board thicknesses) in `src/domain/make/`, `src/domain/wardrobe/`, `src/domain/geometry/`, `src/domain/kitchen/`, `src/domain/engine/`, `src/domain/drawings/`, `src/domain/sketch/`, `src/domain/studio/`, `src/application/` (commands, projects, spec), and `src/infrastructure/serialization/`.
  `plinthAndBase` and the other details in `drawings/construction-details.ts` take the piece's values.
- Presentation: move `PANEL` out of `src/presentation/` (viewport builders, dimensions, overlays, resize, Sketch, editor gestures/guides, and the marketing page's preview). Keep `PANEL` in `wardrobe/catalog.js` for `src/domain/planner/*` only until B17 removes the planner's reads and refreshes `wardrobe-planner.js`'s hash (done: B17 retired it).
- Tighten `scripts/architecture/constant-uses.mjs` so aliased imports (`import { PANEL as T }`) are counted too. `constantUses` lists 50 non-planner files (113 lines) plus 4 aliased files at `b2c9a22e`.

**Acceptance criteria.**
- [x] `PANEL` ratchet is zero everywhere but the planner.
- [x] At 19 mm: cutting list, cut layout, drawings, Make steps and hole positions, and a sketched piece all use 19 mm.
- [x] At 19 mm the 3D boards, dimensions and fitting edges agree with Make (a test compares viewport board boxes with
      `pieceBoards`).
- [x] Public app screenshots unchanged.

**As built.**
- Added `DEFAULT_BOARD_MM = 18` (`src/domain/make/board-stock.ts`, classified in `scripts/fixed-constants.json`) and
  horizontal-divider datum helpers (`horizontalDividerUnderside`, `horizontalDividerOrdinate`,
  `horizontalDividerCenterOffset` in `src/domain/make/board-values.ts`, re-exported from `carcass.ts`), fixing the
  0.5 mm reload drift on canonical 19 mm dividers without `editorDivider` (`editor-mapper.ts`) and Sketch horizontal
  splits (`sketch-design.ts` / `sketch-read.ts`).
- Threaded resolved board thicknesses through `shared-board-spans.ts`, `dividers.js`, `sliding-access.ts`,
  `door-groups.ts` (+ `doorJoinAcross` for joined doors across 19/25 mm boards), `drawer-mechanism.ts`, `shape/*`,
  `kitchen/*`, `engine/physics/structure.ts`, `drawings/*` (including `plinthBoardThickness` preserving legacy 16 mm
  kitchen plinths and per-thickness D1–D5 details), `studio-fit.ts`, `domain/sketch/*` + `presentation/sketch/*`,
  `application/commands/*`, `project-codec.ts`, `presentation/viewport/*` (including 19 mm drawer boxes, plinth slabs,
  and `kitchen-run-renderer.ts` cache key), `presentation/editor/*`, and `presentation/marketing/home-figures.ts`.
- Tightened `scripts/architecture/constant-uses.mjs` to count aliased named imports (`import { PANEL as T }`), removed
  all non-planner `PANEL` entries from `scripts/architecture-baseline.json`, and added
  `tests/architecture/board-thickness-everywhere.test.ts`.

**Verify.** `technical-drawings.test.ts`, `make.test.ts`, `sketch*.test.ts`, `buildability.test.ts`,
`assembly-plan.test.ts`, viewport tests covering boards, `scripts/check-add-item-flow.cjs`, a Playwright screenshot at
19 mm.

### B10 Board thickness: viewport and editor

**Merged into B09.**

### B11 Plinth and base height

**Size** M · **Depends on** B07

**Handoff** [B11 plinth and base height](handoffs/B11-plinth-and-base-height.md).

**Do.** One `plinthHeight` for every kind (today `PLINTH` from the leg entry's `bottomGap` for wardrobes, and the
kitchen setting: one parameter, not two) and `plinthSetback` (today `KITCHEN_PLINTH_SETBACK`, `kitchen-units.ts`, from
the leg entry's `frontSetback`). `plinthOf` (`carcass.ts`, backed by leaf `plinth-values.ts`) reads the piece's saved
value. Keep `PLINTH` in `wardrobe/catalog.js` for `src/domain/planner/*` only until B17 removes the planner's reads (done: B17
retired it).
The run-wide edit stays a command writing every unit of the run (D1).

**Acceptance criteria.**
- [x] `PLINTH` ratchet is zero outside the planner; no `planned:B11` entry is left.
- [x] A wardrobe and a kitchen run at 100 mm and at 150 mm build, draw and pass the live check; the worktop follows.

**As built.**
- `src/domain/wardrobe/plinth-values.ts` (re-exported by `carcass.ts`, imports only the leg entry, `isKitchen`,
  `isFixture` and `kitchenUnit`) holds `DEFAULT_PLINTH_CM` (8 cm, the leg's `bottomGap`), `DEFAULT_PLINTH_SETBACK_CM`
  (6 cm, its `frontSetback`), `hasPlinth`, `hasPlinthSetback`, `plinthOf`, `plinthSetbackOf` and the saved readers. Both
  defaults are classified as parameter-backed; the file joins the configurability guard's construction files.
- `plinthHeight` applies to wardrobes, storage presets and kitchen floor units (`group: 'kitchen'`, so the wardrobe
  Size panel is unchanged). Kitchen ranges are the old ones; a wardrobe or storage piece ranges from its resize minimum
  (or its carcass alone, for a piece already shorter, such as the TV unit) to 300 cm, which gives 0–30 cm on every
  preset and narrows near 300 cm. `assign` moves the top and refuses a height the piece is not made in.
- `plinthSetback` (`business`/`piece`, 0–15 cm, at most half the unit's depth, `field: false`) applies to kitchen floor
  units. It is saved on the design (`EditorDesign`, `Wardrobe`, mapper, codec) and inherited by fillers and covers.
- Doors start above the piece's plinth; `shapeProblems`, `ceilingTop` (a wardrobe fitted under a room's ceiling), `createFromTemplate`, Sketch (`sketchInterior`, `layoutSketch`,
  `resizeFrame`, `baseLine`, `drawingFromSketch`, `SketchDrawing.plinthHeight`), the 3D frame of a shaped wardrobe,
  the image specification and the marketing elevation read the piece's plinth. Kitchen runs join a plinth only across
  equal finish, height and setback; the run plinth, vent grille, unit section, cutting list note and D2 detail use the
  unit's setback (D2 names a setback other than 60 mm in its title). The run renderer's cache key includes it.
- Wardrobe plinth rails keep their 4 cm setback (base methods are B28). Auto design still planned on `PLINTH` after B11.
  **What that broke:** `assign` raises the piece by the plinth's rise, so Auto design on a 15 cm plinth planned for the
  8 cm one and every fitting stood that much too high: the sections overflowed their clear interior by 7 cm at 15 cm and
  by 17 cm at 25 cm (the plinth minus 8 cm), and Make's check reported nothing. Fixed in B17: Auto design plans on the
  piece's own plinth and board.
- A plinth at 0.5 cm cannot be built (Make flags the drilling); the lowest real plinth height belongs to B28.
- A business range that leaves out the platform default now needs a default for each kind it applies to
  (`checkParameterChoice`); `joinery.json` gains the wardrobe plinth (12 cm) and kitchen board (19 mm) defaults.
- `KITCHEN_PLINTH_SETBACK` is gone with its `planned:B11` entries; six dead `PLINTH` imports are removed.
  `parameters.test.ts` and `parameter-limits.test.ts` compare a wardrobe's `plinthHeight` with the platform range rather
  than the pre-registry record, which held no range the piece had. Covered by `parameter-plinth.test.ts` and
  `parameter-plinth-catalog.test.ts`.

**Verify.** `kitchen.test.ts`, `kitchen-runs.test.ts`, `buildability.test.ts`, new parameter test.

### B12 Backs, setbacks and the groove lip

**Size** M · **Depends on** B07

**Handoff** [B12 backs, setbacks and the groove lip](handoffs/B12-backs-setbacks-groove-lip.md).

**Do.** Four parameters read through the piece, saved on `Construction` in millimetres (`backThicknessMm`, `backLipMm`,
`partitionSetbackMm`, `fittingSetbackMm`), with values in a leaf `wardrobe/back-values.ts` re-exported by `carcass.ts`:
- `backThickness` (today `BACK_PANEL`): the backing material's stock (D4), through a new `'back'` board-stock role and
  `resolveBoardStock` in the `'backing'` zone. It declares `boards: ['back']`.
- `backGrooveLip` (today `BACK_REAR_LIP`): it applies to every carcass piece and takes effect when the back is grooved.
  B58 moves it into the grooved method, keeping the key.
- `partitionSetback` (today `PARTITION_SETBACK`): the base board, and partitions where no hinged or glass door bears on
  them.
- `fittingSetback` (today `FITTING_SETBACK`): wardrobes and storage pieces. Kitchen shelves stay on `KITCHEN_SHELF`
  (B14).

The fallback reproduces today exactly: an old file's whole-piece stock still sets its back (`backThickness` does not
apply to such a piece); otherwise 6 mm.

*Checked against the code (2026-12-09)*:
- The switch from nailed to grooved happens only on that legacy path (`board-parameters.ts:126`). `backThickness`
  refuses a thick back on a nailed piece instead of switching it.
- The registry's own refusal message names no entry. "Naming the nail entry" is `parameterRange(...).limitedBy`.
- Choosing a backing finish today never changes the back's thickness, so an 8 mm SKU labels a 6 mm board. B12 makes the
  finish and the thickness agree.
- Readers that assumed a 6 mm nailed back give wrong numbers for grooved and legacy backs: `drawerExtension`,
  `interiorDepth`, `depthForFitting`, D4 and D5, `unit-detail`, and the 3D depth-shaped frame. B12 corrects them in
  one stated behaviour-change commit.

**Acceptance criteria.**
- [x] Ratchet zero for these constants; no `planned:B12` entry is left.
- [x] An 8 mm grooved back: the groove in Make, the cutting list and the interior depth follow and pass the live check.
- [x] `backThickness` declares `boards: ['back']`: with a nailed back, its range stops at 8 mm, limited by the nail
      entry, and more is refused (moved here from B07, which had no back parameter to test).
- [x] Default pieces give exactly today's depths, by test.

**Verify.** `make.test.ts`, `buildability.test.ts`, new parameter test, `npm run check`.

**As built.**
- Eighteen parameters. The four entries are in `make/back-parameters.ts` (`BACK_THICKNESS`, `BACK_GROOVE_LIP`,
  `PARTITION_SETBACK_PARAMETER`, `FITTING_SETBACK_PARAMETER`), `business`/`piece`, `field: false`. Their platform ranges
  are `BACK_CONSTRUCTION_MM` in `make-construction.ts`: back 3–40, lip 4–20, partition setback 0–30 and fitting setback
  0–50 mm. `constructionOf` keeps a saved value only when it is a whole number in range. `isDefaultConstruction`
  replaces the joints/back comparison in `make-commands.ts`.
- `back-values.ts` holds the defaults (6, 6, 5, 14 mm) and the readers: `wardrobeBackThickness`, `backLipOf`,
  `isGroovedBack`, `backFaceOf` (a grooved back's face is lip + back), `carcassRearFaceOf`, `partitionSetbackOf`,
  `partitionSetbackFor` (0 behind hinged or glass doors) and `fittingSetbackOf` (kitchen: 14 mm). `boardDepth`,
  `fittingDepth` and `besideInnerFrontDepth` take the rear face and setback as arguments, so no caller can forget them.
- `'back'` is a board-stock role. `withBackStock` / `chooseBacking` (`board-stock-selection.ts`): choosing a backing of
  another thickness on a stock-backed carcass sets `backThicknessMm` in the same undo step, or refuses outside the range
  (a nailed back: `… outside 3–8 mm`, `limitedBy.max: 'nail'`). The codec refuses `stockBacked: ['back']` whose backing
  SKU is not a backing at the saved back thickness. Drawer bottoms keep 6 mm and are labelled with a backing SKU only
  at 6 mm (`stockAt`); the cutting list names a back by its cut alone when the SKU's thickness differs.
- `backThickness` does not apply to a legacy whole-piece piece: its back follows the carcass (`wardrobeBackThickness`
  still reads 1.9 cm for a 19 mm file) and `pieceConstruction` has no `backThickness`. `baseDepthOf` is the base's
  envelope from the back's thickness, as `cabinetBoards` cuts it; Make's `backBoards` runs it to z 0 under a grooved back.
- Deviations from the handoff:
  - `BACK_JOINERY` (the groove's 6 mm engagement) is module-private in `back-construction.ts`, not `planned:B58`: the
    configurability guard refuses a new planned constant. B58 takes it from there.
  - A legacy whole-piece piece that chooses a backing finish of another thickness keeps today's behaviour, not refused
    (its back follows the carcass until it is made stock-backed), so the public app does not change.
  - The 3D badge minimums (`minFittingDepth`) read the rendered piece rather than the defaults.
  - Wardrobe inner drawers are sized from their inner front's face, not the piece's depth, so they do not follow
    `drawerExtension` (a d 57 cm wardrobe drawer is a 50 cm box with either back). Kitchen drawer units do. This was
    already so before B12.
  - D4 of every wardrobe with hinged or glass doors changes: the partition line is drawn flush, as the model builds it
    (it was drawn 5 mm back).
- Known, not changed: the regular 3D frame (not depth-shaped) draws from `cabinetBoards`, so a grooved back is shown at
  z 0..back without its lip. A business backing default reaches a kitchen unit only where its carcass has a backing at
  that thickness (joinery's `egger-u708-st9` has none: `missing-stock`, 6 mm back kept).
- The nail's reach is registry data: `NAIL_ENTRY.rules.minReachMm` (14) replaces the literal 1.4 in `make-joints.ts`
  (a board takes nails only where it reaches that far past the back's face).
- Covered by `parameter-backs.test.ts`, `parameter-backs-catalog.test.ts` and `back-readers-default.test.ts`.

### B13 Fronts: thickness and hinge choice

**Size** M · **Depends on** B07 · **Handoff:** [B13-front-thickness-and-hinge-choice.md](handoffs/B13-front-thickness-and-hinge-choice.md)

**Do.** `frontThickness` (the front material's stock, D4): extend the existing kitchen entry
(`kitchen-parameters.ts`, with B07's `boards: ['front', 'door']`) to every piece with fronts, so `DOOR.thickness`, the
kitchen setting and `kitchenFrontThickness`'s fallback are one parameter, read through a leaf `front-values.ts`. A
`'front'` board-stock role keeps the thickness and the front material together, as B12 did for the back. `DOOR` leaves
the code. Hinge choice follows the hinge variants' rules: a door at least as thick as the piece's thick-door hinge
takes (26 mm on the platform's) hangs on it, through a new `HINGE_RULES` entry and its `hinges` slot.

*Checked against the code (`cdcfebf`), 2026-12-09:*
- `DOOR.standoff` and `.gap` are the hinge entry's clearances, not a choice: no `frontStandoff` parameter. They stay
  hinge data, read through `doorStandoff` in `front-values.ts`.
- Overlays are already a collection (`FRONT_OVERLAYS_COLLECTION`); B20 opens the styles' lists. Nothing here.
- The thick-door variant was never picked by any rule, and hinge choice read neither thickness nor overlay.
- A new wardrobe starts at 1.6 cm (no materials), so a business range above it needs a wardrobe default (B11's
  lesson). The joinery fixture gets one, plus a 22 mm front stock for its kitchen default, which had none.
- Reveals, the kitchen reveal, inner fronts and the handle height moved to **B49**: each has its own saved field and
  readers, and two are bugs to fix first.

**Acceptance criteria.**
- [x] Ratchet zero for `DOOR`; no `planned:B13` entry is left (B49's constants are retargeted to B49).
- [x] 22 mm inset fronts with 2 mm reveals on a wardrobe: door sizes, hinge choice, drawings and Make follow and pass
      the live check, with a nailed 6 mm back.
- [x] A 26 mm door hangs on the thick-door hinge; a business's own thick-door hinge sets its own threshold.
- [x] Default pieces unchanged by test; a stamped joinery kitchen gets its 22 mm front stock.

**Verify.** `hinge-choice.test.ts`, `door-geometry.test.ts`, `door-styles-3d.test.ts`, `buildability.test.ts`, new
`parameter-fronts.test.ts`.

**As built.**
- `src/domain/wardrobe/front-values.ts` (a leaf, in `constructionFiles`): `savedFrontThickness` (none on a legacy
  whole-piece stock), `frontThicknessFallback` (kitchen: the front decor, else 18 mm; legacy: the carcass; another piece
  with materials: the front decor unless glass doors over a wooden front; else the hinge's 16 mm), `frontThicknessOf`,
  `doorStandoff` (the hinge's 12 mm standoff and 3 mm bumper, module-private) and `FRONT_THICKNESS_CM`, the parameter's
  platform range (0.4–5 cm, classified `parameter: frontThickness`). `DOOR` is gone from the code and the ratchet (99 to 97
  older entries); the home page's door study reads `frontThicknessOf({})`, still 16 mm.
- `FRONT_THICKNESS` (`kitchen-parameters.ts`) applies to kitchen units as before and to wardrobes and storage pieces with a
  carcass that are not a legacy whole-piece stock; it refuses the latter with `does-not-fit`. With offered materials it
  resolves the front material's stock (`resolveBoardStock`, zone `fronts`) and adds `'front'` to `stockBacked`
  (`withFrontStock`, `make/front-stock.ts`); without them it sets the thickness and drops the role when the front material
  is no longer that thickness. `setKitchenConstruction` passes the materials its `CatalogPort` offers when the role is set
  (`SceneCommandOptions.catalog`, the editor's catalog; no `activeCatalog()` in the application layer) and reports a
  `missing-stock` refusal. Choosing a front finish on a piece with the role (`keepFrontStock`, both the linked and the
  unlinked path of `applyBoardMaterial`) moves the thickness within `frontThicknessRange`, refuses outside it with the
  limit, and drops the role for glass. The codec refuses a `'front'` role whose front material is not a `fronts` material
  at the saved thickness. The cutting list names a door or front of another thickness than its material by its cut alone.
- `leafThickness`: glass leaves as before, a legacy stock's carcass, a leaf's own decor, else `frontThicknessOf`.
- Hinge choice: the platform `thick` variant has `boardThicknessMm: { min: 26, max: 28 }`; `HINGE_RULES` gains
  `thick` / slot `thick-doors` after zero and wide (so it replaces only the standard hinge), applying from the piece's
  thick-door hinge's minimum (`thickDoorFromMm`).
  `HingeLeaf.decorId` and the wider `HingeDesign` let it read the leaf's thickness. `pieceHardwareLimits` joins a leaf's
  thinner hinge to the thick-door hinge where their ranges meet (`hingesByThickness`): two records, one bounding below and
  one above, so the platform range stays 1.6–2.8 cm (upper limit now named "Thick-door hinge, 95°") and a 26 mm door does
  not shut the way back. Where they do not meet (joinery's blum-110 at 16–22 mm against the platform's 26), the range is
  the side the leaf stands on now.
- Joinery fixture: `frontThickness.defaults.wardrobe: 1.8`, an own `oak-22` (fronts only, 22 mm), kitchen fronts default to
  `b:joinery:oak` (stamped to `oak-22` at 2.2), and an own thick-door hinge `thick-23` (23–28 mm, offered without a
  default) to test D7's own threshold.
- Covered by `parameter-fronts.test.ts` and `parameter-fronts-catalog.test.ts`.
- Behaviour changes, measured:
  - `doorThickness` of a kitchen unit reads its saved value (2.2, was 1.8), and of a kitchen unit without materials 1.8
    (was 1.6). Drawings and Make of all 22 kitchen presets are byte-identical in both cases.
  - A wardrobe saved with `frontThickness` (older files; the 3D view already drew it) now cuts, draws and makes its doors at
    that thickness.
  - A legacy whole-piece wardrobe with a 26–28 mm carcass hangs its doors on the thick-door hinge, which it buys; at 30 mm
    the live check's finding names that hinge ("Thick-door hinge, 95° takes up to 28 mm board").
  - The cutting list labels a door or front whose material is another thickness by its cut alone (e.g. a kitchen at a
    saved 22 mm over an 18 mm decor: "Front 22", was "Front 22 · <code>").
  - Default pieces: drawings and Make of the default wardrobe, the editor's start piece and every kitchen preset are
    identical before and after (compared at each commit).
- Deviations from the handoff:
  - `kitchenFrontThickness` stays as a one-line wrapper, `frontThicknessOf({ ...d, product: 'kitchen' })`: its corner and
    run callers hold a unit's state typed without `product`, and a bare `frontThicknessOf` would give such a state the
    wardrobe fallback.
  - `hinges.ts` reads `frontThicknessOf` and the leaf's decor directly: `door-layout` reaches `hinges.ts` through
    `sliding-doors` and `front-styles`.
  - The front stock helpers live in `make/front-stock.ts`: `board-stock-selection.ts` would pass its 400-line limit.
  - `board-finish-command.ts` needed no new line: `isStockBacked` already sends a piece with any stock role, `'front'`
    included, through `applyBoardMaterial`.
  - The piece's range needed the joined hinge records above: with the thick-door hinge picked by thickness, the range of
    a 26 mm door would otherwise have been the thick hinge's 26–28 mm alone.

### B49 Fronts: reveals, inner fronts and handle height

**Size** M · **Depends on** B13

**Do.** The rest of the old B13, each value one parameter read through the piece (saved under `design.fronts`, in mm):
- `frontReveal`: `FRONT_REVEALS_MM` ([2, 3, 4]) becomes the platform range 2–4 mm, step 1, so the public picker shows
  the same three values. Its fallback is per kind: 2 on wardrobes, 3 on kitchens (`KITCHEN_REVEAL_MM`, from the hinge
  entry). `FRONT_GAP` (only the D-details' gap between units) reads the piece's reveal.
- `innerFrontGap` (`INNER_FRONT_GAP`, 3 mm), `innerFrontReveal` (`INNER_FRONT_REVEAL`, 3 mm, from the hinge entry) and
  the inner front's side gap (the literal 2 mm, duplicated at `cabinet-boards.ts:209` and `sliding-access.ts:107`):
  wardrobes and storage pieces only.
- `handleHeight` (`HANDLE_HEIGHT_MM`, 1000 mm): the door handle's height, not a length. `handlePlacement` takes it as
  an argument (six callers).
- The picker (`door-style-picker.ts`), the fronts codec (`fronts-schema.ts`, a literal union today), the agent API text
  and the `front-reveals` closed-list entry read the parameter's range.

*Found while splitting B13 (2026-12-09), to fix as the first commits:*
- A kitchen's reveal of 2 mm is lost on save: `savedFronts` drops 2 for every kind, and a kitchen reloads at 3.
  Measured: `kitchenReveal` 0.2 before saving, 0.3 after.
- `doorFit(kitchen).reveal` is the wardrobe default (0.2), so Make's kitchen hinge kinematics get 2 mm where the drawings
  cut 3.
- The kitchen 3D view draws handleless fronts at a 2 mm reveal (`furniture-parts.ts:47`) where the drawings cut 3.
- A wardrobe's inner drawer front is cut from the front material on a stock-backed carcass (`cabinet-boards.ts:194-196`)
  but drawn at the carcass thickness in 3D (`fitting-renderer.ts:86`, `cabinet-layout-renderer.js:239`): one reader.

*Decided by the orchestrator, 2026-12-10* (handoff `docs/handoffs/B49-reveals-inner-fronts-handle-height.md`):
- `frontReveal` stays saved at `fronts.reveal` (the key exists, D10). The four new values go on `Construction` in whole
  mm (`innerFrontGapMm`, `innerFrontRevealMm`, `innerFrontSideGapMm`, `handleHeightMm`), as `docs/adding-a-parameter.md`
  and B12 do, not under `design.fronts`, so the fronts schema and `savedFronts` do not grow. All five have
  `field: false`; the door-style picker stays the reveal's control and stays hidden for kitchens.
- Platform ranges: reveal 2–4 mm; inner front gap 1–10, reveal 2–6, side gap 1–5 mm; handle height 800–1200 mm, step 10.
  `handleHeight` applies to wardrobes and storage pieces only.
- Inner fronts keep the front material's thickness (never glass) and do not follow `frontThickness`.
- Also found while tracing: `withFrontSettings` writes a reveal of 2 on kitchens (stamping a front style hits it); a
  third copy of the inner side gap (`fitting-renderer.ts:140`); a glass front material cuts inner drawer fronts at 6 mm.
  B49 fixes these.
- Out of scope, recorded: kitchen handles are placed by `handlePlacement` in Make but by `HANDLE_REACH` in the 3D view
  (`kitchen-fitting-renderer.ts:43`), so a wall unit's handle is near the top in Make and near the bottom in 3D. A later
  door or kitchen task aligns them.

**Acceptance criteria.**
- [ ] Ratchet zero for `INNER_FRONT_*`, `FRONT_REVEALS_MM`, `FRONT_GAP`, `KITCHEN_REVEAL_MM`, `HANDLE_HEIGHT_MM`; no
      `planned:B49` entry is left; the `front-reveals` closed list is gone.
- [ ] A kitchen at a 2 mm reveal saves and reloads at 2; Make, drawings and 3D agree on every kitchen reveal.
- [ ] Default pieces unchanged by test, apart from the stated bug fixes.

**Verify.** `door-geometry.test.ts`, `front-styles.test.ts`, `kitchen-registries.test.ts`, `handle-positions.test.ts`,
`buildability.test.ts`, `golden.test.ts`.

**As built.**
- `front-values.ts` gains the leaf readers: `FRONT_REVEAL_MM` (2–4 mm, classified `parameter: frontReveal`),
  `frontRevealFallbackMm` (kitchen: the hinge entry's 3 mm; else 2), `savedFrontRevealMm`, `frontRevealMmOf`,
  `frontRevealOf` (cm), `frontRevealSteps` / `isFrontRevealIn` (a range's steps), `innerFrontFitMm` / `innerFrontFit`
  (gap 3, reveal the hinge's 3, side 2 mm), `handleHeightMmOf` / `handleHeightOf` (a kitchen always 1000 mm) and
  `innerFrontThickness` (today's drawings rule, never glass). No cycle: it needed neither `make/board-values.ts` changes nor
  the registry.
- `make/front-parameters.ts`: `frontReveal` (saved at `fronts.reveal`, applies to every piece with fronts, old whole-piece
  stocks included), `innerFrontGap`, `innerFrontReveal`, `innerFrontSideGap`, `handleHeight` (wardrobes and storage
  pieces). `Construction` gains `innerFrontGapMm`, `innerFrontRevealMm`, `innerFrontSideGapMm`, `handleHeightMm`, ranges in
  `FRONT_CONSTRUCTION_MM` (classified `parameter: innerFrontGap`); `constructionOf` keeps a value only on its range's steps,
  and `parameterSchema` now checks a whole-mm setting's step too (the handle height's 10 mm).
- Gone: `FRONT_REVEALS_MM`, `FrontRevealMm`, `isFrontReveal`, `DEFAULT_FRONT.revealMm`, `KITCHEN_REVEAL_MM`, `FRONT_GAP`,
  `kitchenReveal`, `INNER_FRONT_GAP`, `INNER_FRONT_REVEAL`, `HANDLE_HEIGHT`. `HANDLE_HEIGHT_MM` is read only as the
  `handleHeight` fallback. The `front-reveals` closed list and its migration owner are gone; the ratchet lists 90 older
  entries (97 before).
- Bugs fixed, by test (`front-reveals.test.ts`, `inner-fronts.test.ts`, `stamp-joinery.test.ts`): a kitchen at 2 mm saves
  and reloads at 2 (was 3); `withFrontStyle(kitchen, 'shaker')` writes no reveal; a default kitchen base has
  `doorFit.reveal` 0.3 and Make hinge `revealMm` 3 (was 0.2 / 2), cut 59.7 × 77.7 as before; a handleless kitchen's 3D
  front is 59.7 wide (was 59.8); inner drawer fronts are 1.8 in drawings, Make and 3D on the joinery wardrobe (3D drew
  1.9) and under glass doors with a glass front material (drawings and Make cut 0.6).
- D1 is keyed and titled by the units' reveal (`D1 Fronts at a joint · 18mm front · 3 mm reveal`); D2 and D3 draw with it
  and name it only when the kitchens use more than one.
- The picker's gap buttons follow `parameterRange(design, 'frontReveal')` (2, 3, 4 mm, markup unchanged). The fronts codec
  checks the reveal as a number on the parameter's steps, keeping its message; the agent JSON schema now says `number`
  with the values in its description (was an enum).
- Joinery fixture: `frontReveal` 2–4 with `defaults.kitchen: 2`.
- One `hasFronts(d, { legacy })` (`make/board-values.ts`) serves `frontThickness` (`legacy: false`: an old whole-piece
  stock's doors follow its carcass) and `frontReveal` (`legacy: true`: its reveal is its own). The picker and
  `setFrontReveal` share `frontRevealChoices(design)` (`construction/front-reveal-choices.ts`, outside
  `front-parameters.ts`, which `parameters.ts` imports).
- Known gap (decided by the orchestrator, 2026-12-10): under glass doors with a glass front material, an inner drawer
  front takes the right board thickness but still the glass material for its finish, in the drawings, Make and the 3D
  view. It was so before B49, and B49 fixed only the thickness. Out of scope; whoever next touches front materials
  (B20 material families) gives an inner front a non-glass material.

### B14 Interior: rail drop, hanging depth, cargo frames, kitchen shelves

**Size** M · **Depends on** B07

**Split** (decided by the orchestrator, 2026-12-10). Each fitting kind's size limits moved to **B50**: they need
parameters generated from the fitting entries (an extension of the parameter framework) and about 30 files of their
own. Handoff: `docs/handoffs/B14-interior-rail-cargo-kitchen-shelves.md`.

**Do.**
- **Parameters.** `railDrop` and `minHangingDepth` become parameters, in whole mm on `Construction`, read through a
  leaf `wardrobe/interior-values.ts`.
- **Kitchen shelves.** Their thickness is already the `shelfThickness` parameter (B08, D4). The "16 mm" is
  `LEGACY_KITCHEN_SHELF_MM`, for a kitchen with no materials, not `KITCHEN_SHELF`. Their insets
  (`KITCHEN_SHELF` in `drawings/cabinet-boards.ts`: 2 cm at the back, 4 cm at the front, 0.5 cm at each side, copied
  as literals in `viewport/furniture-parts.ts`) become `kitchenShelfBackGap` (now measured from the back's face),
  `kitchenShelfFrontInset` and `kitchenShelfSideGap`, read by one shelf span for the drawings and 3D.
- **The rail's radius** comes from the rail entry's own model.
- **The cargo frame's tier range, tall height, tier pitch and bracket heights** move onto `CARGO_MECHANISM_ENTRY`
  (D5, D7: they describe the mechanism, so a business's own frame brings its own); the retyped `100`s go.
- **Bugs fixed:**
  - Add item decides a rail's facing by a literal outer depth of 55 cm, so with a deeper back or setback it hangs a
    side-facing rail that the manufacturing check fails;
  - a back thicker than 20 mm runs into a kitchen shelf;
  - the cargo picker shows a basket count that is not built.
- **Out of scope:**
  - the 3D view draws pantry shelves that are never cut (the pantry is a known gap);
  - the planner's own rail drop and front-facing rule stay for B55 (the interior half of the old B17).

**Acceptance criteria.**
- [ ] Ratchet zero for `RAIL_DROP`, `MIN_HANGING_DEPTH`, `RAIL_RADIUS`, `CARGO_TIERS`, `TALL_CARGO_HEIGHT` and
      `KITCHEN_SHELF` outside the planner; no `planned:B14` entry is left.
- [ ] The three bugs, by test, with the handoff's numbers; the public defaults unchanged apart from the rail's 3D
      radius (1.2 to 1.25 cm).
- [ ] Both ends of each parameter's range build (`verifyPiece`).

**Verify.** `hardware.test.ts`, `rule-hanging-depth.test.ts`, `technical-drawings.test.ts`, `buildability.test.ts`,
`golden.test.ts`, `parameters.test.ts`, `tests/item-resize.test.cjs`.

**As built.**
- Five parameters in `make/interior-parameters.ts` (mm, `business`/`piece`, `group: 'boards'`, `field: false`), ranges in
  `INTERIOR_CONSTRUCTION_MM` (classified `parameter: railDrop`): `railDrop` 40–100 step 5 and `minHangingDepth` 450–600
  step 10 on wardrobes and storage pieces (`isCabinetPiece`); `kitchenShelfBackGap` 0–50, `kitchenShelfFrontInset` 0–80,
  `kitchenShelfSideGap` 0–10 on kitchen units with a carcass (`isKitchenCarcass`). The two predicates are exported from
  `make/board-values.ts`; `front-parameters.ts` and `kitchen-parameters.ts` use them instead of their own copies. No range
  narrowed: both ends of each give `verifyPiece` `[]` and an open assembly gate (`parameter-interior.test.ts`).
- Leaf readers: `wardrobe/interior-values.ts` (`railDropOf`, `minHangingDepthOf`, `railRadius` from the rail's model,
  `frontRailNeeds` from the rail entry's new `rules.frontFacingMm`, `railFacesFront`, `fittingDepthNeed`) and
  `kitchen/kitchen-shelves.ts` (`kitchenShelfFit`, `kitchenShelfSpan`). `railFacesFront` and `railFacing` live in the leaf.
  The chain `interior-values` → `door-layout` → `front-styles` → … → `parameters` is in the type graph only
  (`front-styles.ts` imports `KnownItems` with `import type`, erased under `verbatimModuleSyntax`): nothing cycles
  through `parameters.ts` at runtime (corrected by the orchestrator, 2026-12-10, from the B50 trace). Each of these
  modules loads first in a fresh process with its 28 `PARAMETERS`. `active-catalog.ts` stays out of the Worker graph.
- Gone: `RAIL_DROP`, `MIN_HANGING_DEPTH`, `RAIL_RADIUS` (carcass.ts), `CARGO_TIERS`, `TALL_CARGO_HEIGHT`, `KITCHEN_SHELF`;
  every `planned: "B14"` entry; `constant-uses.mjs` counts the planner's `RAIL_DROP` for B55 (was B17). The 3D rail is 1.25 cm (was
  1.2, the entry's side clearance). The rules types moved to `hardware/hardware-rules.ts` (hardware-types.ts was at its
  400-line limit); `CargoFrameRules` is `CARGO_MECHANISM_ENTRY.rules.cargo`, read by `cargoTierOptions`,
  `cargoTierCount`, `cargoBracketCount`, `isTallCargo` and `cargoTierRange` (the codec).
- Bugs fixed, by test: Add item faces a fixed rail by the clear depth (`rail-facing.test.ts`); a kitchen shelf's back gap
  is from the back's face (`kitchen-shelves.test.ts`, 25 mm back: z 3.9–54); the cargo picker marks `cargoTierCount`
  (`cargo-tiers.test.ts`). Found while building: the short and long hangs' entry `minDepth` (55 cm) is the old outer-depth
  rule again, so a side-facing rail with enough clear depth needs nothing more (`fittingDepthNeed`). Review round 1: Add
  item faces a new rail by `railFacesFront`; a rail already in the piece (a resize, `minHangingDepth`'s assign) is faced
  by `railFacing` / `faceRails`, front only where it is at least `frontRailNeeds().width` wide, else side-facing (the
  check reports it). Re-facing never removes a rail, and a side-facing rail short on clear depth needs the entry's 55 cm,
  as before B14 (`rail-refit.test.ts`).
- Differences from the handoff: behind sliding doors the tracks take ~10 cm of depth, so the facing is not the same as
  "outer depth < 55" there: from 55 to 65 cm Add item now hangs a front-facing rail where it hung a side-facing one the
  manufacturing check failed (critical). Open and hinged public pieces are unchanged at 53–57 cm. Add item's reach rule
  for rails (`add-suggestions.js`, a literal 6) reads `railDropOf` too.
- Known, not changed: the fitting and back setbacks (B12) do not re-face a piece's rails when set; a resize does. The
  3D view still draws pantry shelves that are never cut (the pantry is a known gap).

### B50 Fitting size limits from the fitting entries

**Size** M · **Depends on** B14 · **Handoff** [B50-fitting-size-limits.md](handoffs/B50-fitting-size-limits.md)

**Do.** The heights a workshop chooses for each fitting kind (`min`, `max` in `wardrobe/fittings.ts`) become parameters
generated from the fitting entries, so a new fitting brings its parameters with it.
- **Which kinds** (decided by the orchestrator, 2026-12-10): every fitting with an Add item `menu` and without the
  `appliance` trait, asked from the registry: 20 of the 28 kinds, 40 parameters. `void` is free space, not a workshop
  choice; appliance heights come from the appliance model (B57). Both keep reading their entry.
- **Generated parameters.** Two per kind (`<kind>MinHeight`, `<kind>MaxHeight`; whole mm, platform = the entry's
  `[min, max]` × 10, step 5; fallback the entry's), registered last, min before max. Saved as one record on
  `Construction` (`fittingHeightsMm: { [kind]: { min, max } }`, FITTINGS order). `appliesTo` is per product
  (`isCabinetPiece` / `isKitchenCarcass`), never per kitchen unit, because a business default must apply to the
  product's new piece. `assign` refuses a value that leaves an item of that kind in the piece outside the limits
  (`does-not-fit`).
  - The keys stay literal types (`defineParameter<const Key>` inside `flatMap` type-checks).
  - The project codec gets a generated sub-schema with min ≤ max.
  - `parameters.test.ts` and `business-profile.test.ts` generate the new keys. The B07 range table leaves them out
    (about 500 rows of entry data); a new test checks them.
- **Pair check** (decided by the orchestrator, 2026-12-10): a generic `atMost` field on `ParameterDefinition`; the
  business profile refuses a min default or choice above its max.
- **Readers.** A leaf `wardrobe/fitting-size-values.ts` imports only `fittings.ts` and `make-construction.ts`: nothing
  on the path of `sizes.js` or `kitchen-fit.ts` may import `parameters.ts` (that would be the first runtime cycle
  through the registry).
  - The rules gain `effectiveMax(k)`, and `effectiveMin` reads the leaf.
  - The raw highest-height readers take the rules or the design: `item-resize.js:22,188`,
    `mount-editor-bindings.js:174`, `inspector-presenter.js:380`, `item-commands.ts:253,342`,
    `kitchen-fit-commands.ts:46` (`:60` is a width), the pure `kitchen/kitchen-fit.ts` functions, `createKitchenCover`
    and `fitKitchenCarcassThickness`.
  - **Bug:** Add item (`item-commands.ts:21,165,297`) and Sketch (`sketch-fittings.ts:108`) do not clamp a new
    fitting's height to its maximum (drawer 15–20 gives 22). They clamp to `[effectiveMin, effectiveMax]`.
  - The move and fit checks keep reading only the lowest height: a move never changes a height.
- **Scope.** Widths and depths stay entry data. The planner (`plannerLimits`, `MODS` in `planner/`) is B55's (was B17's). A renamed
  fitting key keeps `formerKeys` on its generated parameters (D10): `FittingDef` gains `formerKeys`.

**Acceptance criteria.**
- [ ] `fittings.test.ts` checks every height-set kind's saved limits reach Add item, resize and the move and fit checks
      (`movement.js`, `fit.js`, the lowest height); `clearances.js` reads no size limit today.
- [ ] A business's narrower drawer heights (joinery 18–25) are offered in Add item and resize, and kept by the move and
      fit checks; Add item and Sketch never exceed the maximum.
- [ ] Public app unchanged: golden, buildability, saved-file hash, the B07 table.

**Verify.** `fittings.test.ts`, `parameter-fitting-heights.test.ts`, `technical-drawings.test.ts`,
`node --import tsx --test tests/item-resize.test.cjs tests/resize-target.test.cjs`.

**As built.**
- `fittings.ts`: `FittingDef.formerKeys`, `hasHeightSettings`, `HEIGHT_SET_KINDS` (typed `HeightSetKind`, derived from
  `FITTINGS` at the type level so the generated keys are literal: `'ovenMinHeight'` and `'drawerMidHeight'` are type
  errors) and `fittingHeightPlatformMm`. `Construction.fittingHeightsMm`, kept by `validFittingHeightsMm` in
  `constructionOf` (kinds with settings, whole mm on the step inside the entry, min ≤ max, FITTINGS order, nothing when
  empty). The leaf `wardrobe/fitting-size-values.ts` (`fittingHeightsOf`, `fittingMinHeightOf`, `fittingMaxHeightOf`,
  `savedFittingHeightMm`, `fittingHeightFallbackMm`).
- `make/fitting-size-parameters.ts`: `FITTING_HEIGHT_PARAMETERS` (40), `fittingHeightParameters(def)`,
  `fittingHeightKeys(kind)`; registered last. `appliesTo` by `fittingProduct` (`isKitchenCarcass` / `isCabinetPiece`).
  `atMost` on `ParameterDefinition`; `checkParameterPairs` runs in `checkParameters` (resolveCatalog) and as a
  section-level refine in the profile codec, whose entries are otherwise checked one at a time.
- Readers: `effectiveMin` / `effectiveMax` (sizes.js), `item-resize.js`, `mount-editor-bindings.js`,
  `inspector-presenter.js`, `setItemH` and stretch, `addHeight` / `addUnderSlope` / `editItem` (clamped to
  `[effectiveMin, effectiveMax]`), `smallestFront(design)` and `kitchenFitHeight(design, kind, free)`, `closeGaps`
  (`kitchen-fit-commands.ts`), Sketch's `addFitting`, `createKitchenCover`, `fitKitchenCarcassThickness`.
- Bugs fixed, by test: drawers saved at 15–20 cm, Add item gives 20 (was 22) and Sketch gives 20 in a 60 × 40 and a
  60 × 25 space (was 22 and 25); at 24–28 Add item gives 24 (`fittings.test.ts`, `sketch-fittings.test.ts`).
- Joinery stamps `drawerMinHeight` 180 / `drawerMaxHeight` 250 (wardrobe) and `cutleryMinHeight` 120 /
  `cutleryMaxHeight` 180 (kitchen) (`fitting-heights-joinery.test.ts`).
- Runtime graph: `parameters.ts` reaches 138 modules (136 before), none on a cycle through it, `make-construction.ts`,
  `fittings.ts`, `fitting-size-values.ts` or `fitting-size-parameters.ts`; `sizes.js`, `kitchen-fit.ts`, the leaf and
  `fittings.ts` do not reach `parameters.ts`. Each of those and `fitting-size-parameters.ts` loads first in a fresh process
  with 68 `PARAMETERS`. The Worker graph (556 modules) does not reach `active-catalog.ts`.
- Found while building: Add item on a wardrobe shelf puts in a shelf board (a divider), so the shelf's heights are not
  read there; `parameter-assign.test.ts` skips a generated height a new piece's own item does not fit (the base unit's
  74.4 cm cupboard under a cupboard lowest height above it), which `assign` refuses with `does-not-fit` by design.

### B15 Unit size limits

**Size** M · **Depends on** B07 · **Handoff** [B15-unit-size-limits.md](handoffs/B15-unit-size-limits.md)

**Split** (decided by the orchestrator, 2026-12-10). The first B15 held limits, default sizes, preset sizes, the wall
unit's height, the worktop overhang, end panels and the vent grille: several PRs of work with different readers. B15 is
now the limits; default sizes, preset sizes and the wall unit's height are **B51**; the worktop overhang, end panels and
vent grille are **B52**, and `WORKTOP`'s `planned` entry moves to B52 (end panels and the vent grille later
split to **B54**).

**Do.** Each size kind's narrowest and widest width, height and depth as parameters with the `business` level,
**generated from the size kinds** (B50's pattern): the wardrobe, and each `KITCHEN_UNITS` entry with neither `fixture`
nor `installation` (today base, wall and tall units). Six per kind, 24 today (`wardrobeMaxWidth`, `baseUnitMinWidth`,
…), whole mm, saved as one `Construction.sizeLimitsMm` record that names its kind, read through a leaf
(`furniture/size-limit-values.ts`, `narrowSizes`). `furnitureModule(design).sizes(design)` narrows today's range with
it, so every caller (resize commands, size fields and sliders, on-model pills, Fill the gap, placement) is unchanged.
The design spec and Sketch narrow their own wardrobe ranges with the same function.
- `FurnitureModule.newDesigns()`: a business default is accepted for a kind when the parameter applies to one of its
  new pieces (a wall-unit limit takes `defaults.kitchen`). The general fix, not a size special case.
- The catalog refuses a profile that offers a kitchen preset outside its own size limits (a 100 cm corner unit under a
  90 cm base maximum): the first catalog-wide check, run after every section has resolved.
- Storage pieces (`piecePreset`), fillers, end panels, sinks, hobs and wall shelves keep today's limits (see B53).

**Acceptance criteria.**
- [ ] Under `kitchen-studio` (base units 30–90 cm), base units stop at 30 and 90 cm when typed, dragged, filled or
      placed, with today's (silent) clamp; wall and tall units are unchanged.
- [ ] Under `joinery` (wardrobes at most 300 wide and 260 tall), the agent API and Sketch refuse a 320 cm wardrobe with
      today's messages and the business numbers; a chest keeps today's limits.
- [ ] Public app limits unchanged; no `planned:B15` entry is left (`WORKTOP` moves to B52).

**Verify.** `parameter-size-limits.test.ts`, `business-size-limits-*.test.ts`, `kitchen.test.ts`, `kitchen-runs.test.ts`,
`tests/resize-target.test.cjs`, `tests/size-slider-session.test.cjs`.

**As built.**
- `furniture/size-kinds.ts`: `SIZE_KINDS` (wardrobe, then `baseUnit`, `upperUnit`, `tallUnit` from `KITCHEN_UNITS` entries
  with neither `fixture` nor `installation`; keys typed from the registry, so `'sinkTopUnitMinWidth'` is a type error),
  each with its platform (the wardrobe's 20–600 × 60–300 × 15–90 from `cabinet-limits.ts`, `MAX_OUTER_HEIGHT` and the new
  `MIN_FITTED_HEIGHT`, which `resizeHeightMinimum` now reads; a unit's `sizes`), and `sizeKindOf`. `Construction.sizeLimitsMm`
  (`{ kind, w?, h?, d? }`, kept by `validSizeLimitsMm` in `constructionOf`: non-empty kind, positive whole mm, min ≤ max,
  axes in w, h, d order). The leaf `furniture/size-limit-values.ts` (`savedSizeLimitMm`, `narrowSizes`) ignores a record
  of another kind and a value outside the kind's platform, and never widens.
- `furniture/size-limit-parameters.ts`: `SIZE_LIMIT_PARAMETERS` (24), `sizeLimitParameters(kind)`, `sizeLimitKeys(kind)`;
  registered after `FITTING_HEIGHT_PARAMETERS` (92 parameters). `assign` refuses `outside-range` and `does-not-fit` (the
  piece's own size outside the new pair) and replaces a record of another kind. `FurnitureModule.newDesigns()`:
  `checkParameterChoice` accepts a default when the parameter applies to one of them and asks for one when any of them
  it applies to falls outside the range (`upperUnitMaxWidth` takes `defaults.kitchen`; a `tallUnitMinHeight` range of
  2000–2700 "needs a default: a new kitchen starts at 1500 mm").
- Readers: `WARDROBE_MODULE.sizes`, `KITCHEN_MODULE.sizes` (a cover unit keeps 5 cm and takes the saved maximum),
  `buildFromSpec` (against the stamped new wardrobe from `createEditorState`) and `sketchProblems`; `FurnitureDesign`
  carries the construction. Sketch's frame drag keeps the platform frame.
- `catalog/catalog-checks.ts`: `CATALOG_CHECKS`, run by `resolveCatalog` after every section; the first,
  `offeredPresetsFitSizeLimits`, refuses an offered kitchen preset outside its kind's business defaults for kitchens.
- kitchen-studio stamps `baseUnitMinWidth` 300 / `baseUnitMaxWidth` 900; joinery `wardrobeMaxWidth` 3000 /
  `wardrobeMaxHeight` 2600 (`business-size-limits-kitchen-studio.test.ts`, `business-size-limits-joinery.test.ts`).
- Runtime graph: `parameters.ts` reaches 141 modules (138 before), none on a cycle through it; `size-kinds.ts`,
  `size-limit-values.ts`, `furniture.ts`, both modules and `make-construction.ts` do not reach it. Each of the new files,
  `furniture.ts` and `kitchen-module.ts` loads first in a fresh process with 92 `PARAMETERS`. The Worker graph does not
  reach `active-catalog.ts` (`check:architecture`).
- Found while building: `addCabinet` placed a storage piece before giving it its preset, so the wardrobe limits it was
  stamped with held its placement (a 100 cm wardrobe minimum refused an 80 cm chest). `placeCreatedCabinet` now checks
  the piece as the preset it will be. kitchen-studio's new units now save a construction (their size limits), so
  `stamp-kitchen-studio.test.ts` expects that record instead of none.

### B51 Default unit sizes, preset sizes and the wall unit's height

**Size** M · **Depends on** B15 · **Handoff** [B51-default-unit-sizes.md](handoffs/B51-default-unit-sizes.md)

**Split** (decided by the orchestrator, 2026-12-10). The storage pieces' sizes and limits (`PIECE_PRESETS`), first
listed here, are **B53**: they come through another creator (`addCabinet` with `presetSize`) and need size kinds of their
own.

**Do.** What size a new piece starts at, as business values: each size kind's default width, height and depth
(today 200×230×60 for a wardrobe, 60×86×58, 60×70×35 and 60×215×58 for base, wall and tall units in `KITCHEN_UNITS`),
each kitchen preset's own size (lift 80×40, microwave 60×48, hood 60×40, cargo 30, corner 100, cargo-tall 40,
fridge-tall h 190: `kitchen-design.ts:17-40`), and the wall unit's height above the floor (142 cm, `elevation`).
- **Starting sizes are stamped, between the plinth and the limits** (decided by the orchestrator, 2026-12-10; this
  replaces "the size must reach the creator"). The stamp's plinth raises a piece and keeps its contents, so a size
  given to the creator would come out raised. B15's limits are stamped against the piece's size, so a size set after
  the stamp would make them skip wrongly. `<kind>DefaultWidth|Height|Depth` (12, generated from the size kinds) are
  registered after the fitting heights and before the size limits. Their `assign` is `FurnitureModule.startAt`, which
  re-shares a kitchen unit's contents over its new inside height and refuses a width its appliance is not made in. The
  appliance width rule moves from `kitchen-fit-commands.ts` into `kitchen/kitchen-fit.ts`.
- **A preset's own size and the wall unit's height are read at creation**: `<preset>PresetWidth|Height` (10, for the axes
  a preset declares) and `upperUnitElevation` (1). This is a new parameter kind, `readAtCreation`: business level only,
  no `assign`, no field, never saved. The kitchen command reads them through `catalog/starting-values.ts`. It passes a
  preset's size to the stamp as the piece's own value for the unit's starting size, so a preset's own size wins over
  the unit's. It gives the pose the business height.
- `placeNearKitchenRun` reads the placed cabinet's own `y`, so a duplicate keeps its original's height (a deliberate
  change to the public app). The wall shelf keeps its own 142 cm. The `elevation > 0` readers are unchanged.
- A starting size must lie inside the business's B15 limits: a second catalog check, and B15's preset check reads
  starting sizes.

**Acceptance criteria.**
- [ ] Under a test profile, a new base unit starts at its default size with its contents laid out for that height, a
      new wall unit hangs at the business height, and a preset keeps its own size unless the business sets one.
- [ ] A starting size outside the business's own limits is refused by the catalog.
- [ ] Public app sizes and placements unchanged, except a duplicated raised wall unit, which keeps its height.

**As built.**
- `furniture/starting-size-parameters.ts`: `STARTING_SIZE_PARAMETERS` (12, `<kind>DefaultWidth|Height|Depth`, stamped),
  `PRESET_SIZE_PARAMETERS` (10, `<preset>PresetWidth|Height`, the preset key camel-cased) and `ELEVATION_PARAMETERS`
  (`upperUnitElevation`, 1000–2000 mm), gathered as `STARTING_PARAMETERS` and registered between the fitting heights and
  the size limits (115 parameters; the 24 limits stay last). Keys are literal types. Whole mm, `business` level only, no
  field, `saved` none, fallback today's size (a new wardrobe's, the unit's, the preset's) or 1420.
- `readAtCreation` on `ParameterDefinition`: the business level needs `assign` or `readAtCreation`; a `readAtCreation`
  entry with another level, an `assign` or a field throws.
- `FurnitureModule.startAt` (both modules; shared rule `startingChanges` in `furniture-module.ts`). The appliance width
  rule moved to `kitchen/kitchen-fit.ts` (`widestKitchenWidth`, `limitWidth` calls it); `shareHeight` takes a clamp and
  `reshareKitchenContents` re-shares a unit's first bay over a new height with the piece's own fitting heights, and refuses
  (null) a height its contents, held to their lowest, overflow (an oven unit 70 cm high; review round 1).
- `catalog/starting-values.ts` (`presetStartingValues`, `startingElevation`, `presetStartingSize`) takes the resolved
  parameters it is given and does not import `active-catalog.ts`: the catalog checks read it while a catalog resolves,
  and `active-catalog.ts` reaches `catalog-checks.ts`, so a default `activeCatalog()` there would be a runtime cycle. The
  kitchen command asks `kitchenUnitStart(preset)` in `catalog/stamp.ts` (the active catalog), then stamps with
  `stampNewPiece(raw, undefined, start.own)`. `stampNewPiece`'s third argument `own` replaces the business default for
  those keys.
- `placeNearKitchenRun` reads the placed cabinet's `y`; a duplicated raised wall unit keeps its height.
- `CATALOG_CHECKS = [startingSizesFitSizeLimits, offeredPresetsFitSizeLimits]`; the furniture kind of a size kind is
  found from the registries' `newDesigns()`. B15's tests changed where B51 refuses earlier: `baseUnitMinWidth` 700 is
  refused by the catalog (the stamp's `does-not-fit` skip is kept covered with a 50 cm unit under a 600 minimum), and a
  wall-unit maximum height of 45 cm also reports the wall unit's own 70 cm start.
- joinery: `wardrobeDefaultWidth` / `wardrobeDefaultHeight` 2400, `baseUnitDefaultHeight` 920, `cornerPresetWidth` 900,
  `upperUnitElevation` 1500 (`business-starting-sizes-joinery.test.ts`); inline profiles and the public table in
  `parameter-starting-sizes.test.ts`.
- Runtime graph: `parameters.ts` reaches 143 modules (141 before), none on a cycle through it; the editor's command
  graph has the same single 3-module cycle as before, with none of B51's files on it. The Worker graph does not reach
  `active-catalog.ts`.

### B52 Kitchen worktop overhang, and sinks and hobs on the worktop

**Size** M · **Depends on** B07 · Handoff: `docs/handoffs/B52-worktop-overhang.md`

**Split** (decided by the orchestrator, 2026-12-10): the end panels' thickness and the vent grille went to **B54**.
Each needs its own trace (an end panel is a setting on its unit, a derived board and an explicit scene unit; a grille's
range follows the unit), and the worktop with the sink fix is one PR's worth on its own.

**Do.**
- The worktop's front overhang (`WORKTOP.overhang`, 2 cm, `kitchen-units.ts:63`) becomes `worktopOverhang`: whole mm on
  `Construction` (`worktopOverhangMm`, 0–60), business and piece level, no editor field, stamped on each new unit with a
  worktop, read through one `worktopOverhangOf` (`kitchen/worktop-values.ts`) by every reader (`kitchen-runs.ts:104`,
  `corner-widths.ts:48,123`, `plan-dimensions.ts:52,82`, `construction-details.ts` D3, `unit-detail.ts:199-200`,
  `kitchen-run-renderer.ts:88`). Units with different overhangs split a run, as unequal thicknesses do (decided by the
  orchestrator, 2026-12-10: one worktop has one front edge). Remove the `planned` entry.
- `worktopThickness`'s literal fallback 4 (`configured-materials.ts:117`) reads `WORKTOP.thickness`: one value.
- **Sinks and hobs** stand on the worktop under them, through one `worktopTopAt` (`kitchen/worktop-solids.ts`), when
  added, duplicated (`placeNearKitchenRun`) and moved (`WorktopPiece`). Found while writing B51 and confirmed at
  `04c7c55b`: under joinery (worktop top 96) a sink added with a drawer unit selected landed beside the run at 90 cm.

**Acceptance criteria.**
- [ ] Under a test profile: a new run's worktop overhangs by the business value in 3D, plan and drawings; units with
      different overhangs are two worktops.
- [ ] Under joinery a sink or hob added or moved over a run stands on its worktop (96 cm).
- [ ] Public app unchanged; no `planned:B52` entry is left.

**As built.**
- `worktopOverhang` (`kitchen/kitchen-parameters.ts`, right after `worktopThickness`; 116 parameters): whole mm 0–60,
  `business`/`piece`, `field: false`, saved as `Construction.worktopOverhangMm` (`KITCHEN_CONSTRUCTION_MM` in
  `MM_RANGES`, in the codec beside the kitchen shelf insets), fallback `WORKTOP.overhang * 10`. It and
  `worktopThickness` share one predicate, `hasWorktop` (a cabinet, not a sink or hob, whose unit has a worktop, so
  fillers and end panels too). B14's `saveField` / `savedField` moved to `make/construction-fields.ts` (a move commit);
  `back-parameters.ts` and `front-parameters.ts` call it too (review round 1, a move). `KitchenConstructionKey` leaves the
  overhang out: `setKitchenConstruction` sets the Size panel's cm values on the unit's state.
- Leaf reader `kitchen/worktop-values.ts` (`worktopOverhangOf`, cm; imports only `kitchen-units.ts`). Every
  `WORKTOP.overhang` reader goes through it (the table in the handoff); the run renderer's rebuild key reads it too, so
  a changed overhang redraws. `CornerCabinet.state` takes the `WorktopDesign` shape. `worktopThickness` falls back to
  `WORKTOP.thickness`. `WORKTOP` is classified `parameter: worktopOverhang`, `KITCHEN_CONSTRUCTION_MM` likewise; the
  `plannedConstants` baseline line is gone.
- `worktopTopAt(poses, point)` in `kitchen/worktop-solids.ts`; `placeNearKitchenRun` seats an `on-worktop` cabinet at
  each spot before `fits`; `WorktopPiece` overrides `aim`, and `move` (review round 2) so that onto a worktop at another
  height it rises first and moves across, or moves across and drops last, each leg through `resolveMove` with
  `options.from`. Under joinery a sink or hob added with a drawer unit selected stands at x 0, y 96; moved along the run,
  off it and back it stays at 96, and one move from beside the run at 90 puts it on the worktop at 96. In the public
  app, with a drawer unit on a 12 cm plinth (top 94) beside a base unit (top 90), an 80 cm sink moves 94 → 90 at x 70
  and back to 94 at x 0 in one move each; centred at x 60 it still reaches over the higher worktop, so it rests at 94.
  A height typed for a sink standing over a worktop is seated back on it. A plinth or worktop-thickness change on the
  unit under a sink carries it (`setKitchenConstruction`, as before B52); resizing that unit's height does not (a lower
  unit leaves the sink above it: Known limits in `furniture.md`, tested).
- joinery: `worktopOverhang { kitchen: 30 }` (61 deep). Tests: `worktop-overhang.test.ts` (public, mixed runs, saved
  file), `worktop-overhang-catalog.test.ts` (inline 30 mm), `worktop-overhang-joinery.test.ts`. The public range table
  gains `worktopOverhang` 0–60 on the twelve pieces with a worktop; golden, buildability and the hashes unchanged.
- Runtime graph: `parameters.ts` reaches 145 modules (143 before), none on a cycle; the command graph has the same
  single 3-module cycle as before. The Worker graph (427 modules) does not reach `active-catalog.ts`.

### B54 Kitchen end panel thickness and vent grille

**Size** M · **Depends on** B52 · **Handoff** [B54-end-panels-vent-grille.md](handoffs/B54-end-panels-vent-grille.md)

**Do.** The rest of the kitchen construction B03 left without the `business` level (split from B52, 2026-12-10).
Design decided by the orchestrator (2026-12-10); the handoff has the detail:
- **End panels.** Whether a panel is there stays as today (an explicit side width above 0, a legacy `endPanelSides`
  side, an End/Separator pane unit); how thick a panel *with no thickness of its own* is becomes a business value,
  `endPanelDefaultThickness` (whole mm 1–100, `business`/`piece`, no field). A kitchen carcass saves it as
  `Construction.endPanelThicknessMm`; on an End/Separator pane unit it is the pane's width `w` (a pane's thickness is its
  width). One reader, `endPanelWidthOf`, in a new leaf `kitchen/panel-values.ts`, replaces the carcass-board fallback in
  `sidePanelThickness`, `panelAtSide` and `endPanelDesign`; those move to the leaf, and `kitchen-runs.ts`'s `sidePanel`
  (a second copy of `panelAtSide`) goes. A pane added beside a unit takes the unit's value; a standalone pane is stamped.
  A typed side width still wins; `kitchen-construction.ts`'s partner syncing is unchanged.
- **Vent grille.** `ventGrilleWidth` (450–600 mm, the range of `VENT_GRILLE_ENTRY.sizesMm`) and `ventGrilleHeight`
  (10–300 mm), `business`/`piece`, no field, saved on every kitchen carcass. They never add a grille: when a person
  switches a grille on (one size typed on a unit with none), the other size takes the unit's saved value fitted to the
  unit (`grilleSwitchedOn` in `kitchen/ventilation.ts`). A unit that saves none (the public app) behaves as today.
- **Out of scope:** an end panel's thickness as a board stock (D4): a panel takes its unit's carcass material at any
  width up to 10 cm, as the Size field allows today, and a business value does not check the material comes in that
  thickness (a known gap for a later task); a grille on a unit without a fridge (the command accepts it today).

**Acceptance criteria.**
- [ ] Under a test profile: an end panel added to a unit takes the business thickness; a grille switched on takes the
      business size, fitted to its unit.
- [ ] Public app unchanged.

**As built.**
- `kitchen/panel-values.ts` (a leaf: `wardrobe/carcass` and types): `sidePanelThickness`, `endPanelThickness` and
  `panelAtSide` moved there from `end-panels.ts` (a move commit); `kitchen-runs.ts`'s `sidePanel` is gone and
  `jointReserve` calls `panelAtSide`. `endPanelWidthOf(d)` (cm): `construction.endPanelThicknessMm` / 10, else
  `wardrobePanelThickness(d)`; it is the fallback of a legacy `endPanelSides` side and of `endPanelDesign`'s width. A pane
  `endPanelDesign` makes drops `endPanelThicknessMm`, `ventGrilleWidthMm` and `ventGrilleHeightMm` from its construction.
- `endPanelDefaultThickness` (after `endPanelThickness`): mm 1–100 (`KITCHEN_CONSTRUCTION_MM.endPanelThicknessMm`),
  `business`/`piece`, `field: false`, fallback `wardrobePanelThickness * 10` (rounded). On a kitchen carcass it is
  `savedField` / `saveField('endPanelThicknessMm', isKitchenCarcass)`; on an End/Separator pane unit it reads and writes
  `w`. The pane anchored to a kitchen carcass takes `endPanelDesign(anchor.state, side)` unstamped (the anchor's own
  value, else its board); the standalone pane is stamped. Beside an anchor the parameter does not apply to (a filler,
  sink, hob or shelf) `addKitchenUnit` passes the stamped standalone pane's width (review round 1: under joinery a pane
  beside a selected filler was 1.8, now 2.2; public 1.8).
- `ventGrilleWidth` (450–600 mm, `VENT_GRILLE_WIDTH_MM` = `Math.min/max(...VENT_GRILLE_ENTRY.sizesMm)` in
  `make-construction.ts`, its own export so that `KITCHEN_CONSTRUCTION_MM` stays a literal numeric export)
  and `ventGrilleHeight` (10–300 mm), after `ventilationHeight`, on every kitchen carcass, fallbacks 600 and 100 mm.
  `grilleSwitchedOn(state, key, requested)` (`kitchen/ventilation.ts`) reads the saved size with `savedField`, fitted to
  `state.w` / `plinthOf(state)`; `setKitchenConstruction` sets the other size from it. All three are in the codec and
  left out of `KitchenConstructionKey`. 119 parameters.
- joinery: `endPanelDefaultThickness` 22, `ventGrilleWidth` 600, `ventGrilleHeight` 80. Joinery asks for a 19 mm
  carcass, but a kitchen unit's carcass stays 18 mm there (the stamp skips `carcassThickness` 19 as `missing-stock`), so
  the joinery test tells 22 from 18. Tests: `end-panels-vent-grille.test.ts` (public, saved file, guards),
  `end-panels-catalog.test.ts` (inline 25 mm), `end-panels-vent-grille-joinery.test.ts`. The public range table gains the
  three new rows; `parameter-assign.test.ts` lists `endPanelDefaultThickness` among the values that follow the carcass
  board. Golden, buildability and the hashes unchanged.
- Runtime graph (esbuild metafile, packages external): `parameters.ts` reaches 146 modules (145 before), none on a cycle;
  `make-construction.ts` → `kitchen-hardware.ts` closes none; the Worker graph (231 modules, 230 before, counted without
  packages) does not reach `active-catalog.ts`.
- Known gap (D4, for a later task): an end panel takes its unit's carcass material at any width up to 10 cm, and a
  business value is not checked against the stocks that material comes in. Not changed: a grille can be set on a unit
  without a fridge through the command; a business value never adds a panel or a grille; units made before a business
  set a value keep none.

### B53 Storage piece sizes and limits

**Size** M · **Depends on** B51 · **Handoff** [B53-storage-piece-sizes.md](handoffs/B53-storage-piece-sizes.md)

**Do.** The storage pieces (`PIECE_PRESETS`: chest of drawers, sideboard, TV unit, shoe cabinet) get size kinds of
their own, so B15's six limits and B51's three starting sizes are generated for each, as they are for a wardrobe and a
kitchen unit. Decided by the orchestrator (2026-12-10):
- The kinds are generated from `PIECE_PRESETS` and appended to `SIZE_KINDS`, keyed `${camelCase(id)}Piece`
  (`chestPiece` …), with a `preset` field. `sizeKindOf` gives a storage piece its preset's kind. 36 new parameters
  (155 in all), set under `defaults.wardrobe` (a storage piece is wardrobe furniture).
- A storage kind's platform is the wardrobe's, except its lowest height: the lower of 60 cm and the preset's height, so
  the TV unit (made 50 cm high, today held to 60 once resized) can return to 50. A storage piece's resize range keeps
  `resizeHeightMinimum` otherwise. The starting size is the preset's `size`.
- One creation path: `createPresetDesign(id)` makes the piece a storage piece before the one stamp
  (`createEditorState(preset?)`, `initialDesign(preset?)` in `addCabinet`). The creators pass only the preset
  (`presetChoice`), and the stamped size is the requested size for placement. The pretend-preset in
  `placeCreatedCabinet` goes. Reset stamps the piece as itself.
- `WARDROBE_MODULE.newDesigns()` adds one design per preset, so the catalog checks of B15 and B51 and the profile checks
  cover the new kinds with no list of presets.
- The size words leave the preset descriptions ("80 × 90 cm"): they copied `size` and would be wrong under a business.
  The card showing the business size waits for B63 (own presets; moved from B23, 2026-12-10).

**Out of scope.** Which storage pieces are offered (B23); own storage presets' kinds (B63); the Sketch catalogue's
storage templates at the registry sizes (B23); Auto design is unchanged.

**Acceptance criteria.**
- [ ] Under joinery, a new chest starts 100 cm wide and is held to 120; a new TV unit is 55 high; a wardrobe is
      unchanged.
- [ ] Public app unchanged: each preset's new design is deep-equal to before, from every creator; only a TV unit may be
      resized down to 50 cm.

**As built.**
- `furniture/size-kinds.ts`: `CamelCase` / `camelCase` moved here (a move commit). One kind per `PIECE_PRESETS` entry after
  the kitchen units (`chestPiece`, `sideboardPiece`, `tvUnitPiece`, `shoeCabinetPiece`; `SizeKind.preset`, `SizeKindKey`
  typed from `PiecePresetId`); `sizeKindOf` gives a storage piece its preset's kind (an unknown preset none). Platform:
  the wardrobe's, height from `Math.min(MIN_FITTED_HEIGHT, preset.size.h)`. `lowestHeightOf(kind, design)` is
  `resizeHeightMinimum`, replaced by the kind's lowest only when it reads 60: `WARDROBE_MODULE.sizes` (storage pieces only;
  a wardrobe keeps its own expression) and the limits' fallback read it. `registryStart` is the preset's size. 36 new
  parameters, 155 in all (12 starting sizes, 24 limits).
- One creation path: `createPresetDesign(id)` (`wardrobe/default-design.ts`) is a new design with the preset's size,
  `doors`, `presetProfile` and `piecePreset`. `createEditorState(preset?)` stamps it; the scene commands' `initialDesign`
  takes the preset; `addCabinet` builds `initialDesign(size.preset)` and hands placement the stamped `w`/`h`/`d` as the
  asked size. `presetChoice(id)` (`{ preset }` or `{}`) replaces `presetSize` at the Add sheet, `addPiece` and the starter
  link. `placeCreatedCabinet`'s pretend-preset is gone; `applyPiecePreset` is only the naming (`namePiece`). Reset calls
  `initialDesign(current.piecePreset)`.
- **A storage piece starts at its own size, which the stamp's plinth does not raise** (found while building: stamped at
  its own size, a joinery chest came out 94 cm high, raised by the 12 cm plinth, where it was 90 before B53, and the
  handoff asks for 90). `createEditorState(preset)` passes the stamp `own` values for the kind's three starting sizes,
  the business's else the preset's (`storagePieceStart` in `catalog/stamp.ts`, `storageStartingValues` in
  `catalog/starting-values.ts`), as B51 does for a kitchen preset's own size. Registered after the plinth, they bring it
  back to its size. In the public app this re-applies the size it has: the new designs are deep-equal to ffeb11b4's.
- `WARDROBE_MODULE.newDesigns()`: the new wardrobe, then `createPresetDesign` of each preset. The catalog checks and
  `checkParameterChoice` cover the kinds: `chestPieceDefaultWidth` 1300 over `chestPieceMaxWidth` 1200 is refused at
  `parameters.chestPieceDefaultWidth.defaults.wardrobe`, under `defaults.kitchen` "does not apply to this kind". No fixture
  or profile became invalid.
- The four descriptions lost their size words; the hover title reads "Chest of drawers · Drawers for a bedroom".
- joinery: `chestPieceDefaultWidth` 1000, `chestPieceMaxWidth` 1200, `tvUnitPieceDefaultHeight` 550 (a chest 100 × 90 × 45
  held to 120, a TV unit 55 high, a sideboard 180 × 75 × 45). Tests: `storage-piece-sizes.test.ts` (public, the four
  designs recorded at ffeb11b4 from each creator, saved files), `storage-piece-sizes-catalog.test.ts`,
  `storage-piece-sizes-joinery.test.ts`. The public range table leaves out generated parameters, so it is unchanged.
  Golden, buildability, assembly-plan, engine and the hashes unchanged.
- Runtime graph (esbuild metafile, packages external): `parameters.ts` 146 modules and the command graph 290, as before,
  with the same single 3-module cycle; `size-kinds.ts` reaches 40 (38 before: `piece-presets.ts`, `possessions.ts`) and no
  furniture module or parameter. The Worker graph (231 modules) does not reach `active-catalog.ts`.
- Out of scope, for B23: which storage pieces a business offers (the Add sheet lists every `PIECE_PRESETS` entry and
  ignores the `piece-presets` collection); own storage presets have no kind of their own (B63, split from B23, must give
  them one: the kind of the platform preset they are based on, or one generated from them); the Add cards showing the
  business size (B63; needs the starting size in `CatalogPort`); the Sketch catalogue's storage templates at the registry sizes
  (`sketch-catalog.ts`). Auto design plans whatever size the piece has.

### B16 Stock sheet

**Size** S · **Depends on** B06

**Do.** `stockLength`, `stockWidth`, `sawKerf`, `stockTrim` (`STOCK` in `make/stock-sheet.ts:7`), with the `business`
level. (The derived material thicknesses of `decor-catalog.ts` are stocks of materials, handled in B19.)

Handoff: [B16-stock-sheet.md](handoffs/B16-stock-sheet.md). Decided by the orchestrator (2026-12-10):
- The four are `business` and `piece` level, stamped on every new piece with boards (D3), and saved on
  `Construction` as `stockLengthMm`, `stockWidthMm`, `sawKerfMm` and `stockTrimMm`. They have no editor field.
- The cut layout, the split over a partition, the stock-size check, the passport, the quote's sheet area, the Cutting tab
  and the PDF read the piece's own sheet through one leaf reader, `stockSheetOf`. The server Worker graph reaches it, so
  it never reads the active catalog.
- The kerf takes a 0.1 mm step (a 3.2 mm blade), through one shared step rule (`onStep`).
- The passport lays out pieces with an equal sheet together.
- Sheet sizes per material (a decor sold in several sheet sizes) are a later extension of the materials collection (D4),
  not B16.

**Acceptance criteria.**
- [ ] Ratchet zero for `STOCK`.
- [ ] A 3050 × 1300 sheet with a 3.2 mm kerf changes the cut layout and the sheet count, and nothing else.

**Verify.** `make.test.ts`, `rule-stock-size.test.ts`.

**As built.**
- `stockLength` (1000–6000 mm), `stockWidth` (600–2200), `sawKerf` (1–10 in 0.1 mm steps) and `stockTrim` (0–50):
  `make/stock-parameters.ts`, generated from one table and registered after the interior ones (159 parameters),
  `business`/`piece`, `field: false`, saved as `Construction.stockLengthMm` / `stockWidthMm` / `sawKerfMm` / `stockTrimMm`
  (`STOCK_CONSTRUCTION_MM` in `MM_RANGES`, in the codec after `ventGrilleHeightMm`), fallback `PLATFORM_SHEET`'s value.
  They apply to every piece with sheet parts, `hasSheetParts` (not `isWorktopFixture`, a sink or hob; both in
  `kitchen/kitchen-units.ts`). The design-level "sink or hob" filters in `kitchen-construction.ts` and
  `installation-layout.ts` call `isWorktopFixture` (review round 1); `kitchen-storage.ts` tests each kind on its own and
  the `PlacedPiece` checks are left as they are.
- `STOCK` became `PLATFORM_SHEET: StockSheetSize` (a rename commit; `cutting-list.ts`'s labels `STOCK_LABEL`). The leaf
  reader `stockSheetOf(design)` (`make/stock-sheet.ts`, imports only `decor-catalog.ts`) gives each saved value, else the
  platform's. `fitsStock` and `cutLayout` take a sheet with no default; each laid `StockSheet` carries its `stock`.
  Readers: `cabinetBoards` → `overPartitions`, the stock-size rule (message and rule name the piece's sheet), the
  passport (`sceneLayout`: groups of pieces with an equal sheet in model order, numbered once, joined by `joinLayouts`;
  the yield sums each sheet's area), the quote's sheet m², Make's Cutting tab (`cuttingTab(layout, stock, …)`), saved
  files and PDF (`pieceCutLayout(piece, band)`, added because `make-view.ts` sits at the 400-line limit).
- One step rule, `onStep`, in a new leaf `construction/step-grid.ts` (not `field-descriptors.ts`: that file imports
  `parameter-limits.ts`, which reaches `make-construction.ts`, so importing it there would close a cycle);
  `checkField`, `validMmField` and `parameterSchema`'s `'mm'` branch use it. With a whole minimum and step it is exact
  (an integer multiple), so 800.0000005 mm is refused as before; only a fractional step keeps the 1e-6 tolerance.
- Ratchet zero: `PLATFORM_SHEET` is classified `parameter: stockLength` (and `STOCK_CONSTRUCTION_MM`); its
  `constant-uses` task, baseline counts and `plannedConstants` line are gone (with the values, not the readers: the
  reader itself names the platform sheet). B07's table gains the four rows on the 32 pieces with boards.
- Measured under an inline 3050 × 1300, 3.2 mm profile (`stock-sheet-business.test.ts`): a 120 × 200 × 60 wardrobe keeps
  its 8 parts and lays out on 3 sheets (62/40/56 %) where the public one takes 2 (70/38 %); at 200 × 230 × 60 one bay's
  back (2196 × 1976) is refused against 3030 × 1280 (9 boards), two bays split it (11 boards, the public piece 10).
- Runtime graph (esbuild metafile, packages external): `parameters.ts` 148 modules (146 before: `stock-parameters.ts`,
  `step-grid.ts`), none on a cycle; the command graph 292 (290) with the same single 3-module cycle; the Worker graph
  233 (231) does not reach `active-catalog.ts`.

### B17 Auto design reads the piece's carcass: board thickness and base

**Size** M · **Depends on** B09, B11 · **Run** `npm run check` · **Handoff** [B17-planner-carcass.md](handoffs/B17-planner-carcass.md)

**Split** (decided by the orchestrator, 2026-12-10). The old B17 had two parts, and they now ship in two PRs:
- **B17** (this task): the piece's board thickness and interior floor, read by both planners. That is `PANEL`,
  `PLINTH`, `BASE`, the planner's `h - 11.6`, and `SELECTION_RULES.panel/base/shelfSpan`.
- **B55**: the piece's interior, read by both planners. That is the rail drop, the depth rules, the long-hang
  minimum, the fitting heights, and `LIFT_TRAVEL`, `FLOOR_CLEAR`, `FOLD_T` and `DEFAULT_BOX`.

The old task covered two planners, five files with `PANEL`/`PLINTH` and a dozen hand-written interior rules. That was
more than one PR's worth, and the carcass half also fixes B11's raised-plinth overflow on its own.

**Do.**
- A leaf `planner/planner-carcass.ts` (`PlannerCarcass { panel, floor }`, `plannerCarcass(design)`,
  `PLATFORM_CARCASS`, `carcassOf(cfg)`, `interiorHeightOf(cfg)`).
- `plannerConfig()` carries `carcass`.
- `wardrobe-planner.js`'s `normalize` sets `c.panel` / `c.base`.
- The selection context takes `panel`, `base` and `shelfSpan` from the configuration instead of the frozen
  `SELECTION_RULES`.
- `bay-ceilings`, `daily-storage-composer` and `wardrobe-composer` read `carcassOf(cfg)`.
- `PANEL` and `PLINTH` leave `wardrobe/catalog.js`, and tests read the platform values from a fixture.
- **Refresh the `wardrobe-planner.js` hash** in `editor-baseline.json` in the same commit, with the reason.

**Acceptance criteria.**
- [x] Goldens unchanged at the defaults; a configuration with no `carcass` plans as the platform.
- [x] Auto design at 19 mm and a 120 mm base plans every wardrobe from 60 to 300 cm, and each result passes the live
      check and `verifyPiece`.
- [x] On a raised plinth (15 cm and 25 cm), no fitting rises above the clear interior of its section. Assert the
      geometry itself (the tallest fitting top against the section's ceiling), not only the live check, which did not
      catch the B11 overflow. Show that the same assertion fails on the base.
- [x] Ratchet zero for `PANEL` and `PLINTH`. Their `constant-uses` tasks, baseline entries and fixed-constants entries
      are gone.

**Verify.** `npm run check`.

**As built.**
- `planner/planner-carcass.ts` (cm): `PlannerCarcass { panel, shelf, floor }`, `plannerCarcass(design)` (through
  `wardrobePanelThickness`, `wardrobeShelfThickness` and `interiorFloorOf`), `PLATFORM_CARCASS` (1.8, 1.8, 9.8), `carcassOf(cfg)` and
  `interiorHeightOf(cfg)` (`h - floor - panel`: the planners assume a top board as thick as the carcass board; 218.4 at
  230 cm, today's `h - 11.6`). `PlannerConfig.carcass` is optional; `plannerConfig()` carries the piece's, so every Auto
  design call from the editor plans on it, and the planner service's cache key (the configuration's JSON) includes it.
  Neither planner reads a design or the catalog.
- `wardrobe-planner.js`: `normalize` sets `c.panel`, `c.shelf` and `c.base` (the floor); every former `PANEL` / `BASE`
  reads them (the seasonal compartment and a folded shelf's usable height subtract `c.shelf`, the bay widths `c.panel`),
  and the interior height is `interiorHeightOf(c)`. Its hash is refreshed in `editor-baseline.json`. The planner's own
  graph grows from 18 to 36 modules (`carcass.ts` and its readers), with no cycle.
- Selection planner: `SELECTION_RULES` loses `panel`, `base` and `shelfSpan`; `selectionContext(cfg)` has them and
  `shelf` (mm), with `shelfSpan = shelfSpanFor(shelf)`. Every horizontal board it places or measures (shelf splits, the
  upper shelf board, fittings' boards, the board under a folded stack or a box compartment) is `shelf` thick, as the
  editor makes it (`wardrobeDividerThickness`, the fitting renderer); sides, partitions, base and top are `panel`
  (review round 1: 25 and 30 mm shelves on a 19 mm carcass failed the live check, as 25 mm on 18 mm did before B17). Its
  readers are more than the handoff listed: also `selection-spaces`, `selection-recovery`, `selection-search`,
  `selection-modules`, `storage-compartments`, `storage-envelope`, `storage-fitting-limits`, `upper-shelf` and
  `selection-planner`. `boardRect` takes the board's thickness, and `compositionOf` the configuration.
- **Horizontal boards.** The editor saves a horizontal divider's ordinate as its underside + 0.9 cm whatever its
  thickness (`horizontalDividerOrdinate`); the selection planner wrote and read the board's centre. Equal at 18 mm; at
  19 mm every planned horizontal board sat 0.05 cm high and failed the live check. The planner now uses the same datum
  (`horizontalBoardAt`), identical in millimetres on the platform.
- `PANEL` and `PLINTH` leave `catalog.js` (with `LEG_ENTRY`); ratchet zero, their task, baseline and fixed-constants
  entries are gone. Tests read `tests/fixtures/platform-carcass.ts`; `configurability.test.ts` exercises the ratchet on
  `RAIL_DROP`; `scripts/planner-review.mjs` reads `carcassOf` / `interiorHeightOf`.
- Measured (`planner-carcass.test.ts`, 19 mm board): at 200 × 230 × 60 on a 15 cm and a 25 cm plinth, both bays of the
  first proposal end exactly under the top board (margin 0.00 cm); the same proposal on the base rose 7.2 and 17.2 cm
  above it. Every width from 60 to 300 cm on a 12 cm plinth passes the live check and `verifyPiece`, with shelves that
  follow the carcass and with 16, 25 and 30 mm shelves of their own. A part's own shelf thickness (`thicknessMm` on one
  fitting or board) is not planned: Auto design places parts without one.

### B55 Auto design reads the piece's interior

**Conditional (after the call)** (decided by the owner for the First customer milestone, 2026-12-10).

**Size** M · **Depends on** B17, B12, B14, B50 · **Run** `npm run check`

**Do.** Both planners take the piece's interior values from the planner configuration, as B17 does for the carcass:
- the rail drop (B14: `RAIL_DROP = 6`, `rail = top - 6` in `accessInfo`, the `+ 6` in `bound`);
- the hanging depth and depth rules, from the piece's back, lip and fitting setback (B12) and its `minHangingDepth`
  (B14). That covers:
  - `wardrobe-planner.js`: `d - 10` and `d - 8` in `GEO`, the front-facing rule `c.d < 55` in `item()`, and
    `c.d < 35`;
  - `selection-config.ts`: `rearDepth: 450` and `minDepth: 350`;
  - `selection-modules.ts:36,76`: `< 500` and `< 550`.
- the long-hang minimum, moved onto the piece (`longMin`, `FLOOR_CLEAR`, the editor's `WardrobePlanner.longMin` in
  `sizes.js:24`);
- each fitting's height limits on the piece (B50), read by `plannerLimits`, the `MODS` readers in `planner/` and
  `validate`;
- `LIFT_TRAVEL`, `FOLD_T` (and `SELECTION_RULES.foldThickness`) and `DEFAULT_BOX` (`storage-boxes.ts`), each made a
  parameter or classified as fixed with a reason.

- From B23 (recorded by the orchestrator, 2026-12-10): Auto design keeps to the offered fittings by dropping plans
  (`plannerTakes`), so a need that no offered fitting holds still drives the search and can leave no plan. Leave such
  a need out (or serve it with an offered fitting) so a business offering rails, shelves and drawers gets plans.

**Refresh the `wardrobe-planner.js` hash** in the same commit, with the reason.

**Acceptance criteria.**
- [ ] Goldens unchanged at the defaults. For each depth threshold, write it against the piece's usable depth
      (`d - backFace - fittingSetback`; 2.0 cm on the platform) so that the platform value equals today's.
- [ ] The planner reads the piece's rail drop, hanging depth and fitting size limits (B14, B50). Today:
  - `wardrobe-planner.js` keeps its own `RAIL_DROP = 6`, its front-facing rule (`:102`), and the long-hang minimum the
    editor reads through `WardrobePlanner.longMin` (`sizes.js:24`).
  - So a piece with another `railDrop` is planned on 6 cm.
  - Its rails face front by outer depth under 55 cm, whatever the piece's `minHangingDepth` or doors. The editor's
    `railFacesFront` measures the clear depth, behind sliding tracks too.
  - The two planners disagree on the long-hang minimum (168 vs 175 cm).
  - Auto design plans on each fitting's platform heights. B50 does not touch `plannerLimits` or the `MODS` readers
    in `planner/`, so it can propose a 15 cm drawer in a piece whose drawers are 18–25, and its validate
    (`wardrobe-planner.js:137`) checks the platform maximum.
  - The editor's long-hang minimum (`max(long min, WardrobePlanner.longMin(longDrop))`, 168 cm at the default drop)
    can exceed a business's long maximum, which leaves long hangs impossible to add. B55 moves that minimum onto the
    piece.
- [ ] With the joinery profile (drawers 18–25 cm), no Auto design proposal holds a drawer outside 18–25. With a
      `railDrop` of 8 cm, the planner's rail heights are 8 cm under each top.
- [ ] Ratchet zero for `LIFT_TRAVEL`, `FLOOR_CLEAR`, `FOLD_T` and the planner's `RAIL_DROP`. No `planned:B17` entry is
      left (`DEFAULT_BOX` included).

**Verify.** `npm run check`.

---

### B56 Registry finish-off: parameter groups, unique labels, values in the studio's unit

**Handoff** [B56 registry finish-off](handoffs/B56-registry-finish-off.md).

**Size** M · **Depends on** B16 (decided by the owner for the First customer milestone, 2026-12-10)

**Goal.** Every parameter is ready for a business to fill in and for the admin (B42): it sits in a real group, has a
label no other parameter uses, and shows in the studio's length unit.

**Do.**
- **Groups.** Today `ParameterDefinition.group` is `'kitchen' | 'boards'` (`construction/parameter-types.ts:45`): of 159
  parameters, 144 are `boards` and 15 `kitchen`. Make the groups a registry (key, label, order, help) that follows what
  a woodwork company sets: carcass, backs, base, fronts, interior, fitting sizes, unit sizes and starting sizes, kitchen
  worktop and panels, stock sheet (the worker settles the names from the entries). Each parameter names one group; the
  generated ones (B50, B15, B51, B53) take theirs from their generator. Readers of `.group`
  (`kitchen-construction-fields.ts` and the others) ask the registry, never a list.
- **Unique labels.** No two parameters share a label. Today `carcassThickness` and `shelfThickness` are both "Panel
  thickness". A registry test fails on a repeated label and names both keys.
- **Admin-ready entries.** A test walks every parameter: label, unit, help and group are present. Add the missing help.
  A test-only parameter reaches every consumer (stamp, profile codec, editor field where it has one) with no other code.
- **How a value is shown.** Each parameter says whether it is a length (shown in the studio's unit) or a board stock
  thickness (whole millimetres in every unit, D4): `measure: 'length' | 'stock'`. The kitchen Size panel's filter reads
  it instead of `group === 'kitchen'`.
- **Values in the studio's length unit.** The profile's `studio.lengthUnit` (`LENGTH_UNITS`: mm, cm, in) sets how a
  parameter's value is shown and typed. One presentation helper converts a value for display and back, rounded to the
  parameter's step; the domain keeps cm and mm. The editor's construction fields use it. The admin itself is B42.

**Acceptance criteria.**
- [x] Every parameter has a group from the group registry; no group is empty; the two catch-all groups are gone.
- [x] No two parameters share a label; the test fails on the base, naming `carcassThickness` and `shelfThickness`.
- [x] Every parameter has a label, unit, help and group; a test-only parameter reaches every consumer.
- [x] Under a studio in inches, `plinthHeight` 10 cm shows as 3.94 in and reads back as 10 cm; a board stock thickness
      (`carcassThickness` 19 mm) stays in whole millimetres in every unit, as the editor's board rows do today
      (corrected by the orchestrator while writing the handoff, 2026-12-10).
- [x] Public app unchanged: golden, baseline hashes, buildability.

**Verify.** `parameters.test.ts`, the profile and codec tests, `npm run typecheck:editor`.

**As built.**
- `measure` (`construction/parameter-types.ts`): `'length' | 'stock'`, defaulted by `defineParameter` from a new `stock`
  field (the board-stock role whose material stock the value is, `BOARD_STOCK_ROLES`): `'stock'` for a stock role saved
  in whole mm, else `'length'`. Stock: `carcassThickness`, `shelfThickness`, `drawerThickness`, `backThickness` and
  `endPanelDefaultThickness`, which sets `measure: 'stock'` itself and names no role: it is board stock shown in whole mm
  (D4), but nothing checks it against its material's stocks yet (B54's gap). Each role is named by exactly one parameter.
  `frontThickness` names the `front` role but is saved in cm, so it stays a length. `numberField` carries `measure`; the
  kitchen Size panel takes `p.field && p.measure === 'length'` (the same nine fields); the board rows take
  `data-fixed-unit` from the descriptor.
- Groups (`construction/parameter-groups.ts`, `PARAMETER_GROUPS`, `ParameterGroupKey`): carcass 3, backs 4, base 2,
  fronts 6, interior 5, kitchenUnits 10, worktop 2, stockSheet 4, fittingHeights 40, startingSizes 35, sizeLimits 48
  (159). The handoff's counts for the last two (23, 60) were from an older registry; the membership is as proposed.
- Labels: `shelfThickness` is "Shelf and divider thickness"; `parameter-labels.test.ts` names both keys of a repeat.
- Help: required on every entry (`defineParameter` refuses an empty label or help); the generators write it from a
  template with no article before the name ("The lowest height this business allows for the open shelf fitting."),
  with `nameInSentence`; the walk fails on "a" before a vowel. The stamp applies `catalog.parameters.list` (new on `ResolvedParameters`, registry
  order) instead of the platform's `PARAMETERS`, so a test registry's own parameter is stamped with no other code.
- `presentation/editor/parameter-display.ts`: `parameterDisplay`, `toShown`, `fromShown`. A step finer than `stepIn`'s
  floor that the unit still types (the 0.1 mm saw kerf shown in mm) keeps its own size.
- Tests: `parameter-measure`, `parameter-groups`, `parameter-labels`, `parameter-admin-ready`, `parameter-display`.

## Part 3: Every list a collection

### B18 Saved designs that know their catalog

**Size** M · **Depends on** B06 · **Run** `npm run check`

**Handoff:** [docs/handoffs/B18-catalog-aware-designs.md](handoffs/B18-catalog-aware-designs.md).

**Do.**
- One generic catalog-aware check in the project codec (`project-codec.ts`, `materials-schema.ts`, `fronts-schema.ts`,
  `design-spec-codec.ts`): every id belonging to a collection (materials, handle and accessory finishes, handles,
  hinges, front styles, overlays, piece presets, kitchen units) is validated through one `collectionId` helper against
  the **known** items of the lookup it is given (`knownItems(catalog)`, passed in from `src/app`; infrastructure never
  calls `activeCatalog()`). Ids the code owns stay compiled: fitting kinds, `product`, legacy finish names, and the
  fields later tasks move (`frontProfile`, `carriage`, `build` B20; `reveal` B49; `joints`, `back` B58; `template`,
  `shape` (B24 registered `wardrobe-shapes` and kept them compiled: a shape template is a generator, code, so a business
  narrows and renames shapes but never adds one, and saved ids keep every known shape); `basketStyle` B48).
- Businesses are isolated (D13): a design only ever opens under the business it was made with (B38 stores `business_id`,
  lists and shares per host), so the design file records no catalog and nothing handles another business's design.
- **Retire.** Retired items stay known and load, render and draw, but are not offered. A profile cannot drop an item an
  earlier published version offered unless it retires it (pure `checkRetirement` here; B37/B41 call it on publish).

**Acceptance criteria.**
- [x] Every existing fixture and golden loads and saves unchanged.
- [x] A design with a `b:joinery:` material (test-bound own item) saves and loads under `joinery`; the public lookup
      refuses it with the field path.
- [x] A retired item loads, renders and draws but is not offered.

**As built.** `knownItems(catalog)` and `platformKnownItems()` live in `src/domain/catalog/known-items.ts`;
`collectionId(known, collection, { zone? })` lives in `src/infrastructure/serialization/collection-id.ts`;
`checkRetirement(previous, next)` lives in `src/domain/catalog/retirement.ts`. Differences found in the code:
`frontsProblems` (`src/domain/wardrobe/front-styles.ts`) also checks `style`, `overlay`, `hingeKind` and leaf/sliding
decors inside the codec `superRefine`, so it now accepts an optional `KnownItems`; `ResolvedCollection` now exposes
`retired` and `isRetired(id)` and `ResolvedCollections` exposes `keys` so `checkRetirement` can distinguish retired
items from dropped ones; `MemoryProjectRepository` and `src/app/agent-api.ts` also accept/pass `known`.

**Verify.** `npm run check`; `editor-migration.test.ts`, `fronts-saving.test.ts`, new `catalog-codec.test.ts`.

### B19 Materials and their stock thicknesses

**Size** L · **Depends on** B18

**Handoff:** [docs/handoffs/B19-own-materials.md](handoffs/B19-own-materials.md).

**Do.**
- **Stocks (D4).** One item per stock, as today: the derived items (`-worktop-38`, `-backing-6`, `-backsplash-12`,
  `-compact-12`) stay items with their ids, because saved designs and profiles name them. The stocks of one board are the items with its code
  (maker, code, surface; unique per board today), listed by `stocksOf(items, id, zone?)` for B08 to choose among. A
  field pointing at another material cannot work: a choice from `materials` inside `materials` is a dependency cycle. Each item gets structured
  edge banding (`edgeBand: { thicknessMm, matching }`, set at its source, never parsed; the text stays for display).
- **Lookups.** `getDecor` reads the installed catalog's known materials through a leaf module (`installed-items.ts`) that
  only `installCatalog` sets, not `activeCatalog()`: the server worker reaches `getDecor` (through the AI image contract),
  and B06's guard forbids it to reach the active catalog. The server therefore sees the platform's items until B38.
- **Lists.** The Finish panel, decor browser, decor picker and sketch's glass fronts list the **offered** materials, given
  through one general `CatalogPort` (`offered(collection)`) built in `src/app` and passed down the path `features` takes,
  which B20 and B21 reuse; a designer palette shows only when all its materials are offered. Saving, stamping
  and the agent API accept any **known** material allowed in the zone.
- **Own materials** in the collection's fields: name, code, supplier (free text: the closed `BoardManufacturer` goes),
  surface, category (fixed options until B20), construction, zones (a new **multiple** choice field), thickness, edge
  banding, grain, colour, texture and swatch as `asset:` references, and the AI description
  (`aiPromptDescriptor`). Physics come from the category's defaults.
- **Files.** `CatalogSource.assets` is the business's file prefix; `build` receives `asset(ref)` and stores plain URLs,
  so every reader works unchanged and no reference can leave the prefix.
- **Substrates.** Add the `plywood` construction and substrate with cited density and stiffness. Solid wood waits for B00.
- Moved out: lazy loading of item details (D11) to B22, where large libraries arrive; the Finish panel screenshot under
  `joinery` to B35, the first task that can install a profile in the editor.
- Later (from B16): **sheet sizes per material**. B16's stock sheet is one size per piece (`stockSheetOf`); a decor sold
  in several sheet sizes (2800 × 2070 and 4100 × 2070) is a later extension of the materials collection's stocks (D4),
  read by `cutLayout` per decor instead of per piece.

**Acceptance criteria.**
- [x] Every derived id resolves to the same thickness, zones, appearance, edge text and substrate as before (a test over
      every one), and `stocksOf` groups it with its panel.
- [x] Under `kitchen-studio` the lists hold only its materials in every zone, and new pieces use its defaults. The public
      app's lists and palettes are unchanged.
- [x] `joinery`'s own oak (18 mm, with an 8 mm backing stock of the same code) is offered, renders with its texture from
      its asset prefix, keeps its grain in the cut layout, is named with its code in the cutting list and drawings, and
      is plywood to the engine.
- [x] A texture outside the asset prefix, a URL, or assets without a prefix is refused with the field path.

**As built.**
- Added `stocksOf(items, id, zone?)` (`src/domain/materials/material-stocks.ts`), structured `edgeBand: { thicknessMm, matching }` on `BoardDecorSKU` set at each source (`decor-base.ts`, `decor-factory.ts`, `decor-library.ts`, `decor-catalog.ts`), and deduplicated `'drawers'` in `decor-catalog.ts`.
- Added leaf module `src/domain/catalog/installed-items.ts` (`installedItems`, `useInstalledItems`), called only by `installCatalog` (enforced in `scripts/architecture/business-code.mjs`). Routed `getDecor`, `findDecor`, `front-styles.ts` and `sketch-design.ts` through it so `worker.ts` never reaches `active-catalog.ts`.
- Added `CatalogPort` (`src/domain/catalog/catalog-port.ts`), built in `src/app/audience.ts` (`appCatalog`) and passed through `editor.ts` → `design-workspace.ts` → `mount-editor.ts` → `editor-runtime.ts` → `mount-editor-bindings.js` → `bindings/cabinet.js` → `decor-picker.ts` → `material-panel.ts` / `decor-browser.ts` and `sketch-wiring.ts`. Updated `browseMaterials(items, zone, query, filter)`, `boardFinishGroups` / `withBoardFinish`, `offeredPalettes`, and `sketchToDesign` / `glassDecor` to take offered items / resolve known items.
- Added `multiple?: true` on `ChoiceFieldDescriptor` (and `z.array(z.string())` in `business-profile-codec.ts`), `assets?: string` on `CatalogSource` / `resolveCatalog` / `resolveCollection`, `{ asset(ref) }` build context (`OwnItemBuildContext`), `MATERIALS.ownItem`, and opened `manufacturer: string` (removing `BoardManufacturer` from `closed-lists.json`, `architecture-baseline.json` and `scripts/architecture/configurability.ts`).
- Added `plywood` construction (`CONSTRUCTIONS` in `decor-types.ts`) and EN 636 birch plywood substrate (`680 kg/m³`, `7450 MPa`, `creep: 1.3` from the Handbook of Finnish Plywood / UPM WISA & Metsä Wood datasheets) in `substrate.ts`, keeping thin plywood as `plywood` rather than `hdf`, and made `BOARD_EUR_M2` `Partial` in `price-list.ts`.
- Differences from the handoff: (1) `tests/architecture/collections.test.ts:153` asserted no real collection declared `ownItem` yet, and `tests/architecture/business-profile.test.ts:47,106` used `materials` to test collections without `ownItem`; those assertions were updated (`handle-finishes` now tests the no-`ownItem` path). (2) Adding `asset:` textures to `joinery.json` required passing `assets` in the four existing tests that resolve `joinery.json` (`business-profile.test.ts`, `resolve-catalog.test.ts`, `stamp-joinery.test.ts`, `features.test.ts`). (3) `scripts/architecture/configurability.ts:74` also listed `BoardManufacturer` in `namedDomainLists` and was updated alongside `closed-lists.json` and `architecture-baseline.json`. (4) `tests/architecture/stamp-creators.test.ts:23` matches the exact `sketchToDesign` line in `sketch-commands.ts` and was updated for the added `materials` argument.

**Verify.** `npm run check`; `decor-catalog.test.ts`, `decor-collection.test.ts`, `decor-textures.test.ts`, new
`business-materials.test.ts`.

### B20 Front styles: real geometry from their numbers

**Size** L · **Depends on** B18, B68, B69 (B68's offered-item check and B69's limits are reused here) · Runs alone

**Scope** (decided by the owner, 2026-12-11, from the product session's audit; confirmed in the orchestrator's
session). This replaces B20's earlier front-style text. Finishes, glass and families are B82, sliding-door choices B83,
and stock thicknesses B84.

**Goal.** A business offers its own front styles. Clients see real 3D geometry built from each style's numbers. Make and
the cut list name each front's style and numbers. Everything the cabinet depends on is right: thickness, grip, and
whether the style fits the door. No picture or texture stands in for a style.

**What exists** (audits at `7c7b90e` and `791b2843`, partly checked by probe scripts):
- **A style is 3D only.**
  - `front-style-geometry.ts:28-66` is the only reader of `frame`, `edgeProfileMm` and `grip` as geometry.
  - Make treats every front as one board. Slab, Shaker and Profiled give the same parts, cut list, holes, weight and
    price.
  - `.grip` is read only as a yes/no flag: `hardware-list.ts:72`, `piece-hardware.ts:69`, `make-hardware.ts:133`,
    `door-facts.ts:61`, `door-renderer.ts:185`.
- **Lookups read the platform list.**
  - `frontStyle()`, `withFrontStyle`, `withFrontOverlay` and `madeStyle` (`front-styles.ts:74,321,328,339`) read the
    platform `FRONT_STYLES`.
  - `door-style-picker.ts:1,36,40` lists `FRONT_STYLES` and `FRONT_OVERLAYS` directly.
  - Only `frontsProblems` (`:186-193`) asks the catalog.
  - `FRONT_STYLES_COLLECTION` and `FRONT_OVERLAYS_COLLECTION` (`front-collections.ts:13,20`) have no `ownItem`.
- **Disagreements.**
  - `hardware-list.ts:72` and `piece-hardware.ts:69` ignore a leaf's own `style`.
  - `material-schedule.ts:48` reads only the legacy `frontProfile`.
  - `cabinet-materials.ts:53` uses `frontStyle`, not `madeStyle`.
  - `front-surface.ts:13-26` draws a fixed 2 cm / 3.5 mm legacy ring on kitchen fronts (`furniture-parts.ts:62`) and on
    leaves that fall back to slab.
  - Kitchen rail fronts get a handle in 3D but none in Make, since handleless comes only from tip-on
    (`fitting-renderer.ts:78`).
  - A rail leaf too small for its grip gets a 3D handle (`door-renderer.ts:185`), but Make drills none.
  - Wardrobe drawer fronts (`fitting-renderer.ts:144`) and sliding leaves (`cabinet-boards.ts:244-251`) ignore style.
  - The fits-the-door rule lives only in presentation (`front-style-geometry.ts:34,39,45`).
- **Closed lists left:** `overlays` to `overlays@4` in `FRONT_STYLES`, and `frontProfile` (`materials-schema.ts:24`).

**Styles to support** (the geometry, then the numbers a business sets):
- **Slab:** flat board with an edge profile. Thickness; edge (square, R2, chamfer).
- **Shaker, routed from one board:** frame line and recessed panel. Stile, rail, recess, inner profile.
- **Shaker, 5-piece:** frame and inset panel. Same numbers.
- **Raised and fielded:** frame and raised panel. Frame width, panel edge profile.
- **Arched (cathedral):** frame with a curved top rail. Frame width, arch height.
- **Mock in-frame:** a groove round a slab. Groove inset, width, depth.
- **Tongue-and-groove / V-groove:** a repeated groove. Groove shape, width, depth, pitch, direction.
- **Fluted / reeded:** a repeated groove or half-round. Same numbers.
- **Slatted:** backing and repeated slats. Slat width, gap, depth, direction, backing.
- **Louvre:** frame and angled slats. Frame width, slat width, gap, angle.
- **Glass, mirror or cane in a frame:** frame and infill. Frame width, infill. The infill is a material from the
  `materials` collection (`glass_mirror` decors today), so glass stays a filter over materials (this settles B82's
  question).
- **Handle-less J-pull / routed grip:** edge, height, depth.
- **Aluminium frame, hinged:** profile and infill (wood, glass, mirror). A sliding aluminium leaf keeps its existing build
  (`SLIDING_LEAF_BUILDS`, `sliding-hardware.ts`; a collection in B83) and carries only its style's name. There is no
  second model of the same frame.

**Do.**
- **A front style is data:**
  - a geometry type, from a registry in code;
  - its numbers, as own-item fields with platform limits (min, max, step, unit, label, help; a range or a list per
    B69; admin-ready, rule 15);
  - one fit rule in the domain, shared by 3D and Make. For example, a Shaker becomes slab on a leaf too small for its
    frame. The fit rule's fallback is a style number.

  Slab, Shaker, Profiled and Rail move to this with no visible change. Their keys and saved designs are unchanged.
- **One division rule for repeated things:** count, pitch, and remainder at the ends. Its choices (where the remainder
  goes, keeping one rhythm across neighbouring doors) are style numbers, not code constants.
- **3D** draws every geometry above from its numbers.
- **Configurable as far as possible** (owner, 2026-12-11). Only the geometry types are code. Everything else is
  configuration:
  - which styles a business offers;
  - their numbers, limits and defaults;
  - the fit rule's fallback.

  The platform's own styles are the public app's catalog configuration too (B66). A business narrows a limit and never
  widens it.
  - An own style is a name, a code, a geometry and its numbers within limits. It is checked like own hardware (D7) and
    fixed under its id (B71).
  - It is offered per piece and per leaf (B68's offered-item check).
  - Defaults per slot (fronts), retiring and renaming follow the collection framework.
- **Make and the cut list** carry each front's style and numbers, for example "Door 596 × 716 × 22, Shaker 80/8". The
  front stays one part: Make does not set out its stiles, rails, slats, joints or machining.
- **Fix the disagreements** above by reading the made style everywhere.
- **Platform limits** need a checkable source (a maker's data sheet, or B00's real sheets). Until a limit has one, keep it
  wide and say so in the docs.
- **The handoff orders the commits**, each green on its own, and the orchestrator reviews them group by group:
  1. the style model, the fit rule and the division rule, with the four existing styles moved over unchanged (goldens,
     baseline hashes, `door-styles-3d.test.ts`);
  2. the disagreements;
  3. own styles in the collection framework;
  4. the new geometries in groups: grooves; slats and louvres; frames with infill; raised-and-fielded and arched;
  5. Make and the cut list.

**Not in the task:** setting out a front's own parts, joints or machining; curved, bent or carved fronts; printed, foil or
embossed surfaces (these are materials); a face frame (part of the carcass, not the front).

**Acceptance criteria.**
- [x] The test business's own Shaker 80/8, a slatted front and a glazed frame front show only in its studio, and are
      drawn from their numbers. Make lists them with their style.
- [x] On every leaf, in wardrobes and kitchens, 3D, Make and the hardware list agree on style, grip and handle.
- [x] Slab, Shaker, Profiled and Rail look as before: goldens, baseline hashes and `door-styles-3d.test.ts` unchanged.
      Their keys and saved designs open unchanged.
- [x] An own style's number outside its geometry's limits is refused, with the field and the limit named.
- [x] A test-only geometry number added to a style reaches every reader with no other code.
- [x] `minimal` offers one front style, and its door picker shows only it.
- [x] The closed-list ratchet has no front style or overlay entry left.
- [x] No style key, number or limit is written outside the registry's platform entries and the business profile. The
      architecture check enforces this, as it does for the other registries.

**Verify.** `front-styles.test.ts`, `fronts-saving.test.ts`, `door-styles-3d.test.ts`, `buildability.test.ts`,
`golden.test.ts`, the hardware-list and material-schedule tests, Make's tests.

**As built** (PR #96, `0fa46b1740dec7e96cdd8b1ef58f18003d9cd85b`, 7 review rounds):
- **Geometries in code, styles as data.** `FRONT_GEOMETRIES` (`wardrobe/front-geometries.ts`, families in
  `front-geometries-*.ts`) holds eleven geometries: slab, shaker, grip, mock-inframe, grooved, slatted, louvre,
  framed-infill, aluminium-frame, raised and arched. Each has its number fields with platform limits ("wide until
  sourced"), `fits`, `overlays`, `grips`, `label`, `describe` and `infill`. A style (`FRONT_STYLES`, or a business's own
  item) is a geometry plus its numbers. Two rules are shared by every geometry: `fittedStyle` (a leaf too small for its
  style is made in its fallback) and `divideRun` (whole-millimetre runs; a `row` rhythm keeps one grid from the piece's
  left edge).
- **One made style for every reader.** `made-fronts.ts` (`frontMadeStyle`, `pieceFront`, `frontGrips`, `styleLabel`,
  `frontStyleMark`) is read by 3D, Make, the hardware list, piece hardware, door facts and the material schedule. A
  drawer front's style is decided on the board Make cuts (`drawings/drawer-fronts.ts`), in its own decor. Front boards
  carry `styleKey` / `styleLabel`: Make, the cut list, CSV and PDF name them `Door, Shaker 80/8`, and the schedule lists
  only styles a front is made in.
- **3D.** `FRONT_BUILDERS` has one builder per geometry (`viewport/front-*-3d.ts`). Kitchen fronts, drawer fronts and
  sliding board leaves are drawn in their style. A mirror infill is drawn as a mirror, and the micro-Shaker ring is gone.
- **Own styles.** `FRONT_STYLES_COLLECTION.ownItem` is built in `front-style-items.ts`. A generic `when` on fields
  (also on a multiple choice) is checked by `checkFieldValues`. `frontStyle()` reads installed items, so a style id the
  catalog does not know is made as the platform slab. The picker is built from the catalog (`front-style-art.ts`).
  Joinery offers Shaker 80/8, Slatted oak and Glazed frame; minimal offers Shaker alone.
- **Guards.** `check:architecture` rule 10 (`scripts/architecture/front-styles.mjs`) refuses style or geometry keys and
  style numbers read by name outside the registry, the geometries and their drawings. The fronts-schema `build` and
  `carriage` closed lists now open B83.
- **Fixed on the way.** Make drills an integrated appliance door's handle, and 3D draws a laundry basket's pull.
- **Not fixed (not B20's).** Make cuts the laundry-cleaning 163 cm cupboard as two stacked doors; 3D draws one.
- **B82 inherits:** a style's `infill` is a material accepted on fronts, so glass stays a filter over materials. Own
  finishes and material families should add data, not geometry.

### B82 Own finishes, material families and glass

**Size** M · **Depends on** B20 (split from B20 by the orchestrator, 2026-12-11) · Handoff: `docs/handoffs/B82-own-finishes.md`
(traced at `090ad2d6`; its Decisions settle the four questions below)

**What exists.**
- `HANDLE_FINISHES_COLLECTION` and `ACCESSORY_FINISHES_COLLECTION` exist (`material-collections.ts:96,104`), with no
  `ownItem`. `handles-panel.ts:14,48,52,76` and `sliding-doors-panel.ts:169` still list the platform finishes.
- There is no `material-families` collection. `MATERIAL_FAMILIES` (`decor-types.ts:44`) feeds the own material's fixed
  `category` options (`material-collections.ts:22,30`). `CATEGORY_PHYSICS` (`decor-factory.ts:20`) is keyed by
  `DecorCategory`.
- Closed lists left:
  - `HANDLE_FINISHES` (`handles.ts`)
  - `ACCESSORY_FINISHES` and `LegacyFinish` (`configured-materials.ts`)
  - `DecorCategory` (`decor-types.ts`)
  - the legacy `f` and `finish` enums (`project-codec.ts:80,153`)
  - `glass` (`sketch-schema.ts:14`)

**Do.**
- **Own items.** A handle or accessory finish by name, code and colour or texture. A material family by name.
  - The pickers show only offered items, read through `CatalogPort`.
  - Every lookup by id asks the installed catalog's known items (`installed-items.ts`).
  - The own material's `category` reads the `material-families` collection, with the same ids. A family's physics stays
    keyed by the platform family it is based on.
- **Decide and record:**
  - Glass stays a filter over materials (decided by the owner with B20's scope, 2026-12-11): B20's framed glass, mirror
    and cane fronts take their infill from the `materials` collection. B82 opens the `glass` sketch list accordingly.
  - Whether the trouser rack's darker steel (`trouser-renderer.ts:63`, `#b4b8bd` against the catalog's `#b9bdc2`) is on
    purpose. Then read the catalog.
  - Whether push-to-open (`handleless_tip_on`, a handle choice stored as a finish) stays one.
  - Classify the legacy saved-design enums (`LegacyFinish`, `f`, `finish`): either as platform with the reason "maps
    designs saved before the catalog", or opened.

**Acceptance criteria.**
- [x] The closed-list ratchet has no finish, glass or family entry left, except legacy mappings classified as platform
      with their reason.
- [x] `joinery`'s own handle finish shows by its name in Doors & handles, renders in its colour and is named in the
      hardware list.
- [x] An own material family shows in the own material's category options and is refused where it is not known.

**Verify.** `handles.test.ts`, `material-collections` tests, `fronts-saving.test.ts`.

**As built** (PR #97, `964f7dd70a2e0d5edef81b413dbfcd5173b4ee58`, 3 review rounds):
- **Build context.** `OwnItemBuildContext.item(collection, id)` gives an item of a collection the entry's choice fields
  name, resolved first by `resolutionOrder`; `undefined` in the shape check. Generic (`own-item-build-context.test.ts`).
- **Families.** `material-families` (platform: the eight, each based on itself; own: `name`, `basedOn`). An own material's
  `category` and an own style's `decors` choose from it. `BoardDecorSKU.family` is the own family; `category` stays the
  base family, so every behaviour read is unchanged. `madeIn` replaces the five `decors.includes(category)` sites.
- **Finishes.** `sheen` (`FINISH_SHEENS`) and `frameColour` on the platform entries; own items on `handle-finishes` and
  `accessory-finishes`; `findHandleFinish` / `findAccessoryFinish` with `handleFinishDef` / `accessoryFinishDef` (an
  unknown id draws as the first finish); string ids; `HANDLE_FINISHES` and `ACCESSORY_FINISHES` deleted. Push to open
  goes through `resolveHandle(...).none` and shows only where offered. The three platform accessory finishes are `satin`
  (the fittings always drew at one sheen), and a platform accessory finish keeps its old words in the schedule.
- **Visible change.** The trouser rack's steel draws the catalog's `#b9bdc2` (was `#b4b8bd`), keeping roughness .4 and
  metalness .6.
- **Glass.** `isMirror` (`decor-types.ts`) is the one rule; `glassDecor`, `glassKind` and `isMirrorSku` use it. Every
  `glassDecor` caller passes the business's offered materials (the catalogue offer check passes none on purpose).
- **Ratchet.** `DecorCategory`, `LegacyFinish`, `f`, `finish` and the sketch's `glass` are classified platform; the platform
  styles' `decors` lists are classified platform once `material-families` is registered.
- **Fixtures.** joinery: Smoked bronze (its wardrobes' handle-finish default), Oiled wood, an oiled walnut in it.
- **Tests:** `own-item-build-context`, `material-families`, `finish-looks`, `own-finishes`, `own-mirror`,
  `business-finishes-joinery`.
- **Review fixes.** Doors & handles keeps a piece's finish it no longer offers (its dot first, as the leaf popover
  does); a platform accessory finish is told by its key; `isMirror` is the one name (`isMirrorSku` is gone).
- **B83 inherits:** the sliding pull's colour reads `handleFinishDef` (`sliding-doors-panel.ts`); a sliding leaf's
  frame colour is the handle finish's `frameColour`.

### B83 Sliding-door choices become collections

**Size** S · **Depends on** B20 (split from B20 by the orchestrator, 2026-12-11)

**Handoff:** [docs/handoffs/B83-sliding-choices.md](handoffs/B83-sliding-choices.md) (written by the orchestrator at
`1a3cead9`). Decided by the orchestrator (2026-12-11): leaf builds are a platform-only collection
(`sliding-leaf-builds`); panel layouts a collection with own items (`panel-layouts`: a name and transom heights);
carriages and track counts are narrowed through `sliding-systems`, not a new collection; one `slidingStart` rule
decides the build and gear a piece starts sliding on; the glass swatches show the offered glasses.

**What exists.** `SLIDING_SYSTEMS_COLLECTION` (`front-collections.ts:66`) covers the track systems, with no slot ("no
slot until B21 decides"). `SLIDING_CARRIAGES` (`sliding-doors.ts:89`), `SLIDING_LEAF_BUILDS` (`:95`) and
`PANEL_LAYOUTS` (`:250`) are separate constant lists. They are read by `sliding-doors-panel.ts:66,68,73,155` and
`sliding-commands.ts:92`. The closed lists left are `build` and `carriage` in `fronts-schema.ts:25-26`. B82 moves the
panel's pull colour (`sliding-doors-panel.ts:169`) to `findHandleFinish`; re-trace the panel after B82 merges.

**Do.** Carriages, leaf builds and panel layouts become collections, so a business without aluminium frames does not
offer them. The panel shows only offered items. Commands refuse an item that is not offered (B68's check). Saved
designs keep opening.

**Acceptance criteria.**
- [x] A fixture that retires the aluminium leaf build shows no aluminium choice, and a saved aluminium leaf still opens.
- [x] The closed-list ratchet has no sliding-door entry left that is not classified as platform.

**Verify.** `sliding-doors*.test.ts`, `fronts-saving.test.ts`.

**As built** (PR #98, `bcd0975d3987ad4682d706708bf87474d12fc73b`, 3 review rounds):
- **Collections.** `sliding-leaf-builds` (platform only, no slot) and `panel-layouts` (own items: `name`, `transoms` as a
  `list` of `heightPercent`; `PanelLayoutDef`, `PanelLayout` a string; checked by `panelLayoutProblems`), appended to
  `COLLECTIONS`. `FieldUnit` gains `%`. Carriages and track counts are narrowed through `sliding-systems`.
- **Rules** (`sliding-doors.ts`): `offeredSlidingGear`, `slidingStart` (with `SLIDING_START_BUILD` and
  `SLIDING_START_CARRIAGE`, which `slidingSetup` reads), `panelHeights`, `panelLayoutOf` (by heights, within 0.05 cm).
- **Commands.** `setSlidingDoors` starts a piece on `slidingStart` ("Sliding doors are not offered here.") and refuses a
  new build or system through `offeredItem`; `setSlidingPanels` takes an offered layout. Both are in
  `item-setting-commands.test.ts` (its guard names them).
- **Spec.** `buildFromSpec` applies `fronts.sliding` over `slidingStart` and refuses at `.fronts.sliding`,
  `.fronts.sliding.build` and `.fronts.sliding.carriage`.
- **Panel.** `slidingChoices` (`editor/sliding-doors-choices.ts`, no DOM) gives the build, layout, carriage and glass
  rows, the piece's own retired choice first and marked (`data-sd-kept`); the rows are drawn in `syncSlidingDoors` when
  they change; `decor-picker.ts` passes its catalog. The Sliding card is hidden on a piece without sliding doors where
  the business offers none.
- **Check and lists.** `offeredSlidingCanStart` in `CATALOG_CHECKS`; fronts-schema `build` and `carriage` are platform.
- **Fixtures.** minimal offers board leaves only; joinery its own layout Low rail (30 %).
- **Tests:** `sliding-doors`, `sliding-spec`, `sliding-choices-platform`, `business-sliding-doors-minimal`,
  `business-sliding-doors-joinery`, rows in `item-setting-commands` and `resolve-catalog`.
- **Later tasks inherit:** a slot for `sliding-systems` (a business's default gear) is still undecided (B21): today the
  start is `slidingStart`'s rule. A split no offered layout gives (a piece resized after it was split) marks no layout
  card. Sketch still makes no sliding doors.
- **Review fixes.** One `keptFirst` rule (`presentation/editor/kept-choice.ts`) for a saved choice the business no
  longer offers, used by the sliding panel, Doors & handles' finishes and the per-door popovers (`withCurrent`); the
  test that pinned the number of collections pins `sketch-templates`' place instead.

### B84 One own material, several stock thicknesses

**Size** S · **Depends on** B19 (moved out of B20 by the orchestrator, 2026-12-11; added for the First customer milestone
by the owner, 2026-12-10)

**What exists.**
- An own material item is one stock (`thicknessMm`, `material-collections.ts:33`).
- The stocks of one board are the items sharing its maker, code and surface (`stocksOf`, `material-stocks.ts:11`).
- `joinery.json:148-231` enters its oak as four items with code `ADB-OAK`:
  - `oak`, 18 mm: carcass, fronts and drawers;
  - `oak-19`, 19 mm: the same zones;
  - `oak-22`, 22 mm: fronts only;
  - `oak-backing`, 8 mm: backing.

  Their zones and edge band differ by thickness.

**Do.** A business enters its oak once, with every thickness it stocks. The collection expands it into one stock per
thickness, with stable derived ids, so `stocksOf` and B08's choice work unchanged. A thickness may carry its own zones
and edge band where they differ from the material's. Sheet sizes per material stay later (D4). Existing one-stock
entries and saved designs keep working.

**Acceptance criteria.**
- [ ] `joinery`'s oak is one entry with its four thicknesses, and every saved design and test that names `oak`,
      `oak-19`, `oak-22` or `oak-backing` resolves to the same stock as before.
- [ ] A repeated thickness, or a thickness outside the platform's limits, is refused with the field named.

**Verify.** `material-stocks` tests, `business-*joinery*` tests, `catalog-codec.test.ts`.

**As built** (PR #94, `9a205767f8d41c466653dbd348917022b1002105`, 2 review rounds):
- **List field.** `field-descriptors.ts` gains the `list` kind (`ListFieldDescriptor`: row `fields` of any kind but a list,
  `minRows` (default 1), `unique`). `checkField` checks it in `checkRows` and names each problem by its row
  (`own[0].thicknesses[2].thicknessMm`). The profile codec accepts the rows as records and leaves their rules to
  `checkField`; `resolutionOrder` follows choice fields inside rows.
- **Expansion.** `OwnItemDefinition.expand(values)` (optional) turns one entry into parts `{ id, values, path }`.
  `checkOwnItem` checks the entry's fields first, then expands it and checks, builds and runs `check` on each part like
  a separate entry. Without `expand` the entry is its own single part, lists included. Every part's id is unique across
  all entries, a clash is reported at the part's path, and each part keeps its own `values` for B71.
  `resolve-collection.ts` names no collection (tested with a test-only collection).
- **Materials.** An own material takes `thicknessMm` or `thicknesses`, never both. Each row gives a `thicknessMm` (3–60 mm,
  each once) and may give its own `id`, `name`, `description`, `zones`, `edgeBandMm` and `edgeBanding`; its id is
  `<id>-<thickness>` unless it names one.
- **Fixtures.** joinery's oak is one entry with four stocks (`oak`, `oak-19`, `oak-22`, `oak-backing`). Each resolves field
  by field to the stock the four old entries gave (`tests/fixtures/joinery-oak-before-b84.json`), and B71 finds no
  change. Tests that copied one oak stock read it through `ownMaterialStock`.
- **Tests:** `field-list.test.ts`, `own-item-expansion.test.ts`, `business-material-thicknesses(-joinery).test.ts`.

### B21 Hardware: own hinges and handles

**Size** L · **Depends on** B18 · Handoff: `docs/handoffs/B21-own-hardware.md`

Split on 2026-12-08: the other hardware types went to B48, own drawer runners to B30.

**Do.**
- Every entry with variants declares what they are (`variantChoice`): **alternatives** a person or a rule picks between
  (hinges, handles, sliding gear); **parts** of one set (the drawer lock, the cargo mechanism, whose basket is an
  alternative inside it); **sizes** chosen by the code (connectors, screws, dowels, nails). A test ties each
  alternatives entry to exactly one collection and keeps collections off parts and sizes.
- An **own product** is a variant built from fields its entry declares (`ownVariant`), checked by the entry's rules and
  mapped to the same type as the platform's (D7). Own hinges (role, angle, cup diameter, depth and rim distance, load,
  soft close, door thicknesses) and own handles (a platform kind's behaviour, sizes among its sizes, projection).
- Hinges are picked by one table of rules (corner, glass, pull-outs behind, by a wall, else standard). Each rule is a
  slot; a piece saves which hinge fills each (`fronts.hinges`, stamped by B05). A business that offers no hinge for a
  rule cannot publish.
- Hinge and handle lookups read the installed catalog's items through `installed-items.ts` (B19); entry lookups
  (`hardware`, `requireHardware`) stay compiled, because a business never adds an entry. Doors & handles reads offered
  handles through `CatalogPort`.
- Make, the drawings and the hardware list use the piece's hinge and handle by id; the thickness limits and the
  hinged-leaf finding read the piece's hinges (B07).

**Acceptance criteria.**
- [x] Every entry with variants declares `variantChoice`; `hardware.test.ts` walks every variant through every consumer.
- [x] `joinery`'s own hinge with a 40 mm cup is drilled at 40 mm in Make and the drawings; a cup the entry's rules forbid
      is refused with the rule named.
- [x] An own hinge declaring 16–22 mm boards narrows the front thickness range to 16–22 mm and names the hinge.
- [x] Own products show by their names, codes and pictures in Doors & handles, Make, the hardware list and the drawings.
- [x] Public app unchanged.

**Built (2026-12-08).** `variantChoice` and `alternativeGroups` declared on all 10 entries with variants (`hardware.test.ts`
checks collection alignment); `HINGE_RULES`, `resolveHinge`, corner leaf flag (`corner: true`), `fronts.hinges` and 5 rule slots;
`role` on `HingeDef` and `HandleDef`; `FieldUnit` (`deg` | `kg`) and optional `NumberFieldDescriptor` for cup fields; `OWN_PRODUCT_FIELDS`
and `ownVariant` on `HINGE_ENTRY` and `HANDLE_ENTRY`; `installed-items.ts` lookups in `hinges.ts` and `handles.ts`; `CatalogPort` in
`handles-panel.ts`; `Fitting.item` / `BuyLine.item` in Make, hardware list, and 3D handle builder; `pieceHardwareLimits` and
resolved-hinge `hardwareThicknessFindings`; `joinery.json` (`blum-110`, `oak-bar`), `business-accessories.test.ts`,
`business-accessories-joinery.test.ts`, and `docs/adding-an-accessory-for-a-business.md`.
Differences from handoff: `NumberFieldDescriptor` gained `optional?: boolean` (and `fieldObject` in `business-profile-codec.ts`
makes optional numbers optional in Zod) so glass-role hinges can omit cup dimensions; `hardwareThicknessLimits` accepts
`HardwareThicknessRecord | HardwareEntry` to keep B07 tests unchanged; `resolveCollection` emits the slot-label empty message when
`offered.length > 0` so B02's `allow: []` assertion stays unchanged.

**Verify.** `hardware.test.ts`, `handles.test.ts`, `hinges.test.ts`, `hinge-choice.test.ts`, `parameter-limits.test.ts`,
new `business-accessories.test.ts` and `business-accessories-joinery.test.ts`.

### B48 Hardware: the other types

**Size** L (was M: the per-piece choice and the general limit step are in it, decided by the orchestrator, 2026-12-11) ·
**Depends on** B21 · **Handoff** [B48-hardware-types.md](handoffs/B48-hardware-types.md)

**Handoff decisions** (decided by the orchestrator, 2026-12-11): twelve entries become alternatives with a collection
each, made by one generator from the entry's `collection` (`hardware/hardware-collections.ts`; own products through one
shared builder, with an optional board range and load; runners take own items in B30); the rest are parts or sizes. A
piece saves its choice in `construction.hardware` (entry → item), read by `pieceVariant`; each generated collection has
one `optional` slot, so a business may offer none. `pieceHardwareLimits` becomes one general step (hinges keep their
reader). A fitting is offered only when every alternatives entry it names offers an item (`fittingHardwareOffered`), so
under `kitchen-studio` the flap drops. "A cargo pull-out without a pull-out mechanism" is not expressible: the cargo
mechanism is a `parts` entry with no collection; a business leaves `cargo` and `pantry` out of `fittings`. Sliding
systems take no slot: B83's `sliding-systems` narrowing and `slidingStart` already meet the person's carriage and track
choice. Known gaps: an own rail uses the platform rail's front-facing needs; own products draw as the platform model.

**Do.**
- Legs and brackets, pull-outs, rails and supports get their variant structure and `variantChoice`
  (`docs/adding-hardware.md`), behaviour unchanged, and own products through `ownVariant` where they are alternatives.
- Sliding systems get a slot: decide how a business's choice meets today's pick by carriage and track count
  (`slidingSystem`).
- A fitting that needs hardware the business does not offer (a cargo pull-out without a pull-out mechanism, a lift-up
  door without a lift fitting) is not offered in Add item, by asking the fitting's hardware, never by listing kinds.
- An own product with a board range (a leg, a bracket) limits the piece's boards through the general step B30 or this
  task makes of `pieceHardwareLimits`' hinge-only step, whichever comes first.

**Acceptance criteria.**
- [ ] Every hardware type has at least one variant and declares `variantChoice`.
- [ ] Under `kitchen-studio` a fitting needing hardware it lacks is not in Add item. Public app unchanged.

**Verify.** `hardware.test.ts`, `fittings.test.ts`, new `business-hardware-types.test.ts`.

**As built (2026-12-11, PR #99, `30448977637ae4439de27bc0bb9a2788fd584f48`, 2 review rounds).** All 32 entries have variants and `variantChoice` (twelve alternatives with a generated
collection, nine parts, cam a size). `HARDWARE_COLLECTIONS` (`hardware/hardware-collections.ts`, branded keys
`HardwareCollectionKey` so `COLLECTIONS` keeps its literal keys) with `ownProductItem` shared by hinges and handles;
eleven entries take own products through `ownProductVariant` (`OWN_PRODUCT_RANGE_FIELDS`: an optional board range and
load); the runner takes none until B30. `construction.hardware`, `pieceVariant` / `withHardwareVariant`
(`hardware/piece-variants.ts`), `hardwareSchema` in the project codec, one optional `pieces` slot per generated collection
(`CollectionSlot.optional`). `pieceHardwareLimits` is one step over `VARIANTS_IN_USE` (hinges: `hingeRecords`). Make's
fittings carry an own product as `item` (`withPieceItem`) and Make and the hardware list name it by name and code.
- **Offer rule (decision 5).** `fittingHardwareOffered` in `furnitureOffer`: under `kitchen-studio` (`lift-fittings`
  allows none) the flap drops. "A cargo pull-out without a pull-out mechanism" is not expressible: `cargoMechanism` is a
  `parts` entry (B21) with no collection; a business leaves `cargo` and `pantry` out of `fittings`, and one that offers no
  drawer runners loses them anyway.
- **Sliding systems (decision 7).** No slot: the gear follows the person's carriage and track choice (`slidingSystem`),
  a business narrows both through `sliding-systems`, and a piece starts on the first offered 2-track gear
  (`slidingStart`, B83). A slot would be a second way to pick the same thing.
- **Known gaps (decision 8).** An own rail uses the platform rail's front-facing needs (`frontRailNeeds()` stays
  entry-wide); an own product draws as the platform's model in 3D; the parts entries take no own products.
- **Review fixes.** One `offeredFittings` (`wardrobe/fitting-offer.ts`) answers which fittings a business offers;
  `furnitureOffer` and the catalog checks (`ownStoragePresetsOpenWithOffered`, `kitchenCanStart`) read it, so a business
  that offers no drawer runners cannot keep an own preset with drawers.

### B22 Supplier libraries

**Size** M · **Depends on** B19, B21

**Goal.** A maker's products are entered once, on the platform, and any business picks them (D8).

**Do.**
- `src/domain/catalog/suppliers/`: a supplier library is data in a collection's own-item fields with the layer
  `supplier:<name>`: materials with their stocks, hardware variants with their geometry, handles. It goes through the
  same checks as own items.
- A business allows a whole library or chosen items, and may make them defaults.
- Item details and textures load per collection when first needed (D11, moved here from B19): a library of thousands
  of materials does not slow the first paint.
- One sample library in tests only, built from public datasheet values the owner provides. Real libraries are added
  as data later, through B25's import, without code.
- `docs/adding-a-supplier-library.md`.

**Acceptance criteria.**
- [ ] A business that allows the sample library sees its products in the Finish panel and Doors & handles, and Make drills
      them by their own geometry.
- [ ] A supplier item failing its entry's rules fails the library's test, naming the item and rule.

**Verify.** `collections.test.ts`, new `supplier-libraries.test.ts`.

### B23 Offered fittings, unit types, presets and ready-made sketches

**Size** L · **Depends on** B18, B24 (B24 comes first (decided by the owner for the First customer milestone, 2026-12-10)) ·
**Handoff** [B23-offered-fittings-presets.md](handoffs/B23-offered-fittings-presets.md). Split (decided by the
orchestrator, 2026-12-10): own presets, own unit types, own presets in categories and in Sketch, and the storage cards'
sizes are **B63**.

**Do.** What a business offers from the platform's interior fittings (`fittings`), kitchen unit types
(`kitchen-units`), kitchen presets (`kitchen-presets`), storage pieces (`piece-presets`) and ready-made sketches (a new
`sketch-templates` collection) is read wherever one is **created**, through B24's one answer, `furnitureOffer`:
- the offer grows: `fittings`, `offersFitting`, `fittingLimit` (the offered kinds when the business narrows them, else
  undefined), `kitchenPresets` / `offersKitchenPreset` (allowed, its unit offered and every fitting in its parts
  offered: derived, never an error), and `offersPreset` reads `piece-presets`;
- Add item (wardrobe and kitchen), changing a fitting's type, the add command, the Cabinets panel (`kitchen-panel.ts`)
  and `addKitchenUnit`, the starter links and the Add sheet's storage cards;
- **Auto design keeps to the offered fittings**: `PlannerConfig.fittings`, one predicate with the storage preset's rule
  (`plannerTakes`), given through the geometry's and the design commands' options (decided by the orchestrator,
  2026-12-10: Auto design creates fittings, so it reads the offer);
- a kitchen starts from one named preset (`STARTING_KITCHEN_PRESET`), and a profile offering kitchens must offer it
  (`offeredFurnitureCanStart`);
- **the Sketch catalogue** is a collection; a template shows when it, its kind, its storage preset and every fitting
  of the piece it builds are offered; storage templates take the size a piece starts at under the business (B53);
- **the design spec and the agent API read the offer** (from B24, decided by the orchestrator, 2026-12-10):
  `buildFromSpec` refuses a kind, shape or drawn fitting the business does not offer, and its Auto design keeps to
  the offered fittings;
- the 35 closed lists that said `opens: "B23"` are the platform's (a fitting kind and a unit type are code; a business
  narrows them).

**Acceptance criteria.**
- [ ] `minimal` offers only its eight wardrobe fittings in Add item and the type menu; a design using another fitting
      still opens; its Auto design places none of the others and still plans 60–300 cm wardrobes and every storage
      piece.
- [ ] `kitchen-studio`'s Cabinets panel shows its four presets; its Sketch catalogue shows no wardrobe.
- [ ] Under `joinery` the Sketch catalogue's chest is 100 cm wide; the platform is unchanged.

**Known limit.** Auto design narrows by dropping plans: it does not leave out a need no offered fitting holds, so a
business that offers few fittings can get no plan (a 300 cm wardrobe with only rails, shelves and drawers). Recorded
for B55 (recorded by the orchestrator, 2026-12-10).

**As built.**
- `furnitureOffer` gains `fittings`, `offersFitting` (`void` never refused), `fittingLimit`, `kitchenPresets`,
  `offersKitchenPreset`, and, beyond the handoff's interface, `offersSketchTemplate` (the sketch collection, read by
  `offeredSketchTemplates`). `offersPreset` reads `piece-presets`. The kitchen preset rule is a leaf,
  `kitchenPresetOffered` (`kitchen/kitchen-preset-offer.ts`), so `offeredFurnitureCanStart` (which the server worker
  reaches) shares it without reaching `furniture-offer.ts`.
- `STARTING_KITCHEN_PRESET` (`kitchen-design.ts`) is used by `kitchenStartingScene()` and by `addPiece`'s kitchen piece
  (`piece-commands.ts`, which also wrote `'base'`). The catalog check runs for the kind a kitchen starts as
  (`furnitureModule(createKitchenDesign(...))`), not by naming it. Two probes in `parameter-size-limits.test.ts` and
  `parameter-starting-sizes.test.ts` offered kitchens with the corner preset alone; they now offer base and corner.
- Auto design: `PlannerConfig.fittings`, `plannerTakes` (`planner/planner-fittings.ts`) in both planner checks;
  `createWardrobeGeometry(getDesign, getBudget, { fittings })`, `createDesignCommands(getDesign, effects, { fittings })`;
  the editor passes `offer.fittingLimit`. `wardrobe-planner.js`, golden output and hashes unchanged.
- Add item, the type menu (`offersItemType`, `editor/item-type-choices.ts`, read by `item-actions.js` and the
  toolbar's replacements), the add command (`refused`; an edit keeping a fitting's kind is never refused). Shelf
  possessions (handbags) are shelves: shown and added only where `shelf` is offered.
- The Cabinets panel (`offer` port) and `addKitchenUnit` (`scene-commands.ts`, "<name> is not offered here").
- Sketch: `SKETCH_TEMPLATES_COLLECTION`, the seventeenth; `sketchCatalog(startOf)` with `preset` on each storage template;
  `storagePieceSize` (`catalog/stamp.ts`, over `storageStartingSize` in `starting-values.ts`); `catalogPicture` takes the
  template; the sheet's and the wiring's ports require `offer` and `startOf`. The sketch is built, checked and read with
  the offer's `offersFitting` (`sketchToDesign(s, offersFitting, …)`, `sketchProblems`, `designToSketch`,
  `railKind`, `spaceItems`, `fittingsIn`, `addFitting`, `createSketchCommands`), so a Hanging space takes an offered
  rail; `quickFills` and `fittingChoices` for the space menu. The marketing site's wardrobe designer
  (`startMarketing`, `mountWardrobePlanner`) takes the site's `offersFitting` from `src/app/main.ts`.
- The spec: `buildFromSpec(spec, id, { offer })`, the offer **required** (replacing the handoff's "Absent: everything is
  offered", decided by the orchestrator, 2026-12-10); `checkSpec`, `spec-worker.ts`, `buildStarterDesign`, the welcome
  (`ExperiencePorts.offer`) and the home page's figure (`homeBody(copy, offer)`) pass the offer they hold.
- No reader falls back to everything offered: Add item, the type menu, the kitchen suggestions, the Sketch functions and
  ports and `MountEditorBindingsPorts.offer` all require it. One rule, `fittingOffered(limit, kind)`
  (`wardrobe/fitting-offer.ts`), serves `furnitureOffer.offersFitting`, `plannerTakes` and the add command.
- The 35 `opens: "B23"` entries in `scripts/closed-lists.json` are `platform`.
- Merged 2026-12-10 (`d3832dba`, review rounds 1–2): `fittingOffered` refuses a kind the fittings registry does not know,
  also when the business offers every kind (`no-such-fitting` is never offered, nor taken by `plannerTakes({})`). A
  Hanging space with no rail offered says "No hanging rail is offered here."; the height it needs is measured over the
  offered rails. `src/app/main.ts` builds the marketing site's offer from `platformCatalog()`, as
  `scripts/marketing-site.ts` does (B66 moves both to furnidraw's own profile).

**Verify.** `furniture-offer.test.ts`, `fittings.test.ts`, `kitchen-registries.test.ts`, `design-spec.test.ts`,
`sketch-fittings.test.ts`, `golden.test.ts`, `scripts/check-add-item-flow.cjs`.

### B24 Furniture kinds and categories

**Size** M (was S; the rename operation, the shapes collection and the first piece of a session make it one PR's worth,
decided by the orchestrator, 2026-12-10) · **Depends on** B18 (it comes before B23 (decided by the owner for the First
customer milestone, 2026-12-10); placing own presets in categories moved to B23) ·
**Handoff** [B24-furniture-kinds-categories.md](handoffs/B24-furniture-kinds-categories.md)

**Do.** Furniture kinds (`FURNITURE`), categories (`FURNITURE_CATEGORIES`), rooms (`ROOMS`) and wardrobe shapes
(`SHAPE_TEMPLATES`, a new `wardrobe-shapes` collection) are offered by the business:
- **Rename** is one generic collection operation (`renamable: true`, `CollectionChoice.labels`), set on categories,
  rooms and shapes, so a business names them in its own words (decided by the orchestrator, 2026-12-10: renaming is
  not code for categories).
- One domain answer, `furnitureOffer(port)` (`furniture/furniture-offer.ts`): offered kinds, categories, rooms and
  shapes with the business's labels. A category is a tile when it is offered and holds an offered kind's module or a
  preset of an offered kind.
- Only places that create a piece read it: the Add sheet (`add-menu-presenter.js`, `furniture-catalog.ts`), the
  toolbar's `new` action (Add furniture when the piece's kind is not offered), the starter links
  (`starterDesignFromUrl(url, offer)`), the first piece of an empty session (the first offered kind), and the welcome
  (only when wardrobes are offered, since it builds wardrobes).
- `contextual-actions.js` keeps a toolbar for every **known** kind, so a saved design of a kind or shape no longer
  offered still opens and edits; tools are switched by B45's features, not here. Known kinds, categories and shapes
  are the registries (no own items yet), so `furnitureModule` and the taxonomy lookups stay as they are (lookups read
  `installed-items.ts` since B19 where own items exist). The codecs' `template` and `shape` and the kind lists stay
  compiled: a furniture kind is a module and a shape template a generator, both code, which a business narrows (and,
  for shapes, renames) but cannot add (`room` is the code's own shape) (decided by the orchestrator, 2026-12-10).

**Acceptance criteria.**
- [ ] `kitchen-studio` offers kitchens only: one Add furniture tile, no wardrobe starter, an empty session starts with
      a base unit; a saved wardrobe still opens.
- [ ] `minimal` offers no kitchen and only the regular shape; a design saved as sloped still opens and shows its shape.
- [ ] `joinery` uses its own category and room names.
- [ ] `furniture-taxonomy.test.ts` passes, and every tile a fixture offers holds a card of an offered kind.

**As built.**
- `renamable` and `CollectionChoice.labels` in `collection-registry.ts` / `resolve-collection.ts` (`LABEL_FIELD`, beside
  `OWN_ID_FIELD`); `checkCollectionTypes` and the profile codec take `labels` only on a renamable collection, and
  `checkCollectionShape` checks a name's text at parse time (whether its id is an item is the resolver's, as for `allow`).
- `WARDROBE_SHAPES_COLLECTION` (`wardrobe/shape/shape-collections.ts`), the sixteenth collection, after `rooms`.
  Registering it made `STARTER_WARDROBE_SHAPES` a list of a collection's ids: classified `platform` in
  `scripts/closed-lists.json` (the marketing pages' starter choice), and the `wardrobe-shapes` migration owner dropped.
- `furnitureOffer(port)` (`furniture/furniture-offer.ts`) adds, beyond the handoff's interface, `tiles`, `tilesIn(room)`,
  `firstKind`, `offersPreset(id)` and `categoryPath(id)` (each ancestor named through `categoryLabel`;
  `categoryAncestors` in `furniture-taxonomy.ts` gives the ids), so `furniture-catalog.ts` imports no registry list.
  It reads `CatalogPort.offered` and the new `CatalogPort.known`, so a category the business renames but does not offer
  (a parent) still carries its name.
- Readers: the Add sheet, the toolbar's `new`, `starterDesignFromUrl(url, offer)` from `app/editor.ts` and
  `app/design-workspace.ts`, the Shape tool's chips (`shape-inspector.ts`: the offered shapes under their names, and the
  piece's own shape where it is no longer offered), `createEditorModel(scene, newId, firstKind)` (a kitchen first piece is
  `kitchenStartingScene()`, which `buildStarterDesign` uses too), and the welcome (`features.on('welcome')` and
  wardrobes offered, in `editor-runtime.ts`). To make room in `editor-runtime.ts` (400 lines) the reporting undo
  history moved to `presentation/editor/reporting-history.ts`; `emptyCabinet` moved to `editor-state.ts` so the editor
  model reaches the scene commands without an import cycle.
- Not readers (decided by the orchestrator, 2026-12-10): `contextual-actions.js` toolbars, duplication, Reset,
  `furnitureModule` and the taxonomy lookups work on every **known** kind, which equals the registry while there are no
  own kinds or categories, so they stay as they are. The plan line about `activeCatalog()` lookups predates B19, which
  made lookups read `installed-items.ts`.
- `joinery` names its categories and rooms in French; `minimal` offers the regular shape alone.
- The seven `scripts/closed-lists.json` entries that said `opens: "B24"` are `platform` now (decided by the orchestrator,
  2026-12-10): the kind lists (`FurnitureKind`, `fittingProduct`, `menuOrder`, the project codec's `product`) because a
  kind is a module, the shape lists (the project codec's `template`, the design-spec codec's `shape`) because a shape
  template is a generator, and `rooms` because no task adds own rooms. Each is narrowed through its collection; saved
  ids keep every known item.
- `offeredFurnitureCanStart` in `CATALOG_CHECKS` refuses a profile that offers no kind of furniture
  (`collections.furniture-kinds.allow`), or a shaped kind (wardrobes) without the shape its new piece starts from,
  regular (`collections.wardrobe-shapes`): the plain Wardrobe card, the first piece and the welcome all start regular
  (decided by the orchestrator, 2026-12-10).
- The handoff assumed an empty session starts with a wardrobe. In the app it starts with no piece, on the platform and
  under every business: the workspace always passes a scene (`projectToScene` gives `startingScene()`, an empty room,
  for an empty draft). `createEditorModel`'s default scene, now of `firstKind`, serves only the runtime's fallbacks
  (no scene given, or a design replaced by nothing), so under `kitchen-studio` an empty session opens an empty room and
  Add furniture shows Kitchen cabinets alone.

**Known limits.** The design spec and the agent API still build any kind and shape (for B23, which touches the spec:
under `minimal`, a spec with `shape: 'attic'` builds an attic wardrobe); the marketing pages' starter buttons are the
platform's. Editing a wardrobe's top by hand (the Shape tool's fields, break points and handles, a tactile drag) makes it
`custom` even where the business does not offer `custom`; so do the automatic fits under a ceiling. Holding free-form
editing to the offer needs those paths gated without blocking the automatic fits; no task holds it yet (recorded by the
orchestrator, 2026-12-10).

**Verify.** `furniture-taxonomy.test.ts`, `furniture-offer.test.ts`, `collections.test.ts`, `scripts/check-add-item-flow.cjs`.

### B25 Spreadsheet import and export for every collection

**Size** M · **Depends on** B19, B21

**Goal.** A business with hundreds of materials and products, or a supplier library, is entered from a spreadsheet,
not item by item.

**Do.**
- `src/domain/catalog/collection-sheet.ts`: for any collection, the CSV columns follow from its own-item field
  descriptors; `exportSheet(collection, items)` and `importSheet(collection, csv)` return items or errors per row and
  column. Asset columns hold file names matched to uploaded files (B43).
- `scripts/collection-sheet.mjs import|export <collection> <file>` for the operator and supplier libraries.

**Acceptance criteria.**
- [ ] Exporting then importing any collection's items gives the same items.
- [ ] A sheet with a bad row reports the row, column and reason, and imports nothing.
- [ ] A test-only collection gets import and export with no other code.

**Verify.** New `collection-sheet.test.ts`.

### B47 Appliances collection

**Size** M · **Depends on** B23. Split (decided by the owner for the First customer milestone, 2026-12-10): the appliance models are **B57** (Deferred).
**Re-plan before its handoff** (noted by the orchestrator, 2026-12-10): appliances are fittings, so B23's `fittings`
collection already narrows them. B47 must not add a second allow list for the same items.

**Handoff:** [docs/handoffs/B47-appliances-offered.md](handoffs/B47-appliances-offered.md) (written by the orchestrator
at `bd209083`, after tracing every path that puts an appliance into a design). Decided by the orchestrator, 2026-12-10,
re-planned: no `appliances` collection; a business's appliances are its offered fittings with the `appliance` trait
(B23 already asks the offer in Add item, the add command, the type menu and the presets). B47 closes the gap of the
worktop Sink and Hob (a unit whose `fixture` is an appliance is offered only with that fitting, derived in
`kitchenPresetOffered`), names only offered worktop appliances in the Add item intent line, makes `kitchen-studio`
retire the microwave and dishwasher, and adds the saved-design and test-only-appliance tests.

**Goal.** A kitchen is planned around the appliances a business sells. Today the seven kitchen appliances (sink, hob,
oven, fridge, microwave, dishwasher, hood) are fittings with the `appliance` trait and one size range each
(`wardrobe/fittings.ts`, around line 196: the oven 58–60 cm high and 55–57 cm wide). A business cannot say which models
it fits or give their niche sizes.

**Do.**
- An `appliances` collection over the fittings that have the `appliance` trait (asked with `hasTrait`, never listed).
- The business allows appliances; without a model (B57) every appliance behaves as today.
- Not here: cut-outs for sinks and hobs in the worktop (a known gap of the platform, `CLAUDE.md`).

**Acceptance criteria.**
- [x] `minimal` offers no appliance and `kitchen-studio` a subset; a saved design with an appliance no longer offered
      still opens.
- [x] A test-only appliance (a fitting with the `appliance` trait) joins the collection with no other code.
- [x] Every kitchen preset and golden design is unchanged.

**Verify.** `fittings.test.ts`, `kitchen-registries.test.ts`.

**As built** (PR #90, `3987e3d4`, two review rounds): no `appliances` collection; a business's appliances are its offered
fittings with the `appliance` trait. `unitAppliance(unit)` (`kitchen/kitchen-design.ts`) names the appliance a worktop
fixture stands for (`sink-top`, `hob-top`); `kitchenPresetOffered` asks it through `KitchenPresetChoices.appliance`, so
the Sink and Hob cards, their refusal and own types based on them follow the fitting. `furnitureOffer.offersFitting`
reads the offered `fittings` entries (a fitting held only by a test's registry is offered too); `fittingOffered` over a
limit stays for Auto design, the add command and the catalog checks. Add item's intent line names the offered worktop
fittings by their zone labels ("a sink or hob"; none, no clause). `kitchen-studio` retires the microwave and
dishwasher. Tests: `business-offered-appliances.test.ts`, `business-offered-kitchen-studio.test.ts`.

### B57 Appliance models

**Size** M · **Depends on** B47 · **Deferred** (decided by the owner for the First customer milestone, 2026-12-10)

**Do.**
- **Appliance models**: a collection per appliance of models with name, code, supplier, picture and the sizes the housing
  needs (width, height, depth, and the niche where it differs), each inside its appliance's platform range (the fitting's
  `min`, `max`, `minWidth`, `maxWidth`, `minDepth`). Platform models: none; without a model an appliance behaves as
  today. Own and supplier models (B22) are data.
- A model chosen for an appliance sets its housing: the unit's sizes and the fitting's height (`kitchen-fit.ts`,
  `kitchen-design.ts`); a model that does not fit the unit is refused with the size named. The model is saved on the
  fitting by id and shows by name in the Cabinets panel, the drawings (`plan-symbols.ts`, `appliance-details.ts`) and
  Make's lists.
- The business picks a default model per appliance (a slot per appliance). B33's washing machine and dryer get models
  here too.

**Acceptance criteria.**
- [ ] `joinery`'s own oven model, 59.5 × 59.5 cm, sets its housing; a model outside the oven's range is refused.
- [ ] `joinery`'s own washer model sets its housing's size (moved from B33).
- [ ] Without a model every kitchen preset and golden design is unchanged.
- [ ] The model's name appears in the Cabinets panel, the drawings and Make.

**Verify.** `fittings.test.ts`, `kitchen-fit.test.ts`, `appliance-drawings.test.ts`, `kitchen-registries.test.ts`, new
`appliance-models.test.ts`.

### B63 Own storage presets

**Size** M · **Depends on** B23 (split from B23, decided by the orchestrator, 2026-12-10). Split again on 2026-12-10
(decided by the orchestrator, from a trace of the code at `4c125ea2`): own kitchen unit types went to **B73**, a layout
(fittings and fronts) on an own preset to **B74**, and own presets in Sketch to **B75**.

**Do.**
- **Own storage presets**: a platform preset (`basedOn`) with the business's id, name, description, category and
  starting size; it keeps its base's holds, fittings, doors and look. Sized through its base's size kind (B53 generates
  kinds only from the platform's `PIECE_PRESETS`); its own size wins over the business's starting size for that kind.
- `piecePreset` reads known items through `installed-items.ts` (B19), so a saved design of an own preset opens after it
  is retired; an id nothing knows no longer throws (`createPresetDesign`).
- The offer lists offered presets, own ones included (`storagePresets`); the Add sheet draws them at the size they start
  at; starter links take the offer.

**Acceptance criteria.**
- [ ] `joinery`'s own preset (Oak chest, based on the chest) appears under Chests in the Add sheet at its size, opens as
      designed and passes the live check.
- [ ] A saved design of an own preset opens after the preset is retired.

**Verify.** `furniture-offer.test.ts`, the size-kind and starting-size tests, `golden.test.ts`, a joinery fixture test.

**Handoff:** [docs/handoffs/B63-own-storage-presets.md](handoffs/B63-own-storage-presets.md).

**As built** (`3b423a48`): `PiecePreset.basedOn` / `ownSize`; `PIECE_PRESETS_COLLECTION.ownItem` (`name`, `description`,
`basedOn` from fixed `PIECE_PRESETS` options, `category` from `furniture-categories`, `widthCm` / `heightCm` / `depthCm`
inside `STORAGE_PLATFORM`, the widest storage range, then held by `check` to the base kind's own range).
`piecePreset(id)` reads the registry, else `installedItems()` (retired included; none on the server, which installs no
catalog); `basePresetOf`, `storageKindOf`. `createPresetDesign` returns `undefined` for an unknown id (Reset keeps the
piece) and `presetDesign(preset)` takes one in hand (the catalog checks resolve before any install), as do
`presetStorageStartingValues` / `presetStorageStartingSize`. Per axis a new piece takes `ownSize`, else the base kind's
business start, else the preset's size. Two catalog checks: `offeredStoragePresetsFitSizeLimits` and
`ownStoragePresetsAreFiled` (own presets only). `FurnitureOffer.storagePresets` (offered items whose kind is offered)
feeds the tiles, `offersPreset`, the Add sheet's cards (`piecePresetButtons(presets, startOf)`, drawn at
`storagePieceSize`) and starter links (`starterDesignFromUrl(url, offer)`, offer required). `cabinetPieceKind` reads the
base. Preset ids are `string` where a design names one; `PiecePresetId` stays the platform's union. Joinery: Oak chest
(chest, Chests, 100 cm wide). Not covered: own presets in Sketch (B75), a layout of their own (B74), own kitchen unit
types (B73).

### B73 Own kitchen unit types

**Size** M · **Depends on** B63 (split from B63, decided by the orchestrator, 2026-12-10)

**Do.**
- Own unit types: a platform unit type with the business's name, code and default sizes. B23 left the kitchen fittings'
  `units` lists as platform: an own unit is read through the platform unit it is based on. Choose, before the handoff,
  between saving the own id in `unit` (one `platformUnitOf(id)` mapping at every `.key` and literal unit check: about 10
  places, `KitchenUnitKey` in 14 files) and keeping `unit` the platform key with an own `unitType` id read only where a
  name or code is shown.
- `kitchenUnit()` and the kitchen preset lookups read known items through `installed-items.ts`; `kitchenUnit()` no
  longer falls back to `base` silently for an unknown key (`kitchen-units.ts:67–68`).
- The Cabinets panel lists presets (`offer.kitchenPresets`): an own unit gets a card through a preset of it; an own
  sized preset's size goes through the stamp's `own`, not a generated parameter (`presetSizeKeyOf` would make an
  unregistered key).

**Acceptance criteria.**
- [ ] `kitchen-studio`'s own unit type appears in the Cabinets panel with its name and sizes, and takes the fittings of
      the unit it is based on.
- [ ] A saved design of an own unit opens after the unit is retired.

**Verify.** `kitchen-registries.test.ts`, `fittings.test.ts`, the kitchen panel and size tests, golden.

**Handoff:** [docs/handoffs/B73-own-kitchen-units.md](handoffs/B73-own-kitchen-units.md) (written by the orchestrator at
`a5e23479`). Decided by the orchestrator, 2026-12-10: `unit` stays the platform key and an own unit is saved beside it
as `unitType` (only names and codes read it), not the own id in `unit`; `kitchenUnit()` throws for an unknown key; each
own unit gets one Cabinets card as a plain preset of it, sized through the stamp's `own`.

**As built** (`19c6078c`, PR #84, two review rounds): `kitchen-units` holds `KitchenUnitType` (`kitchen/kitchen-unit-types.ts`;
platform types mapped once from `KITCHEN_UNITS`, `id === unit`) with an `ownItem` (name, code, description, `basedOn`,
own size inside the base unit's range; a unit with no size kind takes none). A piece saves `unitType` beside its platform
`unit`; the codec now also holds `unit` to platform keys (it accepted any known id). `unitTypeOf` / `unitTypeName`
(`<code> <name>`) feed `pieceName`, the piece names and the Cabinets card. `furnitureOffer.kitchenPresets` holds
`CabinetPreset`s: an own type's card (`ownUnitPreset`) when its base unit and plain preset are offered; it starts at its
own size through the base unit's starting-size keys. `kitchenUnit()` throws for an unknown key. Added in review: a
catalog check holds an own type's size to the business's limits, sharing one helper with the storage preset check.
kitchen-studio gains Base 45 (B45).

### B74 Own presets carry a layout

**Size** M · **Depends on** B63 (split from B63, decided by the orchestrator, 2026-12-10)

**Do.**
- An own storage preset may carry a layout in the design-spec form: boards, fills and fronts as a `SketchNode`
  (`sketch-schema.ts`, `sketchProblems`), doors, fronts and handle. This needs a nested-value field kind
  (`FieldDescriptor` has none, `field-descriptors.ts:68`; the profile codec maps every field to a scalar or a string
  array, `business-profile-codec.ts:25–33`), checked by `checkField` and the profile codec from one rule.
- The layout is applied when the piece is created, outside `default-design.ts` (`sketch-design.ts` imports it: a cycle
  otherwise), and stamped (D3). Retirement compares it as data (B71).

**Acceptance criteria.**
- [x] `joinery`'s Oak chest with a layout of four drawers opens with them, passes the live check, and a layout that does
      not fit is refused by path.

**Verify.** The sketch rule tests, the profile codec tests, a joinery fixture test, golden.

**Handoff:** [docs/handoffs/B74-own-preset-layouts.md](handoffs/B74-own-preset-layouts.md) (written by the orchestrator at
`fd0445ea`). Decided by the orchestrator, 2026-12-10: a `sketch` field kind checked by a pure `sketchNodeShapeProblems`
(the profile codec maps it to `z.unknown()`; a test holds it to the spec's `sketchNodeSchema`); the own preset gains
`layout`, `frontStyle` and `handle`; the fit is checked by path at profile time; the layout is applied once in
`createEditorState`, after the stamp.

**As built** (PR #85, `3440e47e`, two review rounds): `sketchNodeShapeProblems` (`domain/sketch/sketch-shape.ts`) is
the `sketch` field kind's check, held to the spec's `sketchNodeSchema` by `sketch-shape.test.ts`. One rule builds and
checks a layout, `presetLayoutDesign` (`domain/furniture/preset-layout.ts`): it builds the sketch
`{ w, h, d of the base, root: layout }` through `sketchToDesign`. The item check runs it at the base preset's size; the
catalog check `ownStoragePresetsOpenWithOffered` runs it on a new piece as the business stamps it (starting size, boards,
plinth; `applyDefaults` moved to `catalog/stamp-defaults.ts`, taking `StampCatalog`) with the offered fittings
(`fittingLimitOf`, shared with `furnitureOffer`), and refuses a front style or handle the business does not offer.
`createEditorState` applies layout, front style (`withFrontStyle`) and handle (`withHandle`) through `withPresetLayout`;
reset lays the layout out again at the size kept, or is refused with the reason.

### B75 Own presets in Sketch

**Size** S · **Depends on** B63, B74 (split from B63, decided by the orchestrator, 2026-12-10; B74 added because an own
preset's template is drawn with its B74 layout, decided by the orchestrator, 2026-12-10)

**Do.**
- First fix: a Sketch storage template makes a plain wardrobe, not a storage piece (`sketch-wiring.ts:61` adds by size
  only; `sketch-commands.ts:30`). It must make the preset's piece.
- A business's own presets open in Sketch where their kind allows it (B23's `sketchCatalog(startOf)`), at the size they
  start at.

**Acceptance criteria.**
- [x] On the platform, the chest template in Sketch makes a chest of drawers (`piecePreset: 'chest'`).
- [x] Under joinery, the Oak chest is a Sketch template and makes an Oak chest at 100 cm.

**Verify.** `sketch-*.test.ts`, the Sketch Playwright script.

**Handoff:** [docs/handoffs/B75-own-presets-in-sketch.md](handoffs/B75-own-presets-in-sketch.md) (written by the orchestrator
at `cf640408`). Decided by the orchestrator, 2026-12-10: `Sketch` and `SketchDrawing` carry the storage `preset`; a new
piece is added with it (an asked size wins over the preset's stamped size in `addCabinet`); an own preset's template is
drawn with its B74 layout, else its base preset's layout, and is offered with the preset (`sketch-templates` narrows only
the platform's templates).

**As built** (PR #86, `d61e7769`, three review rounds): `Sketch` and `SketchDrawing` carry `preset`, set by a storage
template's drop (`templateDrawing`, sketch-catalog.ts), kept by every edit, cleared by an empty frame or a wardrobe
template. A new piece is built on `newSketchPiece(preset)` (sketch-commands.ts: `createEditorState(preset)`, else the
plain stamped wardrobe) and added with the preset; in `addCabinet` an asked axis wins over the stamped size. The storage
layouts are one table, `STORAGE_LAYOUTS`; `sketchCatalog(startOf, presets)` adds a template for each own preset, drawn
with `presetLayoutSketch` (preset-layout.ts, the one way a layout is drawn out) or its base's layout, offered with the
preset. A dropped template takes a new piece's boards through the sheet's `boardsOf` port.

### B67 The spec and the agent API take a business's own items

**Size** M · **Depends on** B21, B23 (added by the orchestrator, 2026-12-10, from the coupling audit relayed by the owner's product session `session_01AfDXVjEYxEywR31LZUGH9F`, file:lines verified at `cb1c4893`)

**Goal.** A spec or agent request that names the business's own hinge, style, overlay or material builds, and the
guide and error texts name what the business offers. Today `buildFromSpec` (`application/spec/build-from-spec.ts`)
calls `frontsProblems(w.fronts, cabinet.state.n)` without `known`, so `front-styles.ts:179–186` falls back to
`HINGE_KINDS`, `FRONT_STYLES`, `FRONT_OVERLAYS` and `findDecor`. Under joinery `parseDesignSpec` accepts
`fronts.leaves['0.0'].hingeKind = 'b:joinery:blum-110'`, then `buildFromSpec` refuses it as "unknown hinge … use
standard, wide, widest, zero, thick, glass, corner". This hits the agent API and `#spec` links on a business's host.

**Do.**
- `known` is required on `frontsProblems` and `hingeRoleProblem`; `buildFromSpec` takes it in its options (`checkSpec`
  already holds it, `agent-api.ts`), and the spec worker and the page pass it.
- The "use …" lists in those problems, and the agent guide (`agent-api.ts:122–144`: styles, handles, finishes) and the
  spec codec's error texts (`design-spec-codec.ts`, `fronts-schema.ts`) are generated from the offered items, not from
  the platform registries.

**Acceptance criteria.**
- [ ] Under joinery a spec with its own hinge on a leaf builds; one with an unknown hinge is refused with the offered
      hinges listed.
- [ ] Under minimal the agent guide lists one front material and one handle.
- [ ] The public app's spec, agent and welcome tests unchanged.

**Verify.** The spec and agent API tests, a new joinery test file, `npm run typecheck:editor`.

**Handoff:** [docs/handoffs/B67-spec-own-items.md](handoffs/B67-spec-own-items.md). Decided by the orchestrator
(2026-12-10): `KnownItems` gains `offered(collection)`, so every text lists what is offered from the object the checks
already take; `SpecOffer` carries `known`, made by one `specOffer(catalog)`, so the offer and the items come from one
catalog and the places that only pass an offer along do not change; the agent guide lists front decors only when at
most 40 are offered (the platform's 207 stay out, `llms.txt` unchanged). A spec still accepts known items that are not
offered: refusing them is B68's check.

**As built** (`12e50e3c`): `KnownItems.offered`, `offeredIds(known, collection, keep?)` (`front-styles.ts`);
`frontsProblems` and `hingeRoleProblem` require `known`; `SpecOffer.known` from `specOffer(catalog)` (memoized per
catalog, `build-from-spec.ts`); `checkSpec` reads one `specOffer(activeCatalog())`; `agentGuide({ priceEstimates, known })`.
The editor gets the welcome's offer through `EditorCatalog` (`mount-editor.ts`): `catalog` and `specOffer` are given
together or not at all (`appSpecOffer()` in `app/audience.ts`). On the platform, `fronts.hinges = { thick: 'nope' }` now
lists only the offered `thick` hinges. `app/main.ts` keeps its plain offer (marketing only). Schema and `llms.txt`
unchanged.

### B68 Per-door pickers and item-setting commands keep to the offer

**Size** M · **Depends on** B19, B21 (added by the orchestrator, 2026-12-10, from the coupling audit relayed by the owner's product session `session_01AfDXVjEYxEywR31LZUGH9F`, file:lines verified at `cb1c4893`). B20 reuses its check for styles, overlays and finishes.

**Goal.** The per-door popovers show only what the business offers, and no command sets an id it does not offer.
`presentation/editor/leaf-popovers.ts` (opened from `front-actions.ts`) lists `knownDecors()` (every known material,
retired and not offered included), `HANDLES`, `HANDLE_FINISH_DEFS` and `FRONT_STYLES`; `setLeafDecor`
(`front-commands.ts`) takes any id. Under minimal it shows 207 front materials against 1 offered and 6 handles against 1;
own handles never appear. B19 and B21 missed this file.

**Do.**
- Pass `CatalogPort` through `front-actions` into the popovers; they list the offered items.
- One shared check, "offered and not retired", used by every command that sets an item id (compare
  `resolveCabinetBoardDecor`). Name it so B20 reuses it for styles, overlays and finishes (`door-style-picker.ts`,
  `handles-panel.ts`, `sliding-doors-panel.ts`).
- A test that walks every item-setting command and checks that it refuses an id that is not offered.
- Runs after B67, not beside it (decided by the orchestrator, 2026-12-10): the commands take the items through
  `DesignCommandOptions`, and `build-from-spec.ts` creates design commands with B67's `SpecOffer.known`.
- The design spec uses the same check (from B67, decided by the orchestrator, 2026-12-10): `buildFromSpec` refuses a
  front style, overlay, hinge, handle, handle finish or front decor the business knows but does not offer (or has
  retired), through `SpecOffer.known` (B67), naming the offered ones with `offeredIds`.

**Acceptance criteria.**
- [ ] Under minimal the per-door popover shows 1 front material and 1 handle; under joinery its own handle shows.
- [ ] `setLeafDecor` with a material that is not offered, or retired, is refused; a saved design that holds one still
      opens and shows it (D3).
- [ ] The walk-every-command test fails when a new item-setting command skips the check.

**Verify.** The new test, the front-commands tests, `npm run typecheck:editor`, the per-door Playwright check that
covers the popover.

**Handoff:** [docs/handoffs/B68-offered-items.md](handoffs/B68-offered-items.md). Decided by the orchestrator
(2026-12-10): one domain rule `offeredItem(items, collection, id)` (`domain/catalog/offered-item.ts`, taking
`Pick<CatalogPort, 'offered'>` so a `CatalogPort` and B67's `KnownItems` both fit); `DesignCommandOptions.items`
required and passed by every creator; the per-door popovers read `LeafActionPorts.catalog`; a walk test with a name
guard so a new item-setting command must join it; `buildFromSpec` refuses a known item that is not offered through
`offer.known` (the codec keeps accepting it).

**As built** (`fb640404`): `offeredItem(items, collection, id)` and `offeredItems(items, ids)`
(`domain/catalog/offered-item.ts`); `ItemOffer = Pick<CatalogPort, 'offered'> & (Pick<CatalogPort, 'known'> |
Pick<KnownItems, 'get'>)`, so a refusal names the item ("<label> is not offered here."). `NOTHING_OFFERED` for the one
caller whose commands set no id (`placeCreatedCabinet`'s ceilings). `materialItemIds(materials, design)`
(`domain/catalog/material-items.ts`) lists every id a whole materials state writes (decors, handle kind and finish,
accessory finish, the front style its `frontProfile` means where the design has none), used by `applyDesignerPalette`,
`setFinish` and the paint commands' palette check; `paletteMaterials(palette, design)`. `DesignCommandOptions.items` is
required; `resolveCabinetBoardDecor` takes the items. The paint-all commands check once and say why. The per-door Style,
Handle and Material popovers and a drawer's Material read `LeafActionPorts.catalog` and keep a saved item shown and
chosen (D3); their cards moved to `leaf-popover-cards.ts`. `item-setting-commands.test.ts` walks the commands, and its
name guard `/^(set|paint).*(Decor|Style|Overlay|Handles?|Finish|Palette)$|^applyDesignerPalette$|^paint(Piece|SomePieces|EveryPiece)$/`
fails on a new one that is not in the table. `buildFromSpec` refuses a known but not offered item at its path
(`wardrobes[0].fronts.style`, bracketed as B67's). An id no catalog knows is now refused with a message where some
commands took it silently. Not covered: `matchAllToActive` copies the active piece's look through each piece's commands,
which refuse silently; drawer stock choice (`resolveDrawerStockForFitting`) still reads `activeCatalog()` (B70); the
handles panel, door-style picker and sliding-doors panel still list platform finishes, overlays and styles (B20).

### B71 An own item's values are fixed under its id

**Size** S · **Depends on** B19, B21 (added by the orchestrator, 2026-12-10, from the coupling audit relayed by the owner's product session `session_01AfDXVjEYxEywR31LZUGH9F`, file:lines verified at `cb1c4893`). Split on 2026-12-10 (decided by the orchestrator): the saved stocks went to **B72**.

**Goal.** A saved design does not change when a business edits its own items (D3). Today values a design does not
save are read from the item at read time (`piece-construction.ts` → `front-values.ts`, `configured-materials.ts`,
`make/board-values.ts`), so a business that changes an own item's numbers under the same id moves every design that
uses it, and `checkRetirement` (`catalog/retirement.ts`) checks only that ids stay offered or retired.

**Do.**
- `checkRetirement` refuses an item whose values changed under an id the previous version had (offered or retired):
  new values take a new id, the old one is retired. Labels (renames) and pictures may change.

**Acceptance criteria.**
- [ ] A profile version that changes an own material's thickness under the same id is refused with its path
      (`collections.materials.own`) and id.
- [ ] Keeping the old item retired and adding the new values under a new id passes; a rename through `labels` passes.

**Verify.** `catalog-codec.test.ts` (the retirement tests).

**Handoff:** [docs/handoffs/B71-own-item-values-fixed.md](handoffs/B71-own-item-values-fixed.md).

**As built** (`0cc62064`): `checkRetirement` refuses an id whose values changed, at `collections.<key>.own`. An own
entry keeps the field values the business wrote as `CollectionEntry.values` (without `id` and the `kind: 'asset'`
fields), and those are compared; platform and supplier entries compare `item`. So a rename, a new picture or texture
and a move of the asset host pass. B41's publishing calls it.

### B72 Saved stocks for drawer bottoms and parts

**Size** M · **Depends on** B71 (split from B71 by the orchestrator, 2026-12-10)

**Goal.** A drawer box and a board in the drawings keep their stock when the business adds or retires another stock of
the same board family. Today `stockAt` (`material-stocks.ts`, used by `drawer-box.ts:115` for the 6 mm drawer bottom)
and `partStockDecorId` (`drawings/cabinet-boards.ts:127–134`, for a shelf or divider with its own thickness and no saved
`decorId`) pick a sibling stock at read time from every known item (`stocksOf(knownDecors(), …)`), retired ones
included, in catalog order.

**Do.**
- Save the chosen stock SKU when it is assigned, as `shelfDecorId` and a part's `decorId` (`make-commands.ts:39–49`)
  already are: the drawer bottom's stock where the backing board is chosen (`withBackStock`, `chooseBacking` in
  `board-stock-selection.ts`, the designer palettes, the backing slot's stamp), and a part's stock where a role becomes
  stock-backed. Read the saved id back; the read-time pick stays only for designs saved before (named in the code).
- Trace every writer of `materials.backingDecorId` and of a part's `thicknessMm` before the handoff (orchestrator).

**Acceptance criteria.**
- [ ] A drawer box and a board in the drawings keep their stock after another stock of the family is added (before the
      old one in the profile's order) or retired.
- [ ] Public designs and golden output unchanged.

**Verify.** The drawer and drawings tests, a joinery fixture test.

**Handoff:** [docs/handoffs/B72-saved-stocks.md](handoffs/B72-saved-stocks.md) (written by the orchestrator at
`6226d0b4`, after tracing every writer of `backingDecorId` and of a part's `thicknessMm`). Decided by the orchestrator,
2026-12-10: a new `materials.drawerBottomDecorId`, written with the backing by one `withBacking` (a source test keeps
it the only writer); a part's stock saved when `CARCASS_THICKNESS` / `SHELF_THICKNESS` make its role stock-backed; the
read-time picks stay as named legacy functions for designs saved before.

**As built** (`853c6ca4`, PR #81, one review round): `make/backing-stock.ts` `withBacking(materials, backing, items)` saves
`backingDecorId` and `drawerBottomDecorId` together: the family's first 6 mm `backing` stock among the writer's items,
else the backing itself (corrected in review: the handoff left it absent, which let a later 6 mm stock move it). Every
writer goes through it (`withBoardFinish` with the known items, `withBackStock`, `chooseBacking`, the palettes with the
offered ones); `backing-writers.test.ts` reads the sources. `BOTTOM_THICKNESS` moved to the leaf `make/drawer-bottom.ts`
to break an import cycle, its ratchet entry with it (same name and count; accepted by the orchestrator, 2026-12-10).
`updatePartDecors` moved to `make/part-stocks.ts`; `withPartStocks` saves unsaved part stocks in `CARCASS_THICKNESS` /
`SHELF_THICKNESS` assign (a family without that thickness now refuses the assign). Legacy reads:
`legacyDrawerBottomStock` (`drawer-box.ts`), `legacyPartStock` (`cabinet-boards.ts`). `DECOR_FIELDS` not extended (a
palette never carries the bottom). Platform output unchanged (51 designs walked).

---

## Part 4: Construction methods

### B26 Method registry kit

**Size** M · **Depends on** B06 · **Run** `npm run check`. Split (decided by the owner for the First customer milestone, 2026-12-10): the joint and back
families are **B58** (Conditional).

**Handoff:** [docs/handoffs/B26-method-registry-kit.md](handoffs/B26-method-registry-kit.md) (written by the
orchestrator at `99c4c01c`, after tracing the feature, parameter and hardware registries, the profile sections, the
stamp, `Construction` and the viewport). Decided by the orchestrator, 2026-12-10: `defineMethodFamily` /
`defineMethod` / `methodRegistry` with an empty platform list; a piece's methods saved as `construction.methods`, read
by `pieceMethods`; a `methods` profile section (`allow`, `defaults` per kind) stamped only where the business set a
default; a method's parameters apply only while it is the piece's; `METHOD_MODELS` and one `renderPieceMethods` path;
`walkMethodFamily` (test helper) and `certifyFamily` (the hook B59 calls). Hardware and limits are declared and checked;
B28 wires them into consumers.

**Goal.** Every way of building is an entry in a method family, chosen per piece, so a business's way of building is a
choice, or one new entry for all businesses, never a branch. This task builds the kit; B28 (base) is its first real
family in the milestone, B58 moves the joints and backs onto it.

**Do.**
- `src/domain/construction/method-registry.ts`: `defineMethodFamily({ key, default, appliesTo })` and
  `defineMethod({ family, key, parameters, hardware, limits, label, picture, model3d, ... })`. A method brings its own
  parameters (B01), hardware types (B21) and limits (B07). `pieceMethods`, beside `pieceConstruction` (which keeps
  only parameter numbers), gives the piece's methods (decided by the orchestrator, 2026-12-10).
- **The 3D model key.** A method entry names its 3D model; the viewport draws a method through that key in one generic
  path, so B28 and B27 add entries, never a branch on a method.
- A consumer-walk test helper and a certification hook (the function B59's sweep calls per family) come with the kit.
- Add the `methods` profile section in `PROFILE_SECTIONS` and its schema in `PROFILE_SECTION_SCHEMAS` (B04). Derive the
  offered methods and default for each family from the method registry. Stamp new pieces with the defaults (D3).
- The registry is in `REGISTRY_FILES`. `docs/adding-a-construction-method.md`.

**Acceptance criteria.**
- [x] A test-only family with two methods, each with a 3D model key, is offered by a profile, stamped, saved, walked
      through every consumer and certified by the kit alone.
- [x] Buildability, assembly-plan, golden and Make tests pass without re-recording; the public app is unchanged.

**Verify.** `npm run check`; new `methods.test.ts`.

**As built** (PR #91, `a4b292016708c23e4847e32b4427b83a7d3fc7d4`, 3 review rounds): `defineMethodFamily`, `defineMethod` and `methodRegistry`
(`construction/method-registry.ts`); the platform's `METHODS` (`methods.ts`) is empty, so the public app stamps, saves,
draws and gates nothing and saved designs are byte for byte the same. A piece saves `construction.methods`
(family → method); `pieceMethods(design)` reads it beside `pieceConstruction`, else the family's default for the kind.
The codec drops a pair the registry does not know and keeps the piece (`methods-schema.ts`). The profile's `methods`
section (`construction/methods-section.ts`: `allow`, `defaults` per kind) feeds `CatalogPort.offeredMethods` and
`defaultMethod`; the stamp writes a method only where the business set the default, before the parameters. A method's
own parameters apply only with it (`gateByMethods` in `parameters.ts`). `METHOD_MODELS` and `renderPieceMethods`
(`viewport/method-models.ts`) draw by model key. `walkMethodFamily` (`tests/architecture/method-walk.ts`) and
`certifyFamily` (`method-certify.ts`, a design Make cannot set out is a finding) prove a family. `methodHardware` and
`methodLimits` are exposed; B28 wires them into the hardware lists and limit checks.

### B58 Joint and back methods: domain

**Size** L · **Depends on** B26 · **Conditional (after the call)** (decided by the owner for the First customer milestone, 2026-12-10)

**Do.** (Moved from B26.) Today `'confirmat' | 'cam' | 'dowel'` is branched in about ten files. Since B28 a method can
name a builder in `METHOD_PARTS` (`make/method-parts.ts`: where the sides start, the boards, the Make fittings), say
which kinds it applies to (`Method.appliesTo`) and its family whether a piece builds it (`builds`); the joint and back
methods use the same fields (added by the orchestrator, 2026-12-11).
- `joint` family: one entry per joint method with its hardware, hole pattern per joint, fixing and verify rules, bore
  spacing, assembly steps and their wording keys, 3D model key, and whether it needs drilling or grooving by machine.
  Move the per-method branches out of `make-joints.ts`, `make-fixing.ts`, `make-verify.ts`, `bore-clearance.ts`,
  `assembly-plan.ts` and `make-commands.ts`.
- `back` family: nailed and grooved, from `BACK_FIXINGS`. The grooved method takes B12's `backGrooveLip` (same key, D10)
  and the groove's depth (`BACK_JOINERY.engagement`, module-private in `make/back-construction.ts` since B12) as its parameters.
- `hardware/piece-hardware.ts` (B07) branches on the joint key (the connector, the other connector Make may switch
  to for access, the bolt with cams). Those become the joint methods' declared hardware.
- The constants planned for this task (`planned:B58` in `fixed-constants.json`): the labour estimates
  (`BOARD_MINUTES`, `FIT_MINUTES`, `fit-time.ts`), bore clearances (`MIN_BETWEEN_ENDS`, `MIN_WALL`,
  `bore-clearance.ts`; B07's fixed-panel screw reads `MIN_WALL`) and fixing rules (`FLANGE`, `MIN_COVER`,
  `MIN_THREAD`, `make-fixings.ts`) become parameters of the methods or are classified as fixed with a reason.
- `JOINT_SYSTEMS` and `BACK_FIXINGS` stop being literal unions; the registry is in `REGISTRY_FILES`. `BUILDER_PROFILES`
  keep naming methods by key (D9).

**Acceptance criteria.**
- [ ] No comparison with a joint or back method's key remains in `src/domain` or `src/application`; no `planned:B58`
      entry is left.
- [ ] Buildability, assembly-plan, golden and Make tests pass without re-recording.

**Verify.** `npm run check`; `methods.test.ts`.

### B27 Joint methods: editor and 3D

**Size** M · **Depends on** B58 · **Conditional (after the call)**

**Do.** Move the remaining branches in `viewport/hardware.ts`, `viewport/hardware-models.ts`, `make/make-play-3d.ts`
and `make/assembly-plan-text.ts` to the entries. Make's joint and back choices offer the business's allowed methods;
new pieces are stamped with its defaults (D3). Add the method rows to `CLAUDE.md`. Since B28 the editor has no per-piece
base picker (a business sets the base per kind): the editor's method choices here cover every family, the base
included (added by the orchestrator, 2026-12-11).

**Acceptance criteria.**
- [ ] No method comparisons remain in `src/`.
- [ ] Make's 3D, steps and text are unchanged for every method; a fake fourth joint method reaches every consumer.
- [ ] Under `joinery` a new piece starts with dowels and grooved backs in Make, the cutting list and the drawings.

**Verify.** `methods.test.ts`, `assembly-studio.test.ts`, `scripts/check-assembly-studio.cjs`.

### B28 Base methods: plinth, legs

**Size** L (was M: the kit's three new fields and the parts builders are in it, decided by the orchestrator, 2026-12-11) ·
**Depends on** B11, B26, B48 (not B27 (decided by the owner for the First customer milestone, 2026-12-10)) ·
**Handoff** [B28-base-methods.md](handoffs/B28-base-methods.md)

**Handoff decisions** (decided by the orchestrator, 2026-12-11): a `base` family (`base-methods.ts`) with `plinth` (the
frame, wardrobes' default, not offered for kitchen units) and `legs` (kitchen units' default; adjustable legs with a
clip-on plinth board on any piece). One `plinthHeight` for both (D10); `plinthSetback` becomes the legs method's
parameter. The kit gains `MethodFamily.builds(design)`, `Method.appliesTo(module)` and `Method.parts`, a key into
`METHOD_PARTS` (`make/method-parts.ts`, the domain twin of `METHOD_MODELS`: where the sides start, the boards, the Make
fittings), so `cabinet-boards.ts`, `make-hardware.ts` and the viewport call the piece's methods and never branch on the
kind. `methodHardware` and `methodLimits` are wired once for every family (`pieceHardwareLimits`, `rangeForParameter`),
with a generic `ParameterDefinition.off` (0: no plinth) that limits never refuse. The frame's lowest is 5 cm (measured: it
builds from 4.8 cm in every joint system, back and board). A profile default a business's base cannot build is refused
(`parameterDefaultsBuildOnMethods`). `joinery` puts its wardrobes on its Sockel 120 legs. Known gaps: no per-piece base
picker in the editor; no leg spacing rule; a kitchen run's clips stay out of a unit's Make; a field cannot show `off`
beside a range (B42); an own leg's height range is B85.

**Review decision** (decided by the orchestrator, 2026-12-11): the front row of legs stands behind the plinth board on
every piece on legs, kitchen units included: its distance from the front is the larger of the leg entry's edge inset
and setback + plinth board thickness + the leg's radius (from `LEG_ENTRY`). Today's kitchen front legs, 5 cm in, stand
inside the run's board 6 cm in, so kitchen Make's leg positions change on purpose. A clip-on board goes in after the
piece stands on its legs; legs name the base board they stand under; an own plinth board is split to fit the sheet.

**Condition.** Legs and the plinth are drawn through the method entry's 3D model key (B26) with no new branch in the
viewport, so B27 does not redo this work.

**Do.** A `base` family: `plinth` (today) and `legs` with a clip-on plinth, using the leg hardware and its variants
(B48), each with its parameters (plinth height and setback; leg height and adjustment range). Make sets out legs and
clips, the drawings show them, the 3D draws them. Since B48 the leg a piece uses is `pieceVariant(design, LEG_ENTRY)`
(saved in `construction.hardware`), and a business's own legs come from the `legs` collection.

**Acceptance criteria.**
- [ ] A kitchen run and a wardrobe on 120 mm legs build, draw, set out in Make and pass the live check.
- [ ] The base method sets the lowest plinth height that can be built. Today `plinthHeight` offers 0.1–4.9 cm on a
      wardrobe, but a plinth rail under 5 cm cannot be set out (Make flags its drilling, found in the B11 review);
      0 stays "no plinth". The editor and the admin offer only heights the method can build (D5).
- [ ] Public app unchanged (plinth stays the default).

**Verify.** `buildability.test.ts`, `kitchen.test.ts`, `make.test.ts`.

**As built** (2026-12-11, PR #100, `49b2174698449d19a1f597a24d286fe27a2a7fda`, 4 review rounds): the `base` family (`construction/base-methods.ts`) with `plinth`
(Plinth frame, `appliesTo: !sharedPlinth`, `plinthHeight` at least `PLINTH_FRAME_MIN_CM` = 5 cm) and `legs` (Adjustable
legs, `plinthSetback`, `leg` and `plinthClip`). The kit's `MethodFamily.builds`, `Method.appliesTo` and `Method.parts`;
`METHOD_PARTS` (`make/method-parts.ts`) builds the frame (moved from `cabinet-boards.ts`) and the legs (moved from
`make-hardware.ts`, then under partitions too, with clips and a piece's own clipped `Plinth board`);
`FurnitureModule.sharedPlinth`. `methodHardware` joins `pieceHardwareLimits`; `rangeForParameter` narrows by method limits
(named by label); `ParameterDefinition.off` (0 for `plinthHeight`) is always buildable; `parameterDefaultsBuildOnMethods`
refuses a business default its methods cannot build. The setback readers moved to `wardrobe/plinth-setback.ts` (they ask
the method registry; from `plinth-values.ts` that made a load-order cycle through `carcass.ts`). `METHOD_MODELS` draws
`plinth-frame` and `legs`; `renderCabinetFrame` and the layout renderer lost their kitchen branch, so the 3D view now
draws a kitchen floor unit's legs. `joinery` puts its wardrobes on Sockel 120 legs. Known gaps: no per-piece base picker in
the editor; no leg spacing rule (a wide bay stands on legs at its ends only, no load or sag check); a kitchen run's
plinth clips are not set out in a unit's Make, as its plinth board is not; a field cannot offer `off` beside a range
(B42); an own leg's height range does not limit the plinth yet (B85). Review round 1: the front row of legs stands behind
the plinth board (the larger of the leg's inset and setback + board + half the leg's `footprintMm`), kitchen units
included, an intended change to their Make leg positions; each base board of a split base stands on its own legs; a
piece's own plinth board is split to fit the sheet; the clip-on board goes on in its own `plinth-board` stage, after the
piece stands where it will stay. Rounds 2 and 3: where a plinth board splits over a leg and the base does not, each part
takes its own clip beside the joint (half a clip's width in, `PLINTH_CLIP_ENTRY.rules.footprintMm`), so every part is
held at two points and no two clips overlap.

### B85 Own legs' height range

**Size** S · **Depends on** B28 (split from B28 by the orchestrator, 2026-12-11: the leg's adjustment range limits a
setting through hardware, a second kind of hardware limit beside board thickness) ·
**Handoff** [B85-leg-height-range.md](handoffs/B85-leg-height-range.md)

**Handoff decisions** (decided by the orchestrator, 2026-12-11): `HardwareVariantSpec.heightMm`; the leg's own product alone
gains `heightMinMm`/`heightMaxMm` (`withOwnProducts` takes extra fields; one shared two-ended range helper). A method
names the hardware whose height limits a parameter, `hardwareLimits: { plinthHeight: 'leg' }` on `legs`.
`methodLimitsFor` lists the method's own limits and its hardware's heights (named by the variant), read by
`rangeForParameter` and by the profile check, which now stamps the business's default leg and looks it up in the profile
being checked, not the installed catalog. `joinery`'s Sockel 120 is 100–150 mm.

**Review decision** (decided by the orchestrator, 2026-12-11): a method's `hardwareLimits` apply whenever the method is
the piece's, not only while its family builds: a piece set to a 0 cm plinth still cannot be raised past its leg's range.

**Do.** An own leg (the `legs` collection, B48) may give its height range, `heightMinMm` and `heightMaxMm` (its adjustment
range), as own-product fields of the leg entry only. On a piece that stands on legs (B28) and uses that leg
(`pieceVariant(design, LEG_ENTRY)`), `plinthHeight` is limited to that range, named by the leg, in the same
`rangeForParameter` step as B28's method limits (`off`, 0, stays allowed). The platform leg declares none, so the public
app keeps its range. The kitchen plinth field, the kitchen command and B28's profile check follow with no change of
their own.

**Acceptance criteria.**
- [ ] `joinery`'s Sockel 120 given 100–150 mm: a joinery kitchen unit refuses 9 cm ("cannot be built with Sockel 120"),
      its plinth field offers 10–15 cm, and a joinery profile default of 16 cm for wardrobes is refused.
- [ ] An own leg with no range, and the platform leg, change nothing; the public app is unchanged.

**Verify.** `parameter-plinth*.test.ts`, `business-hardware-types.test.ts`, the joinery tests.

**As built** (2026-12-11, PR #101, `36b1764f40a32f1ff97737d89271b360c3b2e646`, 2 review rounds): `HardwareVariantSpec.heightMm`; `ownProductVariant(entry, extra?)` and `withOwnProducts(entry,
extra?)` take an `OwnProductExtra` (fields, build, check), and only `LEG_ENTRY` passes `OWN_PRODUCT_HEIGHT_FIELDS`
(`heightMinMm`, `heightMaxMm`, 20–400 mm); the board and height ranges share `rangeFrom` / `rangeProblems`.
`MethodDefinition.hardwareLimits` (refused by `defineMethod` unless the key is one of the method's `hardware`); `legs` has
`{ plinthHeight: 'leg' }`. `methodLimitsFor(design, { key, unit }, registry, variantOf)` replaces `methodLimitFor`: per
method in family order, its own limit, then its hardware variant's height in the parameter's unit, named by the variant
(whether or not the piece builds the family now: a piece at a 0 cm plinth still cannot be raised past its leg). `rangeForParameter` narrows by each and takes `variantOf`.
`parameterDefaultsBuildOnMethods` (name kept) stamps the business's default methods and its default variant of each
hardware they fit, read from the profile's own collections. `joinery`'s Sockel 120 is 100–150 mm; its kitchen units and
wardrobes take 10–15 cm (`leg-height-range-joinery.test.ts`), and `business-parameter-limits-joinery.test.ts` shows the
studio's 10–16 cm message on the platform leg. Known gaps: only the leg declares a height (a hanger's adjustment or a
castor is not covered); a piece whose saved plinth lies outside its leg's range keeps it (D3) and nothing flags it in the
editor; the field still cannot offer `off` beside the range (B42).

### B29 Edge banding

**Size** M · **Depends on** B19, B27

**Do.** An `edging` family: `none` (today's cutting list, the default) and `banded`, which takes the banding from the
material's stock (B19) and a rule of which edges each board gets (visible, all, none per board role). The cutting list
deducts banding from cut sizes and lists banded edges per board; the drawings mark them.

**Acceptance criteria.**
- [ ] With 1 mm banding on visible edges, cut sizes are reduced on banded edges only, and the edge list totals match the
      boards.
- [ ] Public app cutting list unchanged.

**Verify.** `make.test.ts`, `technical-drawings.test.ts`.

### B30 Drawer systems

**Size** L · **Depends on** B21, B27

**Do.** A `drawer` family: today's knock-down box on bottom-mounted runners (default), side-mount runners, undermount
runners. Each takes its box clearances and runner lengths from its runner variants, and a business adds its own
runners (lengths, load, clearances) through the runner entry's `ownVariant` (B21's pattern). Each sets
out its box in Make (`docs/drawer-assembly.md`). The box constants (`BOTTOM_GROOVE`, `BOTTOM_PLAY`,
`GROOVE_WIDTH`, `make/drawer-box.ts`; `BOTTOM_THICKNESS`, `make/drawer-bottom.ts` since B72) become the drawer methods'
parameters. Since B12, a drawer bottom takes the backing material's sibling at its own thickness, because the back may
be thicker; since B72 that stock is saved with the backing (`withBacking`, `materials.drawerBottomDecorId`). Keep both
when `BOTTOM_THICKNESS` becomes a parameter: `withBacking` reads it.
The piece's runner limits its boards as its hinges do (B21) through `pieceHardwareLimits`' general step, which B48 made
(each entry's variants in use: `pieceVariant`, or a reader of its own as hinges have). The runner already has its
`drawer-runners` collection (B48); B30 adds its `ownVariant`.

**Acceptance criteria.**
- [ ] A wardrobe and a kitchen drawer unit with side-mount runners build, set out the box with its clearances and pass
      the live check.
- [ ] Public app drawers unchanged; no `planned:B30` entry is left.

**Verify.** `buildability.test.ts`, `drawer-installation.test.ts`, `drawer-mechanism.test.ts`, `make.test.ts`.

### B31 Carcass layout and drilling line

**Size** M · **Depends on** B27

**Do.** A `carcass` family: top and bottom over the sides (today) or between the sides; `pieceBoards`, Make, the cutting
list and the 3D follow. Parameter `drillingLine` (`SYSTEM_LINE`, 37 mm, `make-hardware.ts`) and the hole pitch, both
read by every hardware hole pattern, and the stand-up clearance (`STAND_UP_CLEARANCE`, `make/stand-up.ts`).

**Acceptance criteria.**
- [ ] Top between the sides gives the right board lengths in Make and the 3D, and passes the live check in every joint
      method.
- [ ] Moving the line from 37 to 35 mm moves every runner, plate and pin hole; `SYSTEM_LINE` ratchet zero; no
      `planned:B31` entry is left.

**Verify.** `make.test.ts`, `buildability.test.ts`.

### B32 The live check reads the piece

**Size** M · **Depends on** B26, B28, B48. Split (decided by the owner for the First customer milestone, 2026-12-10): the certification sweep is **B59**
(Deferred).

**Why these dependencies.** The live check (D6) is the engine's evaluation, the assembly gate and the drawing release.
It must cover the methods and hardware the milestone adds: the method kit (B26), legs (B28) and the other hardware
(B48). It does not need B17 or B55: they change what Auto design proposes, and a proposal is checked by the same live
check once it is in the piece. (decided by the orchestrator, 2026-12-10)

**Handoff** [B32-live-check.md](handoffs/B32-live-check.md)

**Handoff decisions** (decided by the orchestrator, 2026-12-11, from a trace at `b20d9e6b`). Three defects found:
- a saved setting outside its method's or hardware's limit passes everything (a joinery wardrobe at 16 cm on Sockel
  120);
- the release ignores the gate's drilling and buildability blockers;
- since B20, `listFindings` counts boards by name while the cutting list counts styled parts, so every styled front is
  refused for manufacture.

The fixes:
- `listFindings` counts Make's parts;
- one `methodLimitBreach` (`parameter-limits.ts`), shared with the profile check;
- a `methodLimits` manufacturing rule over the parameter registry (only method and hardware limits: business ranges
  bind edits, D3);
- `engineBlockers` (`engine/release-blockers.ts`), so the release fails closed on every blocker the gate holds;
- one live-check test file per fixture.

**Do.**
- **Live check (D6).** Confirm by test that the engine's evaluation, the assembly gate and the drawing release read each
  piece's resolved construction, methods and own hardware: a piece that cannot be built under a business's settings is
  blocked in the editor exactly as on the public app. Cover the `joinery`, `kitchen-studio` and `minimal` fixtures,
  legs (B28) and B48's hardware.

**Acceptance criteria.**
- [ ] Under each fixture, a piece its settings cannot build is blocked by the evaluation, the gate and the release,
      naming the cause; the same piece built within the settings passes.
- [ ] A kitchen run and a wardrobe on `joinery`'s legs pass the live check.

**Verify.** `buildability.test.ts`, `engine.test.ts`, the new test.

**As built** (2026-12-11, PR #102, `53ea8b82c7bc2897168fb3f134ab9a49b0ce4ac2`, 1 review round): `listFindings` counts Make's parts (`part.name`, `part.boards.length`), as the cutting list
does, so a styled front (`Door, Shaker 80/8`) is no longer refused. `methodLimitBreach(design, parameter, value, registry?,
variantOf?)` in `construction/parameter-limits.ts` (with `rangeOf`) builds the breach and its text once; the profile check
calls it. The manufacturing rule `methodLimits` (`manufacturing-rules/method-limits.ts`, after `hardwareThickness`) walks
`PARAMETERS` for every non-fixture piece and reports `method-limit:<mark>:<key>` ("W1 Plinth height 16 cm cannot be built
on Sockel 120 (10–15 cm; 0 for none)"), so the evaluation, the gate and the release all read it; this closes B85's gap
that nothing flagged a saved plinth outside its leg. `engineBlockers` (`engine/release-blockers.ts`) gives the release
every other pack's blockers. `live-check.test.ts` (platform, and every golden, welcome, construction case and Auto
design proposal at 60–300 cm free of method-limit findings) and `live-check-{joinery,kitchen-studio,minimal}.test.ts`
share `live-check-fixtures.ts`. B45 widened to 100 cm is blocked by both its shelves (`shelf-span:K1:5` and `:6`).

### B59 Certification sweep and coverage

**Size** M · **Depends on** B32, B17, B55, B19–B24, B29–B31, B48, B58 · **Deferred** (decided by the owner for the First customer milestone, 2026-12-10)

**Do.**
- `src/domain/catalog/certify.ts`: `certifyCatalog(catalog)` builds, **from the registries**, every offered furniture
  kind, unit type and preset (own and supplier included):
  - at the business's defaults, in **every** allowed method of every family;
  - at the ends of each parameter range;
  - and pairwise across the remaining choices.

  It runs `verifyPiece`, the assembly plan closures and `manufacturing-validation`, and returns findings naming the
  piece, methods and values, **and the coverage**: what it tried and what it did not. Move the helpers out of
  `buildability.test.ts` into library code; do not copy them.
- `scripts/business-profile.mjs`: `validate <file>`, `certify <file>`, `diff <a> <b>`.
- `tests/architecture/business-certification.test.ts` certifies every fixture, and every profile in
  `tests/fixtures/businesses/published/` once the export script below writes them, so a platform change that breaks a business fails CI.

- The script that exports published profiles into `tests/fixtures/businesses/published/` (moved from B37).

**Acceptance criteria.**
- [ ] The fixtures certify; a profile with a combination that cannot be built fails, naming piece, methods and values.
- [ ] A test-only parameter or method added to a registry is certified with no change to `certify.ts`.
- [ ] The coverage report says which combinations were not tried.
- [ ] One profile certifies in under 60 seconds locally.

**Verify.** The new test, `buildability.test.ts`, `engine.test.ts`.

---

## Part 5: Kitchens, laundry rooms and dressings

### B33 Washing machine and tumble dryer

**Size** M · **Depends on** B23, B24, B47 (B34 is merged into this task). Not on B32 (decided by the owner for the First customer milestone, 2026-12-10): its
platform laundry and dressing presets pass `buildability.test.ts`, which walks every preset. A business's own presets
stay uncertified until B59. **Split** (decided by the orchestrator, 2026-12-10, from a trace of the code at `60cc6acb`):
this task is the two appliances; the laundry presets and the Laundry category are **B80**, the dressings **B81**.

**Handoff:** [docs/handoffs/B33-washer-and-dryer.md](handoffs/B33-washer-and-dryer.md) (written by the orchestrator at
`60cc6acb`). Decided by the orchestrator, 2026-12-10: two `FITTINGS` entries, `washer` and `dryer`, purpose `laundry`,
`ownFront`, in base (whole front) and tall units; their 3D and card art are the only per-kind code; the base unit's
74 cm housing is a known limit until B57; `kitchen-studio` keeps offering them.

**Goal.** Clients can fit a washing machine and a tumble dryer. Today the platform has a pull-out laundry basket but no
washing machine or dryer.

**Do.**
- A washing machine and a tumble dryer join the appliances (B47: fittings with the `appliance` trait): `FITTINGS`
  entries with width, height and depth as fields, following the dishwasher and fridge (`kitchen: { units, whole }`), in
  a base unit as its whole front and in a tall unit, where they stack (dryer on the washer, with a pull-out between,
  as `oven-tower` stacks its parts). Appliance models and housings that follow a model come later, from B57.
- Their 3D models (`kitchen-fitting-renderer.ts`), card art (`kitchen-art.ts`), drawing symbols and allocation
  (`plan-symbols.ts`, `appliance-setout.ts`), Make (the housing, no boards for the appliance).

**Acceptance criteria.**
- [x] A washer under the worktop and a washer with a dryer stacked in a tall unit can be designed with Add item.
- [x] The washer and dryer draw with appliance symbols and Make sets out their housings with no appliance boards.
- [x] `buildability.test.ts` passes; existing kitchen presets and goldens are unchanged.

**Verify.** `buildability.test.ts`, `fittings.test.ts`, `appliance-drawings.test.ts`, `kitchen-fit.test.ts`, new
`laundry.test.ts`.

**As built** (PR #92, `f4d80e689f68ce24f1c1d701723aa5a8c691cc7d`, 2 review rounds): two `FITTINGS` entries, `washer` and `dryer` (purpose
`laundry`, `ownFront`, traits `front` and `appliance`, the dishwasher's widths and depth, one height range 70–89 cm with
85 by default, `kitchen.units` base and tall, `whole` base, menu order after the dishwasher, codes `1` and `2`). Under
the worktop each is the base unit's whole front (about 74 cm inside, a known limit until B57); in a tall unit they
stack at 85 cm each with a pull-out closing the rest. The preset card's dark front reads `ownFront`; the 3D fronts
(`kitchen-fitting-renderer.ts`, a porthole door) and the card art are the only code naming them. Drawings and Make read
them through the registry: the plan's appliance cross, the allocation sheet, the housing with no front board. Tests:
`laundry.test.ts`, three laundry cases in `construction-cases.ts` (walked by `buildability.test.ts`). Known limit
(docs/furniture.md): Add item's washer, pull-out, dryer leaves a 1.4 cm strip in a 215 cm tall unit; B80's presets
share the height.

### B80 Laundry presets and the Laundry category

**Size** M · **Depends on** B33 (split from B33 by the orchestrator, 2026-12-10)

**Do.**
- Laundry presets as data (B23): washer under the worktop, stacked tower, tall cleaning cupboard, sink unit, wall
  cupboards, with a pull-out laundry basket where it fits ("side by side" is two units: a preset fills one bay).
- A "Laundry" category and room (B24): kitchen presets gain a `category`, read by the Cabinets panel's sections
  (`kitchen-panel.ts`), the Add sheet's tiles (`furniture-offer.ts`) and `furniture-taxonomy.test.ts`.
- The laundry basket in a kitchen unit without taking it out of wardrobes (the six wardrobe goldens hold baskets).
- Each new preset gets its `parameter-baseline.json` and `parameter-limits.json` entries (appended).

**Acceptance criteria.**
- [x] A laundry room with a stacked tower and a washer under a worktop can be designed from the Add sheet's Laundry tile.
- [x] Every platform laundry preset passes `buildability.test.ts`; existing kitchen presets and goldens are unchanged.

**Verify.** `buildability.test.ts`, `furniture-taxonomy.test.ts`, `kitchen-registries.test.ts`, `laundry.test.ts`.

**As built** (PR #93, `d94bc9c8`, 3 review rounds):
- **Fittings.** `fitsProduct(kind, product)` replaces `fittingProduct`. A fitting goes in kitchen units when it has a
  `kitchen` field, and in wardrobes when it has none or says `kitchen.inWardrobes`. The pull-out basket now goes in
  kitchen base and tall units (`kitchen.order` 23.3, after the dryer) and stays in wardrobes at its place. Its height
  parameters stay wardrobe-only, a known limit.
- **Kitchen fronts.** In a kitchen unit a fitting's front opens as `kitchenFrontOpening` says: its own `opens`, else
  `pull` for a pull-out. So the basket has a front Make cuts, carried by the basket set on its own runners, with no
  drawer box behind it (`Front.drawerBox: false`). `verifyPiece` takes a runner-category set as a front's carrier.
- **Taxonomy.** `ROOMS` and `FURNITURE_CATEGORIES` gain `laundry`. `KITCHEN_PRESETS` entries may name a `category`
  (`kitchenPresetCategory`), read by:
  - the Cabinets panel's sections (Laundry after Tall cabinets);
  - the phone cards' `data-product-category`;
  - the Add sheet's tiles (the categories of offered kitchen presets);
  - the taxonomy test.
- **Presets.** Seven laundry presets: washer, dryer, washer and dryer tower (85 / 33.4 / 85), cleaning cupboard,
  baskets, laundry sink and wall cupboard. Their parameter entries were appended to the baseline, limits and saved
  fixtures. B33's stand-in construction cases were removed.
- **Fixtures.** joinery names the Laundry "Buanderie".
- **Tests:** `laundry.test.ts`.

### B81 Dressings: the category, presets and the walk-in start

**Size** M · **Depends on** B23, B24, B74 (was B34; split from B33 by the orchestrator, 2026-12-10)

**Do.**
- A "Dressing" category (B24) with dressing presets as data (B23), each with a `layout` (B74) so it starts furnished
  where Auto design is off.
- The walk-in room template (`domain/studio/studio-templates.ts`) as a starting room a business can choose: today
  `startingScene()` (`editor-mapper.ts`) and the fresh-session checks (`experience.ts`, `guest-work.ts`) assume the
  bedroom room. Whether the room's sizes become parameters (parameters apply to pieces only today) is decided in its
  handoff.
- `minimal.json` becomes dressings only.

**Acceptance criteria.**
- [x] Under `minimal`, a client starts a walk-in dressing room, adds wardrobes, and sees only its materials, handles,
      sizes and construction. Public app unchanged.
- [x] Every platform dressing preset passes `buildability.test.ts`.

**Verify.** `buildability.test.ts`, `piece-presets.test.ts`, `furniture-taxonomy.test.ts`, a Playwright run of the
walk-in start.

**Known limit** (decided by the orchestrator, 2026-12-11): a room's sizes are not parameters. Parameters apply to pieces,
and B81 keeps it so: a business chooses the starting room (`studio.startingRoom`), and a client sizes the walk-in in
Studio.

**As built** (PR #95, `3c1dff63f0eaf63afcda39d87e3e26bf43ffff9d`, 3 review rounds):
- **Taxonomy.** `ROOMS` gains `dressing` ("Dressing room"). `FURNITURE_CATEGORIES` gains `dressings` under Cabinets and
  storage, filed in the dressing room and the bedroom, with no Google category.
- **Presets.** Four open dressing units in `PIECE_PRESETS`: hanging (100), double hanging (100), drawers and shelves (60) and
  shoes (60). All are 60 deep and 251 tall, the height computed as `tallestToStandUp(STUDIO_DEFAULTS.height, 60)`. Each
  opens furnished from its own `layout`. Each is a size kind; its parameter entries were appended to the fixtures. They
  are not Sketch templates (`STORAGE_LAYOUTS` lists the presets that open empty). `construction-cases.ts` adds every
  preset with a layout, so `buildability.test.ts` walks them.
- **Starting room.** `studio.startingRoom` (a built-in room, checked by the codec) is passed down as a value. With it:
  - an empty project opens in that room with its first piece against wall 1;
  - Reset, starter links and a kitchen start in that room.

  The session's own untouched start (`untouchedStart`, compared by `isUntouchedStart` without ids) is no work for the
  return card, the guest handover and the welcome's `fresh()`. Without it, nothing changes.
- **First piece.** `furnitureOffer(...).firstPreset`: when the first kind's own category is not offered but storage
  pieces of that kind are, a session's first piece is the first of them in offer order.
- **Fixtures.** `minimal` is dressings only: it starts in the walk-in with a hanging unit, offers the Dressings tile in the
  Dressing room, and has Studio on. joinery names them "Dressings" and "Dressing". `scripts/check-businesses.cjs` takes
  `BUSINESSES=<list>`.
- **Tests:** `dressings.test.ts`; `own-storage-presets.test.ts` now reads the preset list from `PIECE_PRESETS`.

### B34 Dressings

**Merged into B33**, then split out again as **B81** (decided by the orchestrator, 2026-12-10).

### B92 Door openings ready for fitting fronts

**Why** (decided by the owner, 2026-12-12: "Do the right design… I want consistency all over the app"). A kitchen unit
has no doors of its own: its fronts are fittings that are door and inside in one item. So taking a wall cabinet's door
off deletes its shelves, and a plain Base, Wall or Tall cabinet starts without a door. Kitchen units move onto the
wardrobe door system in three tasks: B92 prepares the shared door code, B93 switches kitchens, and B94 brings every
toolbar and browser check into line. The owner's decision covers furnidraw.com too: for this change only, it
overrides B91's "nothing changes on furnidraw.com".

**Do** (handoff `docs/handoffs/B92-door-openings-for-fitting-fronts.md`):
- A door opening leaves out the fronts a fitting shows itself (`doorOpenings`, `ownsFront` from the registry).
- Behind a door is decided per space (`behindDoor`), not per piece.
- A module states its door fit (kitchen edge reveal and standoff).
- One handle height for every door (`doorHandleHeight`), which fixes a wall unit's handle sitting at the bottom in 3D
  and at the top in Make.
- The corner-return clipping is shared.
- A kitchen unit's vertical dividers are cut.

No visible change in a kitchen otherwise; wardrobes unchanged (golden, buildability).

**Accept:** the handoff's criteria. Every wardrobe opening is identical; Make and 3D agree on wall-unit handles.

### B93 Kitchen units hang doors

**Do** (handoff `docs/handoffs/B93-kitchen-units-hang-doors.md`):
- `KITCHEN_MODULE.wholeDoors: true`.
- `cupboard` becomes the inside only ("Shelves", same key, heights and limits); `sink` becomes the inside only.
- Plain Base, Wall and Tall cabinets start with a door over their shelves.
- `piecefronts`, the cutting list and 3D draw kitchen doors as door-system leaves.
- Draw doors, the layouts and the leaf toolbar work on kitchen units.
- A load migration keeps saved kitchens looking as they did.

Fixes on the way:
- a sink's door gets hinges in Make, not an appliance kit;
- a tall cupboard is one door in both Make and 3D.

**Accept:** taking a wall cabinet's door off leaves its shelves, and putting it back restores the door. Make and 3D agree
for every kitchen preset; saved kitchens open unchanged; buildability is green.

### B94 One toolbar for every front, checked in the browser

**Do** (handoff `docs/handoffs/B94-one-toolbar-for-every-front.md`):
- One registry rule for what a fitting's front offers (`itemFrontTools`: Material where the front is cut, handle side
  on a pull-out, Open where it moves). Every door is a leaf with the same toolbar.
- Material on kitchen drawer fronts reaches the cutting list and 3D.
- A tap with the doors open reaches inside.
- Add item shrinks Shelves to make room.
- `check-fitting-tools.cjs` taps every fitting and door kind on a desktop and a phone.

**Accept:** every fitting and door kind passes the browser check at 1440, and the named cases at 375.

---

## Part 6: Many businesses, one app

### B35 The studio by address, from profile files

**Size** L · **Depends on** B05 (B36 is merged into this task) · **Handoff** `docs/handoffs/B35-studio-by-address.md`
(follow it where it is more precise than this section)

**Goal.** The pilot (M2): a business's address opens its own studio from a profile file, before the database exists.

**Do.**
- A `BusinessDirectory` port, `byHost(host)`: platform, a business (its agreement, assets prefix and published profile),
  unavailable (suspended) or unknown. This task adds the **file adapter**; B38 adds the database adapter.
- One pure host rule: FurniDraw's own hosts are the platform; `<business>.<BUSINESS_BASE_DOMAIN>` and
  `<business>.localhost` are that business; anything else is 404, never the public app. A suspended business gets a
  plain "unavailable" page.
- Profiles are deployed as files (`businesses/directory.json`, empty in production for now; the fixtures in preview
  builds). The build parses, resolves and checks every profile, its agreement and its asset files, and fails on any
  problem; the Worker never parses a profile.
- The Worker runs first for every path but the hashed build files. On a business's host it serves the editor at `/`, a
  business manifest, a disallowing robots.txt and that business's own files; marketing pages and `/api/*` are 404 there.
  One shared function writes the business page (title, icons, accent, noindex, and the profile as a JSON script) for the
  Worker and the development server.
- `src/app/editor.ts` parses the page's profile and installs it with its agreement and assets prefix; an invalid one
  shows the startup error.
- The studio's name, logo, accent and a new optional support address replace FurniDraw's in the menu, the page title,
  icons, manifest and PDF producer, through `appStudio()`. The logo resolves through the assets prefix like collection
  assets.
- The three-way quotes are a new platform-only feature, `price-estimates`, never agreed for a business (D9).
- A client's first visit uses the business's default length unit and language; a client's own later choice still wins.
- Until B38, a business's studio saves to the browser only, sends no analytics, and has `credits` (so `drawings` and
  `ai-images`), `account` and `sharing` out of its agreement: nothing reaches the database without a business.

**Acceptance criteria.**
- [ ] Each kind of host maps correctly in tests; unknown hosts get 404; a suspended business gets 503.
- [ ] On FurniDraw's hosts every answer is unchanged; `cloudflare-production.test.ts` passes and a `main` build carries
      no fixture business.
- [ ] A bad profile, a missing asset or a platform-only agreement key fails the build.
- [ ] `joinery.localhost:5173/editor/` opens with its name, logo and colour on the first paint, in mm and French, with
      its libraries and own items.
- [ ] A Playwright screenshot of the Finish panel under `joinery` shows its own oak with its texture (moved from B19).
- [ ] Under `joinery`, no Supabase or analytics request is made, and the Price tab and Make's estimate card are absent.
- [ ] `localhost:5173/editor/` is the public app, unchanged.
- [ ] New `scripts/check-businesses.cjs` (Playwright) opens each fixture business and checks the above.

**Verify.** The new script, `scripts/check-editor-entry.mjs`, `npm run check:seo`, `cloudflare-production.test.ts`, new
`business-host.test.ts` and `business-worker.test.ts`.

**Human steps.** Set `BUSINESS_BASE_DOMAIN`, a wildcard DNS record and certificate, and the Worker route (a preview
domain is enough for the pilot; deploy a non-`main` build there so the fixture businesses are present). Live routing
and the pilot smoke test are still pending.

**Built and reviewed (`578e4603`).** Implemented `businessHost` + `SITE_ORIGIN` (`src/domain/business/business-host.ts`),
`BusinessDirectory` port (`src/application/business/business-directory.ts`), file adapter
(`src/infrastructure/business/file-business-directory.ts`), `businessDirectory()` Vite build/dev plugin
(`scripts/business-directory.ts`), `platformOnly` + `price-estimates` feature (D9), `supportEmail` + resolved
`studio.logo` + `appStudio()`, `businessEditorPage`/`businessManifest`/`unavailablePage`
(`src/infrastructure/business/business-page.ts`), Worker host routing (`src/app/worker.ts`, `wrangler.jsonc`),
`#fd-business` catalog installation + local-only mode + first-visit unit/language (`src/app/business-entry.ts`,
`src/app/editor.ts`), and `scripts/check-businesses.cjs`.
- *Difference from handoff:* `mount-editor.ts` also sets `--acc` on the shadow host (`#editor-root`) when
  `studio.accent` is present, because `scopeEditorStyles` maps `editor.css`'s `:root { --acc: #0071e3 }` to `:host`,
  which otherwise overrides the `--acc` inherited from `<html>`. `businessEditorPage` still sets `--acc` on `<html>`
  for first paint.

### B36 Studio opens as the business

**Merged into B35.**

### B66 The public app is a configured studio

**Split** (decided by the orchestrator, 2026-12-11, from a trace at `18e42535`). The Do list below is the whole goal,
and it is shared by three tasks:
- **B66 (this task)** is FurniDraw's identity: its profile file (`src/app/furnidraw-profile.json`), a studio `title`
  field, and every reader taking the installed studio. `PLATFORM_STUDIO`, `isPlatform` and the fallback in `studioOf`
  go.
- **B86** is hosts and serving from the directory: furnidraw's entry and addresses, what a host serves from its entry,
  the operator's grant, and the page signals `!businessSource` and `hasBusinessScript`.
- **B87** is the "No fallback" item.

Why: identity can move to data now without touching serving. Serving decides how furnidraw's page carries its entry,
which is a change to the Worker, the dev server and the build, and it is one PR on its own.

**Handoff** [B66-furnidraw-studio-profile.md](handoffs/B66-furnidraw-studio-profile.md)

**As built** (2026-12-11, PR #103, `632884ccb74a32c6ea96eb4dbb00dd1471a2fe99`, 2 review rounds):
- **Profile.** `src/app/furnidraw-profile.json` (a `studio` section: name, title, support email; nothing else) and
  `src/app/furnidraw.ts` (`furnidrawSource()`, parsed with the codec, no agreement; `furnidrawCatalog()`, the profile
  resolved once, throwing "Invalid furnidraw profile: …"). `app/editor.ts` installs `businessSource ??
  furnidrawSource()`; the marketing site (`app/main.ts`), `scripts/marketing-site.ts` (the Vite config bundles the JSON
  import) and `scripts/lib/platform-mount.mjs` read `furnidrawCatalog()`. `furnidraw-profile.test.ts` checks the
  file, its `knownItems` against `platformCatalog()`'s collection by collection, and D3 (a new wardrobe and every
  kitchen unit stamp as under `platformCatalog()`).
- **`title`.** `STUDIO_FIELDS` gains `title` (optional text, 80 characters). `setDocumentTitle(studio.title ??
  studio.name)` for every studio; `language.ts` translates the fixed title, so furnidraw's stays localized and a
  business's name shows as written.
- **Readers.** `PLATFORM_STUDIO`, `StudioIdentity`, `isPlatform` and `studioOf` are gone; readers take
  `StudioSettings`. `appStudio()` returns the installed studio and throws `The installed profile has no studio
  section.` (`app-studio-fails-closed.test.ts`). The menu title is always the studio's name with the version. One
  console line, with `, or read /llms.txt.` while `!businessSource` (B86's signal). `ParameterLimits.studio` and
  `NOTHING_ALLOWED.studio` are gone; a business's refusal is named with the catalog's studio, and a catalog with no
  studio gives the message alone. Make's unrelated local `studioOf` (`make-usage.ts`) is renamed `assemblyStudioOf`
  in its own commit.
- **Guard.** `business-code.mjs` refuses an identifier or property named exactly `isPlatform`, `PLATFORM_STUDIO` or
  `StudioIdentity` ("Read the studio from the installed profile (B66)"); `platform-defaults.mjs` drops
  `PLATFORM_STUDIO`.

**Size** M (was L before the split) · **Depends on** B35, B45, B70 (added by the orchestrator, 2026-12-10, at the owner's request relayed from the
owner's product session `session_01AfDXVjEYxEywR31LZUGH9F`: "my purpose is not to create two way of doing things in
the app! I want everything configurable! so public app settings will be a configuration as well"). Before B37; B38
builds on it.

**Goal.** The public app (furnidraw.com) is one configured studio among the others, read by the same path, with no
platform-or-business branch in the code. Its construction values, libraries and features already go through
`resolveCatalog` from an empty profile, but its identity, hosts and server are still special cases (verified at
`379bafde`):
- `domain/catalog/platform-catalog.ts`: `PLATFORM_STUDIO` and `StudioIdentity.isPlatform`; `studioOf` returns
  `PLATFORM_STUDIO` when the catalog has no studio. Read by `mount-editor.ts:98` (the menu title), `editor-runtime.ts:87`,
  `mount-editor-bindings.js`, `app/editor.ts:58,60` (document title, console line).
- `app/editor.ts:56`: with no business source, it installs a profile written in code
  (`{ business: PUBLIC_BUSINESS, profile: { schemaVersion } }`).
- `domain/business/business-host.ts:8,63`: a fixed `PLATFORM_HOSTS` list; `furnidraw` is a reserved id, not a
  directory entry.
- The marketing site builds its offer from `platformCatalog()`: `app/main.ts` (the wardrobe designer's Sketch, from B23)
  and `scripts/marketing-site.ts:17` (the home page's figure); both read furnidraw's profile instead.
- `kind === 'platform'` decides the marketing site, `/api/*` and CSP reporting: `app/worker.ts:130`,
  `scripts/business-directory.ts:333`, `infrastructure/business/file-business-directory.ts:53`.
- `feature-registry.ts:31,256` `platformOnly` (price estimates), enforced in `features-section.ts:123–132`; the public
  app has no agreement, and no agreement means every feature.

**Do.**
- `furnidraw` is an entry in `businesses/directory.json` like any business: its profile with a `studio` section (name
  FurniDraw, logo, support email), its addresses (furnidraw.com, www) and an explicit agreement. Local development
  hosts (localhost, 127.0.0.1, `[::1]`) map to it as the directory's development mapping, stated once.
- `PLATFORM_STUDIO` and `isPlatform` go: every reader (menu title, document title, console line, manifest, PDF
  producer, `appStudio()`) takes the studio from the installed profile, so FurniDraw's name shows by the path a
  business's does. Where the public app today shows no name (the menu title, the document title), the studio section
  says so as data, or the shown result is the same.
- `app/editor.ts` installs furnidraw's profile from the directory, as for any business; no profile is written in code.
- Hosts come from the directory's addresses, not `PLATFORM_HOSTS`.
- What a host serves (the marketing site, `/api/*`, CSP reporting) is read from its entry (its agreement or features),
  not from `kind === 'platform'`.
- `platformOnly` becomes "a feature only the operator grants" (in the agreement), granted to furnidraw. A business
  still has no price estimates (D9) unless the operator grants them.
- furnidraw's construction values stay the platform's: its profile sets no parameter defaults, so D3 holds and new
  public designs save nothing new. The registries (what can be built, proven ranges, items, methods, features) stay
  code; every choice among them is configuration, the public app's included.
- No fallback once the public app installs its profile (from the coupling audit relayed by the owner's product session, added by the orchestrator, 2026-12-10): `activeCatalog()` throws when nothing is installed
  (`active-catalog.ts:41–43`; `active-catalog.test.ts` asserts the fallback today); `app/editor.ts` creates
  `window.furnidraw` (the agent API) only after a successful install (today it is created before, so a business whose
  install throws gets an agent API on the platform's catalog and features); the id lookups (`decor-catalog.ts`,
  `hinges.ts` `findHinge`, `handles.ts` `findHandleKind`) keep `installedItems()` as the one sanctioned global but
  throw when nothing is installed, and `hinge()` / `handleKind()` lose their `?? HINGES[0]` / `?? HANDLES[0]` defaults
  (today `hinge('b:joinery:blum-110')` with nothing installed silently returns `standard`).
- Extend `scripts/architecture/business-code.mjs`: it catches `=== PUBLIC_BUSINESS` and `'furnidraw'` only, not Set
  membership, `kind === 'platform'`, `isPlatform` or `platformOnly`.
- A guard: an architecture rule that fails on a platform-or-business branch (an `isPlatform`-style flag,
  `kind === 'platform'`, a fixed public host list). Where the code shows a special case must stay (for example the
  marketing site keyed to its host), it is a classified exception with a reason, never a silent branch.

**Acceptance criteria.**
- [ ] No `isPlatform`, `PLATFORM_STUDIO`, `PLATFORM_HOSTS` or `kind === 'platform'` left; the new guard fails on each.
- [ ] With nothing installed, `activeCatalog()`, `findHinge` and `findHandleKind` throw; a business whose install throws
      has no `window.furnidraw`.
- [ ] furnidraw.com is unchanged: `public-surfaces.json`, goldens, baseline hashes, `cloudflare-production.test.ts`, the
      SEO and editor-entry checks; a new public design saves the same file as before.
- [ ] A business cannot get price estimates without the operator's grant; furnidraw has them through its agreement.

**Verify.** `business-host.test.ts`, `business-directory-build.test.ts`, `business-worker.test.ts`,
`cloudflare-production.test.ts`, the feature tests, `npm run check`.

### B86 FurniDraw is a directory entry

**Handoff** [B86-furnidraw-directory-entry.md](handoffs/B86-furnidraw-directory-entry.md)

**Size** L · **Depends on** B66, B88 (split from B66 by the orchestrator, 2026-12-11; the page signals and the
operator's grant moved to B88, which runs first because B86 puts `#fd-business` on furnidraw's pages; hosts and serving
moved to B89, decided by the orchestrator, 2026-12-11).

**Do.**
- `furnidraw` is an entry in `businesses/directory.json` like any business:
  - its profile moves there (`businesses/furnidraw/profile.json`) from `src/app/furnidraw-profile.json`;
  - it has an explicit agreement, which grants `price-estimates` and `marketing-site` (B88's operator grants);
  - B35's pilot limits are a record's (`pilot`, true unless the record says false), and furnidraw's record says false,
    so its agreement may list `account`, `sharing`, `credits` and `analytics`. B38 lifts the limits for every record.
- The built pages belong to the one entry granted `marketing-site` (the build refuses a second): the build and the dev
  server write that entry's `#fd-business` into the editor page and the marketing pages they build. A business's page is
  written as today, its `#fd-business` replacing furnidraw's.
- `app/editor.ts` and `app/main.ts` install from the page's entry only, and fail closed without one.
  `src/app/furnidraw.ts` goes; scripts, tests and examples read furnidraw's entry through one helper outside `src/`.

**Acceptance criteria.** furnidraw.com unchanged except for its entry in the page; a business unchanged; a page without
an entry fails closed; a second `marketing-site` grant is refused by the build.

**Verify.** `business-directory-build.test.ts`, `business-worker.test.ts`, `cloudflare-production.test.ts`,
`business-entry.test.ts`, the SEO and business-build checks, `check-businesses.cjs`.

**As built** (2026-12-11, PR #105, `7bcae36ec6ea7f73b8f9fba4b3887da54fadb8d3`, 2 review rounds): `businesses/directory.json` holds `furnidraw` (`pilot: false`, no `assets`, every `FEATURES`
key in registry order; `furnidraw-entry.test.ts` asserts the list equals the registry's). Its profile moved to
`businesses/furnidraw/profile.json`. A record id is `BUSINESS_ID_PATTERN` alone (`isBusinessRecordId`); the reservation
is the host label's (`RESERVED_HOST_LABELS` in `matchSingleLabel`). A source record's `pilot` (true unless `false`) gates
`checkPilotAgreement`, `assets` is optional (no `asset:` reference allowed without it, nothing copied, the normalized
record still says `<id>/assets/`), and the build refuses a second `marketing-site` holder across all source dirs.
`businessDirectory()` has one `transformIndexHtml` hook that inserts `marketingSitePageEntry` (`withPageEntry`,
`pageEntryScript` in `business-page.ts`) before `</head>` in build and dev; `businessEditorPage` replaces the one entry;
`check-business-build.mjs` asserts the built editor page carries furnidraw's entry verbatim and each business's rewrite
exactly one, its own. `businessDirectory({ marketingPaths })` takes `publicPaths` from `vite.config.ts`, because
`marketing-site.ts` now reads its catalog through `siteEntry()` (`scripts/lib/site-entry.ts`, top-level await), which
imports the plugin module. `readBusinessCatalogSource` throws "This page has no studio entry." without an entry; `editor.ts`
and `main.ts` install from the page only (`main.ts` analytics reads `appAgrees('analytics')`); `src/app/furnidraw.ts`
is gone. Tests: `page-entry-install.test.ts` (fails closed; installs from the built page), `furnidraw-entry.test.ts`
(renamed; the record, the agreement, D3 saved documents), and the directory, Worker and audit tests.

### B89 Every host is served from its entry

**Handoff** [B89-every-host-from-its-entry.md](handoffs/B89-every-host-from-its-entry.md)

**Size** L · **Depends on** B86 (split from B86 by the orchestrator, 2026-12-11).

**Do.** B66's Do items about hosts and serving:
- Hosts come from the directory, not `PLATFORM_HOSTS`: a record's exact `hosts` (furnidraw.com and www for furnidraw),
  and the development hosts (localhost, 127.0.0.1, `[::1]`, `*.workers.dev`) mapped once to one entry, as the
  directory's development mapping. Businesses keep `<id>.<base domain>` and `<id>.localhost`.
- The Worker and the dev server answer every host through one path, from its entry: there is no `kind: 'platform'`.
- What a host serves is read from its entry's agreement: the built pages, `/llms.txt`, the sitemap and an indexable
  robots.txt with `marketing-site`; `/api/*` and CSP reporting with `account` (B38 refines `/api/*` per endpoint).
- The guard (B66's `business-code.mjs` rule) also fails on `kind === 'platform'` and a fixed host list.

**Acceptance criteria.** B66's criteria about furnidraw.com unchanged, `PLATFORM_HOSTS` and `kind === 'platform'` gone.

**Verify.** `business-host.test.ts`, `business-directory-build.test.ts`, `business-worker.test.ts`,
`cloudflare-production.test.ts`, the SEO and business-build checks.

**As built** (2026-12-11, PR #106, `760d375b9efd1b10fcb31ee9487f5579c82b6883`, 2 review rounds):
- **Directory.** A record may list `hosts`; furnidraw's lists `furnidraw.com` and `www.furnidraw.com`, and
  `businesses/directory.json` holds the `development` mapping (localhost, 127.0.0.1, `[::1]`, `.workers.dev`, to
  furnidraw). `recordHosts` and `directoryHosts` (`scripts/business-directory.ts`) refuse a bad host name, a host twice
  (in a record or across records), a development host (exact or under a suffix) as a record's own, hosts on a pilot
  record, a second mapping, a mapping in a pilot directory (one holding a pilot record) and an entry that is not an
  active record. `index.json` carries `hosts` on every record (empty for a label record) and the mapping. A production
  build (`production: !includeFixtureBusinesses()`) fails without an active marketing-site entry with hosts;
  `check-business-build.mjs` asserts the built hosts and the mapping.
- **Host rule.** `hostEntry(host, table, baseDomain)` (own host, development host or suffix, then a label naming a record
  without hosts); `businessHost`, `PLATFORM_HOSTS`, `RESERVED_HOST_LABELS`, `SITE_ORIGIN` and the `platform` kind are
  gone. `HostAnswer` is `entry{entry}` | `unavailable{name}` | `unknown`. The file directory reads the index for every
  host, answers unknown for all of them without a readable index, and remembers the index and each profile only once read
  well (a null read or a throw is read again on the next request); the Worker keeps one per ASSETS binding (`WeakMap`). The dev server resolves through `directoryHosts` and `hostEntry`.
- **Serving.** `entryRoute(path, entry)` (`src/infrastructure/business/entry-serving.ts`) is the one rule, by agreement
  (`account`: API and CSP reporting; `marketing-site`: the built files; neither: the B35 business answers); the Worker's
  `serveEntry` and the dev middleware only adapt it.
- **Origin.** `siteEntry().origin` (`https://` + the entry's first host) feeds `seoHead`, `marketing-site.ts` and
  `check-search-discovery.mjs`; no browser code read `siteOrigin`.
- **Guard.** `hostRuleIssues` (`business-code.mjs`) over `src/` and `scripts/business-directory.ts`.
- **Differences.** `/business-assets/*` is answered before `protectRequest`, as decided, so on a business host
  `/business-assets/.env` answers the plain 404 (`Not found`) rather than the empty one, and `/business-assets` (no
  slash) is a 404 on every host. The built JS loses the dead `new URL('https://furnidraw.com').hostname`, so the
  `main` and `wardrobe-planner` chunk hashes, and the pages that name them, change.

### B88 What tells FurniDraw from a business is its features

**Size** M · **Depends on** B66 (split from B86 by the orchestrator, 2026-12-11).

**Do.** B86's items about page signals and the operator's grant, so that B86 can put `#fd-business` on furnidraw's page:
- `platformOnly` becomes `operatorGrant`: an agreement may list it, and it is agreed only when listed. The pilot
  directory's check refuses it, so a business still has no price estimates (D9).
- Two features: `marketing-site` (operator-granted; the marketing pages, `/llms.txt`, the sitemap and indexing, read by
  B86's serving) and `analytics` (`requiresBusinessId`, lifted by B38).
- `appAgrees(key)` reads the installed catalog's agreement (false when nothing is installed). Analytics, cloud saving
  and the `/llms.txt` lines read it instead of `hasBusinessScript` and `!businessSource`.
- The guard refuses `platformOnly` and `hasBusinessScript`.

**Handoff** [B88-what-differs-is-features.md](handoffs/B88-what-differs-is-features.md)

**Acceptance criteria.** furnidraw and every business behave as today; no page signal is left; the pilot directory
refuses `price-estimates`, `marketing-site` and `analytics`; with nothing installed nothing is agreed.

**Verify.** `features.test.ts`, `configurability.test.ts`, `business-directory-build.test.ts`, the analytics tests,
`check-businesses.cjs`, `check-business-build.mjs`, the whole `npm test` once.

**As built** (2026-12-11, PR #104, `f5e15b2de535c886f1a29db842230919d1c52feb`, 2 review rounds): `Feature.operatorGrant` replaces
`platformOnly` (`price-estimates`, `marketing-site`); `resolveFeatures` agrees it only when the agreement lists it and no
longer refuses it; `checkPilotAgreement` refuses it ("<label> is granted by the operator only and cannot be agreed in the
pilot directory (B38)"). `marketing-site` (no surfaces) sits after `price-estimates`, `analytics` (`requiresBusinessId`,
`/api/analytics`) after `account`. `appAgrees(key)` in `app/audience.ts`. The analytics client's `enabled` is a function
read on every track and send; its timer, page listeners and token read start with the first event it keeps, and a queue
it may no longer send is dropped. `editor.ts` keeps `businessSource` for the install only. The guard refuses
`platformOnly` and `hasBusinessScript`. Tests: `app-agrees.test.ts` (one process per installed source: furnidraw,
joinery, kitchen-studio, minimal, none, a failed install), `analytics.test.ts` (enabled read each time),
`features.test.ts`, `business-directory-build.test.ts` (each new refusal in the build and in Vite),
`configurability.test.ts`.

### B87 No catalog fallback

**Handoff** [B87-no-catalog-fallback.md](handoffs/B87-no-catalog-fallback.md)

**Size** L · **Depends on** B66, B90 (split from B66 by the orchestrator, 2026-12-11; after B90, which took this from B38, since 2026-12-11,
decided by the orchestrator: the Worker never installs a catalog (B06) and reaches `getDecor` and `frontStyle` through the
AI image contract, so the fallback can go only once B38 passes the request's lookup into that code. A probe at
`fd778ce2`, with the lookups throwing when nothing is installed, failed 334 of the 428 test files, most through
`frontStyle` (`front-styles.ts:94`) and `findHandleKind` at run time: the tests install through one shared helper).

**Do.** B66's "No fallback" item:
- `activeCatalog()` throws when nothing is installed.
- `app/editor.ts` creates `window.furnidraw` only after a successful install.
- The id lookups (`decor-catalog.ts`, `hinges.ts` `findHinge`, `handles.ts` `findHandleKind`) throw when nothing is
  installed.
- `hinge()` and `handleKind()` lose their `?? HINGES[0]` and `?? HANDLES[0]` defaults.
- `frontStyle` and every other reader of `installedItems()` with a registry fallback throw the same way.
- Tests that relied on the fallback install the catalog they mean.

**Acceptance criteria.** B66's: with nothing installed, `activeCatalog()`, `findHinge` and `findHandleKind` throw, and a
business whose install throws has no `window.furnidraw`.

**Verify.** `active-catalog.test.ts`, the hinge and handle tests, `npm run check`.

**As built** (2026-12-11, PR #109, `2eea9539f5390ce52979f1e0a1dd11a726f22cea`, 2 review rounds):
- **No fallback.** `NO_CATALOG = 'No studio catalog is installed.'` (`installed-items.ts`); `installedItems()` returns
  `KnownItems` and throws it, and so does `activeCatalog()`. Every lookup reads `known ?? installedItems()` and nothing
  after it; `knownDecors`, `findHinge`/`hinge`, `accessoryFinishDef`, `piecePreset` (the registry first) and `unitTypeOf`
  gained an optional `known`; `variantById` reads the items only for an entry with a collection. `hinge()` and
  `handleKind()` throw `Unknown hinge: <id>` / `Unknown handle: <id>`. `design-spec-codec.ts` and `materials-schema.ts`
  read only `known` and skip the size check for a kind it does not know (its own field refuses it).
- **Resolution.** `platformDefault(design, known)` gets the items being resolved (`resolving-items.ts`: the collection's own
  and those resolved before it, `ResolveOptions.resolved`); the front and handle slots pass it on. The parameters section's
  checks, own-preset checks and the catalog checks stamp new pieces deep in the domain (hardware limits, hinge rules,
  size kinds, every slot's `assign`), so `resolveCatalog` and the profile codec's section checks run inside
  `withRegistryItems` (`registry-items.ts`): `whileResolving` makes `installedItems()` answer the registries' own items
  for the resolve only and restores it after; nothing is installed and `activeCatalog()` still throws. This is what the
  fallback answered while a page installed, so every resolve gives the same result.
- **Editor.** `installPage(document, window, createAgents)` (`src/app/page-install.ts`) installs the page's entry, then
  makes the agent API and defines `furnidraw` and `wardrobeForge`, inside `main()` before the editor mounts
  (`page-install.test.ts`). Browser workers unchanged; `worker-install-fails.test.ts` covers a worker whose install throws.
- **Tests and scripts.** `tests/helpers/install-platform.ts` (and its `.cjs` twin, which also exports `esm` for a test that
  loads source with `import()`) is imported first by 192 test files; the fallback tests assert the throw.
  `platform-mount.mjs` installs the page's entry on import; `marketing-site.ts` and the Node scripts that build or draw
  designs install `(await siteEntry()).source`. `server-without-catalog.test.ts` answers an image request and joinery's
  `/api/*` in a child process with nothing installed.
- **Guard.** `platform-defaults.mjs` drops `activeCatalog`, `knownDecors` and `findDecor` from `PLATFORM_DEFINITIONS`,
  reports an optional `installedItems()` and a `.get(<collection>, id)` lookup followed by a registry (`REGISTRY_NAMES`);
  `business-code.mjs` keeps `whileResolving` to `registry-items.ts`.

### B91 Every profile is complete

**Handoff** [B91-every-profile-is-complete.md](handoffs/B91-every-profile-is-complete.md)

**Size** L · **Depends on** B87. Added by the owner, 2026-12-11.

**The owner's decisions (2026-12-11).** Every business profile is complete: it states each choice the profile sections
cover, and nothing is decided by omission. A new platform item is not offered to a business until its profile says so.
Nothing changes on furnidraw.com. One task, one PR; the profiles stay files in the repo. A paid feature's payment
choice (`included` or `credits`) is not part of it.

**Do.** As the handoff says: an equality gate first (every fixture's resolved catalog and creation paths recorded), the
stamp writes only what differs, `allow` and `declined` by exact id, every profile written out complete, an absent
choice is a refusal (`profileGaps`), a new platform item is reported, not offered. `accent` is required (`null` for the
app's own colours) and the starting kitchen preset becomes a profile setting (decided by the orchestrator,
2026-12-11). A generator (`npm run profile`) writes and updates profiles.

**Acceptance criteria.** The handoff's. The resolved catalogs and creation paths of furnidraw, joinery, kitchen-studio
and minimal are unchanged; a profile missing any choice is refused with the choice named; furnidraw.com looks and
behaves as before.

**Verify.** `resolved-catalogs.test.ts`, `profile-completeness.test.ts`, the business profile tests, `npm run check`.

**As built** (2026-12-11, PR #110, `1e959a2bcfe2b7320fd4ac9c126abaf308f53c48`, 2 review rounds):
- **Gate.** `resolved-catalogs.test.ts` records platform, furnidraw, joinery, kitchen-studio and minimal, each in its own
  process (`tests/helpers/resolved-catalog-record.ts`): every collection's known, offered, retired and slot defaults,
  every parameter's limit and each kind's start, `featureOn`, methods, the studio as the app reads it and the 54 creation
  paths' stamped pieces as leaf values. Its fixtures did not change after the first commit. It also times parse plus
  resolve of furnidraw's profile, best of 5 (at most 40 ms; about 20 ms in Node).
- **D3.** The stamp writes a stated default only where the piece would not already read it: slots without
  `hasBusinessDefault` (idempotent assigns), methods only where they differ from `pieceMethods`, parameters skipped where
  equal to `saved ?? fallback` except on the nine entries with `unsaved` (always written, with their stock role) and a
  preset's own starting values.
- **Shape.** `allow` and `declined` hold exact platform ids, matched as sets (`offer-lists.ts`); globs and `layer:` are
  refused. Parameter defaults take `"unsaved"` on an entry with `unsaved` (`stated(kind)`; `defaultFor` stays a number).
  The kitchen's starting preset is the kitchen-presets `starting` slot (`readAtCreation`, read by
  `startingKitchenPreset`). `material-families` declares `offer: false`. New pieces are made once per check or resolve
  (`new-designs.ts`), frozen.
- **Complete profiles.** `profileGaps` (`profile-completeness.ts`) runs in the codec (once a profile's shape passes) and in
  `resolveCatalog` (per section, once its shape passes); every fallback in Decision 5 is gone, and a slot needs a default
  only where it can take one. `registryProfile` (`registry-profile.ts`, importers kept to `platform-catalog.ts` by
  `business-code.mjs`) is what `platformCatalog()` and the install helpers resolve. The four profiles were written out by
  the one-time `fill` (removed in the next commit): furnidraw 2,311 lines, joinery 2,560 (421 declined materials).
- **Studio.** `name`, `lengthUnit`, `accent` and `startingRoom` are required; `accent` and `startingRoom` take `null`
  (`FieldBase.nullable`), which the resolved studio leaves out (`studioSettings`). furnidraw states `cm`, `null` and
  `null`: the code disagreed with the handoff's `"bedroom"`, which places a wardrobe's room where an absent room starts
  without one (`editor-model.ts` `FIRST_PIECES`), so `null` is how furnidraw states "as before".
- **Loud.** `buildBusinessDirectory` checks every business before failing and lists each one's problems as `path:
  message`. `npm run profile -- gaps | decline | adopt | new` (`scripts/business-profile.ts`). `check:architecture` rule
  11 (`saved-fields.mjs`): a `savedField(` reader outside a definition belongs to an entry with `unsaved`.
- **Tests.** `tests/helpers/complete-profile.ts` (`completeProfile`, `completeCollection`, `changeCollections`,
  `changeParameters`) with fill's rules; 112 existing test files, `method-walk.ts` and `scripts/check-business-build.mjs`
  changed, 45 of them only to install the platform (the stamp now reaches lookups for every profile), and two test files
  are new. Golden tests unchanged.
- **Left as they are (Decision 11).** The `defaultFor(...) ??` registry arms in `starting-values.ts` and
  `catalog-checks.ts` are unreachable for a complete profile and stay for test registries; `familyDefault` stays for
  pieces saved before methods; slot `platformDefault` is read only by `registryProfile`; `DEFAULT_LENGTH_UNIT` is the
  visitor's own preference before a studio's unit applies; the agreement's "absent means every feature" path is unused
  by the directory and stays.

### B37 Database: businesses and each design's business

**Size** M · **Depends on** B35. Split (decided by the owner for the First customer milestone, 2026-12-10): addresses, members, stored profiles and the audit
are **B60** (Deferred). No publish step here.

**Do.** One migration:
- `businesses` (id, status), with the row `furnidraw`; businesses and their profiles still come from B35's file
  directory;
- `business_id` on `design_sessions`, default `furnidraw`; a trigger refuses an unknown or suspended business; a design's
  business and owner cannot change after it is created;
- isolation: a design is read and changed only under its own business; replace the open read in `session_read` with
  `open_shared_session(id, business)`, so a share link opens only on its business's own address.

Update `database.types.ts`.

**Handoff:** [docs/handoffs/B37-businesses-database.md](handoffs/B37-businesses-database.md). Decided by the
orchestrator (2026-12-10): the business check lives in the existing `private.version_session()` trigger (also inside
`account_merge`'s transfer); `session_read` becomes owner-only and `open_shared_session(id, business)` is the only read
of someone else's design, so the one client read (`loadPublicSession`, called by `session-bootstrap.ts`) moves to it in
B37 and asks as the installed business (`furnidraw` on the public app); the follow policies get `security definer`
helpers. Saving the business and the library per business stay B38. The SQL tests run on a local Postgres through a
new `npm run check:supabase-sql` (a stub for Supabase's `auth`), not in CI. Runs beside B23 (Parallel pairs).

**As built** (merged 2026-12-10, `85162f8`): `supabase/migrations/20261210120000_businesses.sql`. `public.businesses
(id, status, created_at)` with `furnidraw`, no client grants; the id check equals `BUSINESS_ID_PATTERN` (now exported from
`business-host.ts`, compared by `business-database.test.ts`). `design_sessions.business_id` (default `furnidraw`,
foreign key, insert grant only). The owner's list index is `(owner_id, business_id, updated_at desc, id)`: it serves
today's owner-only list and B38's owner-and-business list (corrected by the orchestrator in review: the handoff's
business-first index left today's list without an index). `private.version_session()` refuses an unknown or suspended
business on insert, any change of business (also in a transfer) and any change to a suspended business's design; it asks
`public.business_status(id)` (`security definer`, `execute` for `authenticated` and `service_role` only), because a
`security invoker` trigger cannot reach `private` as `authenticated`. `session_read` is owner-only;
`public.open_shared_session(p_id, p_business)` is the only read of someone else's design (`loadPublicSession(client, id,
business, known)`, called with `activeCatalog().business` by `session-bootstrap.ts`). The follow policies call
`private.session_is_public` and `private.creator_has_public_session` (`execute` only; following is not limited to a
business yet). `npm run check:supabase-sql` (`scripts/check-supabase-sql.cjs`) runs every migration and the four SQL
tests on a throwaway local Postgres, with upgrade hooks (`supabase/tests/local/upgrade/<migration>.before|after.sql`).
Not verified: the migration on the hosted projects (the human step).

**Acceptance criteria.**
- [ ] The migration applies on a fresh database and on a copy of development; existing designs get `furnidraw`.
- [ ] SQL tests: a design of one business is not returned for another, shared or not; a design cannot move between
      businesses; `session_access.sql` and `account_merge.sql` pass, and `account_merge` keeps each design's business.

**Human steps.** Apply to development, run the SQL tests there, then apply to production.

### B60 Database: addresses, members, stored profiles, audit

**Size** M · **Depends on** B37, B59 · **Deferred** (decided by the owner for the First customer milestone, 2026-12-10)

**Do.** (Moved from B37.) One migration adding to `businesses` its name, published profile and `agreement` (the feature
keys the operator allows, B45's `CatalogSource.agreement`; null means every feature), and:
- `business_addresses` (host, business, verified);
- `business_members` (business, user, role: `owner`, `admin`);
- `business_profiles` (immutable versions: document, schema version, status `draft`/`certified`/`published`/`retired`,
  certification result and coverage, checksum, author);
- `business_audit`.

Row-level security: members read and change only their business's rows, by role. Profiles change only through
`security definer` functions that check the role and write the audit. Publishing needs `certified` (B59).

`supabase/tests/business_isolation.sql`: a member of one business cannot read or change another's profiles, members,
addresses or audit; a non-member reads nothing.

**Human steps.** Apply to development, run the SQL tests there, then apply to production.

### B90 The server enforces features and reads the business's catalog

**Handoff** [B90-server-enforces-features.md](handoffs/B90-server-enforces-features.md)

**Size** L · **Depends on** B89 (split from B38 by the orchestrator, 2026-12-11: the server's half of B38, which was B46).

**Do.**
- The Worker resolves the host entry's catalog (parse and `resolveCatalog`, cached per isolate by id and profile text)
  and passes `{ entry, catalog }` to `handleApi`; `active-catalog.ts` stays out of the Worker (B06). This replaces B35's
  "the Worker never parses a profile".
- Every endpoint belongs to one feature (`featureForEndpoint` with prefixes; `/api/account/merge` is `account`'s); the
  router refuses a feature's endpoint with 403 when `featureOn` is off, before any handler runs. `/api/credits/spend`
  also checks the feature its `paidAs` names. The payment webhooks and the CSP report belong to no feature and are
  served as today.
- `/api/design-images` reads the request's items: `parseDesignImageRequest(value, known)` with `materialsSchemaFor`,
  `frontsSchemaFor`, the leaf-decor check, `selectedDecors`, the configuration summary and the decor prompt manifest
  through `knownItems(catalog)`, so a business's own materials, front styles and handles are accepted and described.
- `analytics_events.business_id` (default `furnidraw`), written by the server from the request's entry.

**Acceptance criteria.**
- [ ] An AI image, a checkout, an order or a spend on a business without that feature is refused with 403, whatever the
      page sends.
- [ ] A payment completed before a business switched credits off is still credited by its webhook.
- [ ] The public app's endpoints behave as today.
- [ ] A business's own items reach the image prompt on its host and are refused on furnidraw.com.

**Verify.** New `feature-endpoints.test.ts`, `credits.test.ts`, `ai-design-images.test.ts`, `security-hardening.test.ts`,
`analytics.test.ts`, golden tests.

**As built** (2026-12-11, PR #107, `c645048aec4729628ba9db15c9a68fb21dba89bb`, 2 review rounds):
- **Catalog.** `entryCatalog(entry)` (`src/infrastructure/business/entry-catalog.ts`; beside the directory adapter, since
  `parseBusinessProfile` is infrastructure and application may not import it) parses and resolves an entry's profile,
  cached per isolate by id and by the agreement, assets and profile text; a failure logs `business_catalog_failed` with
  the id and throws (500 with the request id). The Worker resolves it only for an `/api/` path, so a broken profile never
  stops the entry's pages. `handleApi(request, env, { business: { entry, catalog }, ... })` (`RequestBusiness`,
  `application/business/business-directory.ts`); `designImageDev()` resolves the host with `resolveDevBusinessHost`
  over `devSourceDirs(root)` and refuses (404) what `entryRoute` does not send to the API. `sessionAudience` moved to
  `src/app/session-audience.ts` (re-exported by `audience.ts`) so the Worker can name the audience.
- **Endpoints.** `featureForEndpoint` matches a listed path or one under it; `account` lists `/api/account/merge`,
  `credits` also the test-mode `/api/payments/test/checkout` and `/complete`. `featureRefusal` (`src/app/api-features.ts`)
  runs first in `handleApi`: 403 `{ error: 'feature-off', feature }`, and for a spend the `paidAs` feature too.
  `UNOWNED_ENDPOINTS`: `PAYMENT_WEBHOOK` (exported by `credit-http.ts`) and `/api/security/csp-report`.
- **Images.** `parseDesignImageRequest(value, known)` with a contract built per `KnownItems`; `selectedDecors`,
  `decorSwatchInputs`, `serializeConfigurationSummary`, `serializeConfiguredDecorManifest`, `handlesDescription` and
  `generateDesignImage` take `known`; `findDecor`/`getDecor`, `frontStyle`, `resolveFronts`, `madeStyle`,
  `findHandleKind`/`handleKind`, `resolveHandle`, `findHandleFinish`/`handleFinishDef`, `findAccessoryFinish`,
  `hardwareDescription` and `accessoryDescription` take it as an optional last argument that, when given, is the only
  source (the browser passes nothing). `handleDesignImage` requires `known` in its options. `materialsSchema` and
  `frontsSchema` are gone.
- **Analytics.** `20261211120000_analytics_business.sql`; `handleAnalytics(request, runtime, business)`; `checkout_started`
  carries the request's business; orders record no business, so `payment_settled` leaves the column to its default.
- **Tests.** `feature-endpoints.test.ts` (refusals through the Worker, the webhook on a credits-off entry, the route walk,
  joinery's own items), `entry-catalog.test.ts`, `supabase/tests/analytics_business.sql` and an upgrade hook; tests that
  call `handleApi` or the image handler directly pass furnidraw's through `tests/architecture/furnidraw-business.ts`.

### B38 Designs belong to their business

**Handoff** [B38-designs-belong-to-their-business.md](handoffs/B38-designs-belong-to-their-business.md)

**Size** L · **Depends on** B35, B37, B45, B66, B88, B86, B89, B90 (B46 is merged into this task and split out again as B90, by the
orchestrator, 2026-12-11; B38 runs beside B90 and merges after it, because lifting the pilot limits opens `/api/*` on a
business host). Split (decided by the owner for the First customer milestone, 2026-12-10): the database directory is
**B61** (Deferred); B35's file directory stays the directory.

**Do.**
- Saving writes `business_id` from the installed business (`infrastructure/supabase/project-repository.ts`); listing,
  loading, deleting and sharing filter it; B37's trigger already refuses unknown or suspended businesses.
- The design library and the restore list only that business's designs. Browser drafts stay per origin: every business
  has its own host (decided by the orchestrator, 2026-12-11).
- Shared links: a design shared on one business's host opens on that host only; elsewhere it says it belongs to another
  studio (`shared_session_elsewhere`, beside B37's `open_shared_session`).
- **Lift B35's pilot limits** on `sharing`, `account` and `analytics`: they lose `requiresBusinessId`. `credits` (and
  `drawings`, `ai-images`) stay out until B61, so `pilot` stays until then.

**As built** (2026-12-11, PR #108, `41b89fe974d0cfe4a0b4a2d7be4d95766f2d760a`, 3 review rounds): `SupabaseProjectRepository(client, ownerId, business, known)`: `session-bootstrap.ts` passes
`activeCatalog().business` (the handoff's `installedCatalogSource().business`, which is `undefined` on the public app; the
two name the same business); the insert writes `business_id`, and `list`, `load`, the update, `delete` and `visibility`
filter it, so the library (`createDesignCollection`) and the restore (`repository.list()[0]`) see only that business's
designs. A refused insert (42501) throws `STUDIO_CLOSED_MESSAGE`, "This studio is not taking new designs right now.", and
reaches people as the save error does today. Browser drafts stay per origin, keys unchanged. Shared links:
`20261211130000_shared_session_elsewhere.sql` adds `public.shared_session_elsewhere(p_id, p_business)` (`security
definer`, `anon` and `authenticated`, a boolean only); when `open_shared_session` returns nothing, the bootstrap asks it
through `unopenedShareMessage` and warns "This design belongs to another studio. Open it from the link that studio gave
you." or "This shared design is private, removed, or unavailable." (also when the question fails); `sharedSession` stays
`'invalid'`. The follow helpers are unchanged (decision 6): their callers are the `session_follows` and
`creator_follows` insert policies, whose rows carry no business. The guest handover's offer still lists a guest's designs
of every business: a guest identity lives in one origin's storage, so it holds one business's designs. Tests: a fake
`design_sessions` table behind the real client (`tests/architecture/design-sessions-table.ts`) with designs under two
businesses (`design-collection.test.ts`, `automatic-session.test.ts`), `shared-session.test.ts`, and
`business_sessions.sql` extended. The pilot limits (last commit): `sharing`, `account` and `analytics` lose `requiresBusinessId`;
`credits` keeps it, so `drawings` and `ai-images` stay refused ("requires per-business credits (B61)"), and the operator
grants stay refused ("cannot be agreed in the pilot directory (B61)"); `pilot` stays until B61, and a pilot record still
lists no hosts. The fixtures `joinery` and `kitchen-studio` agree `sharing` and `account` (`minimal` and `closed` do
not), so joinery's `/api/*` reaches the API; `check-businesses.cjs` expects joinery to ask its Supabase project and
minimal to ask nothing. After B90 merged, `joinery` also agrees `analytics` (its events are tagged by B90's server) and
`check-businesses.cjs` expects its events at its own `/api/analytics`; on joinery the API answers `credits` with 403
`feature-off` (`design-image-dev.test.ts`, `business-worker.test.ts`).

**Acceptance criteria.**
- [ ] A design saved on a business's host carries its `business_id`; its library lists only that business's designs; its
      share link opens only on that host.
- [ ] Sharing on the public app works as before.
- [ ] A pilot record may agree `sharing`, `account` and `analytics`, and still not `credits`.

**Verify.** `supabase/tests/session_access.sql` and `business_sessions.sql` (extended), `automatic-session.test.ts`,
`design-collection.test.ts`, `scripts/check-design-workspace.cjs`, `check-businesses.cjs`.

### B61 Directory from the database

**Size** M · **Depends on** B38, B60 · **Deferred** (decided by the owner for the First customer milestone, 2026-12-10)

**Do.** (Moved from B38.)
- The Supabase adapter of `BusinessDirectory`, with a 60-second cache; the file adapter stays for development and tests.
- The directory returns the business's `agreement` with its profile; it reaches `installCatalog` as
  `CatalogSource.agreement` (B45). Operators may agree `credits`, `account` and `sharing` once their routes enforce
  business isolation. Resolve and cache the published profile and its page branding by business and revision.
- When `pilot` goes, give the build another way to know the fixtures directory: B89's `directoryHosts` refuses `hosts`
  on a pilot record and a `development` mapping in a directory that holds one (noted by the orchestrator, 2026-12-11).

**Acceptance criteria.**
- [ ] A newly published profile is served within 60 seconds with no deploy.

### B46 The server enforces features per business

**Merged into B38.**

---

## Part 7: Businesses manage it themselves

### B39 Staff sign-in

**Size** M · **Depends on** B38, B60 · **Conditional (after the call)** (decided by the owner for the First customer milestone, 2026-12-10). Staff are a
business's members, and members are B60's table: starting this task pulls B60's `business_members` forward. Split: the
operator page and the business admin shell are **B62** (Deferred).

**Do.**
- **Staff.** Signed-in members of a business are its staff: B45's `sessionAudience(session)` returns `'staff'` for
  them on that business's host, so features switched on for staff only appear for them (and the server checks the same
  in B38's endpoints).

**Acceptance criteria.**
- [ ] Under `joinery`, a signed-in member sees Make and drawings; a client on the same address does not.
- [ ] Members of one business are not staff on another's address.

### B62 Operator page and business admin shell

**Size** L · **Depends on** B39, B61 · **Deferred** (decided by the owner for the First customer milestone, 2026-12-10) (B40 is merged into this task)

**Do.** (Moved from B39.)
- **Operator.** An operator page (`admin.html`, a Vite entry, on FurniDraw's own host, for operators only): create a business
  (id, name, address), invite its first owner by email, set the features its agreement includes (D12), suspend and resume
  it, see its profile versions and certification, and import supplier libraries (B22, B25). Every action goes through checked database functions and the
  audit.
- **Business admin.** `admin.html` on a business's host: sign in, then a shell whose sections are generated in B42. Owners invite and
  remove admins; the last owner cannot be removed. Reuse the editor's components and tokens so the admin carries the
  business's look.
**Acceptance criteria.**
- [ ] An operator creates `acme`, and `acme.<BUSINESS_BASE_DOMAIN>` opens a studio named Acme with platform defaults
      within a minute, with no deploy.
- [ ] A non-operator is refused by every function (SQL test).
- [ ] An owner invites an admin who then signs in and sees the shell.
- [ ] Members of one business cannot see or change another (SQL and function tests).

### B40 Business admin: sign-in and members

**Merged into B39, now in B62.**

### B41 Drafts: preview, certify, publish, roll back

**Size** M · **Depends on** B59, B62 · **Deferred**

**Do.** The mechanics every admin form uses: a change saves a **draft** version, validated with the codec, errors shown
next to their fields; **Preview** opens the studio with the draft for members only (checked by the Worker); **Certify**
runs `certifyCatalog` on the server and stores the findings and coverage; **Publish** needs a passing certification and
shows the difference from the published version (`diff` from B59); **Roll back** republishes an earlier certified
version. Retirement rules from B18 apply on publish. Changing defaults never changes existing designs (D3).

**Acceptance criteria.**
- [ ] A draft is invisible to clients until published; preview shows it to members only.
- [ ] A draft that cannot be built cannot be published, and the findings say why.
- [ ] Removing a published item forces it to *retired*.
- [ ] A platform change that makes a saved profile invalid is met by a profile migration, never by a profile that no
      longer loads. B11 is the example: once `plinthHeight` applied to wardrobes, a profile whose range left out 8 cm
      but gave only a kitchen default became invalid (`checkParameterChoice` asks for a default per kind). Before
      profiles are stored in the database (B37) such a change could only touch the repository's files; from then on a
      migration fills what the new rule needs, and certification reports it.

### B42 Admin generated from the registries

**Size** L · **Depends on** B41, B25

**Goal.** No admin page is written by hand for a parameter, a collection or a method. Adding one to a registry adds it
to the admin.

**Do.** One renderer in `src/presentation/business-admin/` over the field descriptors and the registries:
- **Construction**: parameters grouped by their `group`, each a field with its unit, the platform range and the limits
  from the business's hardware and methods (B07) shown and enforced, and the business's range and default; method
  families as choices with allowed and default, each with its label, help and picture.
- **Libraries**: one list editor per collection: search and filter, offered on or off by item or by supplier library,
  defaults per slot, retire, a form for own items generated from the collection's fields, and spreadsheet import and
  export (B25).
- **Features**: each feature the agreement includes, on or off for clients and for staff, with its label, help and the
  features it needs; features outside the agreement are shown as not included, never as switches.
- **Studio**: name, logo and accent colour (checked for readable contrast).
- A live preview of a sample piece from the draft where the section has one.

**Acceptance criteria.**
- [ ] A test-only parameter, collection, method family and feature, registered in a test, appear in the admin, save
      to a draft and certify (collections also import from a sheet), **with no admin code**.
- [ ] An admin switches to dowels, 19 mm stock and legs, imports 50 own materials from a sheet, adds an own hinge with
      its datasheet values, previews a kitchen unit in Make, certifies and publishes; clients' new pieces use them.
- [ ] A value outside the limits cannot be saved, and the message names what limits it.

**Verify.** New admin tests; a Playwright run of the scenario.

**Rails after a change of depth** (decided by the orchestrator, 2026-12-10). After B14, a parameter that changes a
piece's clear fitting depth (`backThickness`, `backGrooveLip`, the back type, `fittingSetback`) does not re-face its
fixed rails; only a resize and `minHangingDepth` do (`interior-values.ts` `faceRails`). Today no editor field sets them
on a piece that already has rails. When the admin or a piece's settings can, the change runs `faceRails` over the piece,
as `minHangingDepth`'s assign does, so the rails and the manufacturing check agree.

### B43 Pictures and textures

**Size** M · **Depends on** B41

**Do.** Storage `business-assets/<business>/`, public to read, written only by the business's admins (supplier
libraries under `supplier-assets/`, written by operators); the `asset` field descriptor uploads to it, singly or as a
batch matched to a sheet's file names. Images only (PNG, JPEG, WebP; no SVG), size and dimension limits, the type checked
from the file's bytes; textures resized to the sizes the 3D view uses.

**Acceptance criteria.**
- [ ] An admin uploads a texture for an own material and a logo; both show in the preview.
- [ ] An SVG, an oversized file or a file in another business's folder is refused.

---

## Part 8: Acceptance

### B44 Acceptance: two businesses side by side

**Size** M · **Depends on** all

**Do.** `scripts/check-business-onboarding.cjs` (Playwright, against development) runs the scenario below. Turn
`docs/business-studios.md` into the guide for onboarding a business and for the three cases of *When a business asks*,
and update `CLAUDE.md`.

**Scenario: all must pass, with no commit and no deploy between steps 1 and 7.**
1. An operator creates two businesses, `alpha` and `beta`, invites their owners, and imports one supplier library.
2. `alpha`'s owner sets: dowel joints, grooved 8 mm backs, 19 mm stock, legs at 120 mm, 1 mm edge banding, side-mount
   drawers, top between the sides, inset 22 mm fronts with 2 mm reveals, its stock sheet; imports its materials from a
   sheet with textures; adds an own hinge with its datasheet values and picks the supplier library's handles; adds an own
   washing machine and an own wardrobe preset; offers kitchens, laundry rooms and dressings under its own category names;
   sets its name and logo. It previews, certifies and publishes.
3. `beta`'s owner sets: cam joints, 18 mm stock, a 100 mm plinth; a few platform materials and finishes; platform
   accessories; kitchens only, with narrower base unit widths; its name and logo. It publishes.
4. A client on `alpha`'s address designs a kitchen, a laundry room with a stacked tower, and a walk-in dressing. They see
   only `alpha`'s materials, accessories and presets, and Make, the cutting list and the drawings show `alpha`'s
   construction and codes.
5. A client on `beta`'s address sees only kitchens, only `beta`'s choices and widths, and cam joints on a plinth in Make.
   `alpha` has switched Make and drawings to staff only: its client sees neither, and its signed-in staff see both.
   `beta` has switched credits off: its clients see no wallet, no prices and no AI image. `alpha` keeps credits on, and
   its client buys a pack and makes an AI image as on furnidraw.com.
6. `alpha` changes its default plinth to legs at 150 mm and publishes; the client's existing kitchen is unchanged, a new
   one uses 150 mm legs.
7. `alpha`'s client's shared design does not open on `beta`'s address or on furnidraw.com, and each business's members
   see only their own business in the admin.
8. A developer registers one new parameter; after a deploy it appears in both admins with the platform default, and
   neither business's studio changes until it sets the value.
9. furnidraw.com is unchanged: goldens, baseline hashes, buildability and the existing Playwright checks pass.

**Acceptance criteria.**
- [ ] The scenario passes end to end on development, recorded with screenshots in the pull request.
- [ ] `npm run check` passes; every published profile certifies in CI; the architecture check finds no
      business-specific code, and the constants and closed-list ratchets are empty.
