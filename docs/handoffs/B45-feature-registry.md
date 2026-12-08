# Handoff: B45 Feature registry and switches

You are picking up the next task of the business studios plan, after B07. Read this whole handoff before you start.

## Context in three sentences

Today a tool appears when the selected piece's furniture kind supports it (`autoDesign` and `sketch` on the furniture
module, read by `toolsOf` in `src/domain/wardrobe/contextual-actions.js`). Paid uses are counted by credits
(`CREDIT_FEATURES` in `src/domain/credits/credit-catalog.ts`), and nothing can switch a feature off for one business.
This task adds **one feature registry** and **one question every surface asks**, `featureOn`. With it, a business turns
each feature on or off for its clients and its staff from its profile, and the public app shows exactly what it shows
today.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: "Decisions" (**D12** is this task), "Rules for every task", and the B45 section. Also
   B46 (the server enforces the same switches), B39 (the operator sets the agreement) and B40 (staff sign in), which
   build on what you build.
3. What B02–B06 built: `src/domain/catalog/` (`profile-sections.ts`, `resolve-catalog.ts`, `active-catalog.ts`),
   `src/infrastructure/serialization/business-profile-codec.ts` (`PROFILE_SECTION_SCHEMAS`), the guards
   (`scripts/architecture/`, `scripts/closed-lists.json`, `scripts/fixed-constants.json`) and `docs/business-studios.md`.
4. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B07's last commit, but code moves. Before you
rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the difference and
report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch: `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b
  claude/biz-B45-features FETCH_HEAD`. Before you begin, check that `src/domain/construction/parameter-limits.ts`
  exists. That file is B07's, and it tells you that you have the right base.
- Commit on `claude/biz-B45-features` and push there. Never push to `develop` or `main`. Open a pull request only if
  you are asked to.

## What it must not change

- **The public app, exactly.** With the public catalog, every toolbar, menu, panel, link and agent tool is what it is
  today. Record that first (decision 7) and keep the recording green throughout.
- Golden output, the hashes in `tests/fixtures/editor-baseline.json`, buildability, and every B01–B07 test.
- **Designs.** A design keeps everything a switched-off feature made: a sketch's layout, a room, a drawing revision. It
  opens, shows and saves back byte for byte. Switching a feature off hides **ways in**, never data.
- **No live switching.** A catalog is installed once when the editor mounts. A different profile means a new mount.
  Never re-render surfaces on a catalog change.

## What exists today (verified at B07's last commit)

- **Toolbar and menus are already pure data in the domain:** `src/domain/wardrobe/contextual-actions.js` (79 lines).
  - `toolsOf(module)` gives a piece's tools: `auto` (only if `module.autoDesign`), `add-item`, `resize`, `sketch`
    (only if `module.sketch`), `make`, `drawings`, `more`.
  - `menusOf().more` gives the More menu.
  - `furnitureMoreFor(selection, compact)` moves `auto` into More on a compact toolbar.
  - `contextualActions(selection, capabilities, compact)` gives every selection's actions: `none`, `studio`,
    `installation`, `fixture`, `make`, `item`, `divider`, `leaf`, `wall`, `opening`, `ceiling`, and the room pieces.
  - The other lists are also data: `makeViewActions`, `leafCountActions`, `roomPieceMoreActions`.
- **Keyboard:** no shortcut opens a feature today. The only letter shortcut is `r` (a quarter turn,
  `bindings/keyboard.js` and `room-wiring.ts`), which is core. Do not invent shortcuts. The registry still gives
  every feature a `shortcuts` field, so one added later is switched with its feature.
- **Links into the editor:**
  - Starter links (`domain/project/starter-design.ts`): `?starter=wardrobe|kitchen|piece`.
  - `#spec=` and `#design=` (`app/editor.ts`).
  - `?welcome=` (`experience/experience.ts`).
  - `?view=designs` and `?return=`/`?keepwork=` (`app/return-visit.ts`).
  - `?checkout=` (`infrastructure/credits/credit-http.ts`).
  - **There is no `?tool=` link.** The plan's acceptance line "`?tool=sketch` does not open it" is wrong. Replace it
    with decision 6 and note the change in the plan.
- **Agent API:** `src/app/agent-api.ts` registers `design_guide`, `check_design`, `build_design`, `describe_design`,
  `design_link` and `inspect_design`, both on `window.furnidraw` and as WebMCP tools. `inspect_design` returns the Design
  check. A design spec's `layout` builds a sketch (`docs/sketch.md`), so it belongs to Sketch.
- **Credits:**
  - Presentation: `src/presentation/credits/` (wallet, gate, client) and `src/presentation/ai/design-image-credits.ts`.
  - Platform: `src/app/credit-platform.ts`, mounted in `src/app/design-workspace.ts`.
  - Marketing prices: `src/presentation/marketing/credit-prices.ts`.
  - Server: `src/app/api-router.ts`, `infrastructure/credits/`. The server side is **B46**, not this task.
- **Sketch entry points:**
  - The toolbar `sketch` action.
  - "Draw your own" in Add furniture (`editor/furniture-catalog.ts`, `sketch/sketch-wiring.ts`, `editor-runtime.ts`).
  - A spec's `layout`.
- **Studio:** `selectionState.viewMode = 'studio'` (`editor/room-wiring.ts`, `editor-runtime.ts`), the `studio`, `wall`,
  `opening`, `ceiling` and room-piece selections, and the Studio panels.
- **Profile sections:** `PROFILE_SECTIONS` = studio, parameters, collections (`profile-sections.ts:99`). Each section has
  a schema in `PROFILE_SECTION_SCHEMAS` (`business-profile-codec.ts:74`).
- **Fixtures:** `tests/fixtures/businesses/{joinery,kitchen-studio,minimal}.json` and their README. None has `features`.

## Decisions for this task

1. **The registry.** `src/domain/features/feature-registry.ts`, in the shape of the other registries (frozen entries
   from `defineFeature`, a duplicate-key check, a `feature(key)` lookup, a `featureRegistry(list)` a test can bind):
   ```ts
   defineFeature({
     key, label, help,
     requires?: FeatureKey[],          // assembly requires make; ai-images and drawings require credits
     appliesTo?: (piece) => boolean,   // asks the furniture module (autoDesign, sketch), never a list of kinds
     paidAs?: CreditFeatureKey,        // the CREDIT_FEATURES key; never a price or a number here
     defaultFor: { clients: boolean, staff: boolean },  // a new business's choice; the public app's own state
     surfaces: {                       // every way in, declared once, read by every surface
       actions?: string[],             // contextual-actions keys
       panels?: string[],              // mount ids the editor skips when off
       links?: string[],               // URL parameters or hash keys the editor ignores when off
       agentTools?: string[],          // agent-api tool names that refuse when off
       shortcuts?: string[],
       endpoints?: string[],           // for B46; declared now, enforced there
     },
   })
   ```
   Build the feature list **from the code**, not from this handoff. The plan's candidates are Auto design, Sketch, Make,
   assembly, technical drawings, AI images, credits, Studio rooms, Design check, welcome and moods, sharing, and saving
   to an account. Confirm each against the code and drop any that has no surface of its own. Everything else is
   **core**: a `CORE_ACTIONS` record in the same file, one reason per key ("Add: the editor does nothing without it").
   Classify both lists in `scripts/closed-lists.json` as B06 requires.

2. **Three layers, two audiences, one function.** In `src/domain/features/feature-on.ts`:
   ```ts
   featureOn(catalog, key, audience: 'clients' | 'staff', piece?): boolean
   ```
   A feature is on when all of these hold:
   - the platform has it;
   - `appliesTo(piece)` holds (when a piece is given);
   - the operator's agreement includes it;
   - the business's choice for that audience is on;
   - every feature in `requires` is on, by the same rules.

   Pure, with no DOM and no `activeCatalog()` inside it: the catalog is an argument, so the Worker (B46) uses the same
   function. Also give `featuresOn(catalog, audience, piece?) => ReadonlySet<FeatureKey>`, for surfaces that filter
   lists.

3. **The `features` profile section.**
   - Add one entry in `PROFILE_SECTIONS` and its schema in `PROFILE_SECTION_SCHEMAS`:
     `{ "features": { "<key>": { "clients": bool, "staff": bool } } }`.
   - Unknown keys fail, naming the path.
   - A missing feature or audience takes `defaultFor`.
   - Switching a feature on while something it `requires` is off is a profile problem that names both
     ("ai-images needs credits").
   - `{ "schemaVersion": 1 }` stays valid and resolves to the public state.

4. **The agreement comes from the operator, not the profile.** Add `agreement?: readonly FeatureKey[]` to
   `CatalogSource` (`active-catalog.ts`) and to `resolveCatalog`'s context, never to `BusinessProfile`. When it is
   absent, the agreement is every feature. B39 will set it. A profile that switches on a feature outside the agreement
   resolves with that feature off and reports it in the catalog's notes. It is not an error, because the operator can
   change the agreement after the business saved its choice.

5. **Audience.** Until B40 everyone is a client. `src/app` provides the audience (a `features` port:
   `on(key, piece?)`) built from `activeCatalog()` and the session. Presentation never calls `activeCatalog()` or
   reads the audience itself (B06 catalog boundary). Write the B40 hook as one function, `sessionAudience(session)`,
   that returns `'clients'` today.

6. **Every surface asks, through the registry's `surfaces`.**
   - **Toolbar and menus:** `contextualActions`, `furnitureMoreFor`, `furnitureMoreActions` and the Make menus take an
     `allowed: (actionKey) => boolean` argument, defaulting to all. They drop an action whose feature is off. Keep
     these functions in the domain and pure.
   - **Panels and bindings:** a panel whose feature is off is **not mounted**, so it has no listeners or DOM.
   - **Links:** a starter link or hash key that belongs to a feature that is off is ignored (the editor opens as if it
     were absent). A `#spec=` with a `layout` while Sketch is off builds without the sketch, or refuses with a clear
     problem. Pick one, say which, and test it.
   - **Agent API:** a tool whose feature is off is not registered as a WebMCP tool, and its `window.furnidraw`
     function returns `{ ok: false, problems: [{ path: '', message: '<label> is not available here' }] }`.
   - **Credits off:**
     - No wallet, balance, price or buy sheet is mounted.
     - AI images and technical drawings are off, through `requires`.
     - Nothing calls `/api/credits`.
     - With credits on, everything is charged exactly as on the public app (same `CREDIT_FEATURES`, packs and rules).
   - **Design check:** if it is a feature, the manufacturing gate behind drawings and Make still runs. Switching off
     the panel never switches off a check that blocks manufacture.

7. **A recording of the public app first, in its own commit, before any behaviour.**
   `tests/fixtures/public-surfaces.json` records:
   - `contextualActions` for every selection, compact and wide, and for every furniture kind and capability set;
   - `furnitureMoreFor`;
   - the agent tool names;
   - the starter links that open something.

   `tests/architecture/features.test.ts` compares the public catalog's surfaces with it. The recording must not change
   in any later commit.

8. **An architecture rule.** Every action key in `contextual-actions.js` and every panel the editor mounts is either a
   feature's surface or in `CORE_ACTIONS`. Otherwise the check fails, naming the key. Put it in
   `scripts/architecture/` next to the B06 rules and run it from `npm run check:architecture`. A test proves it fails on
   an unclassified key.

9. **Fixtures.**
   - `minimal.json`: Sketch and Auto design off for both audiences.
   - `joinery.json`: Make, assembly and drawings on for staff and off for clients.
   - `kitchen-studio.json`: credits off.

   Update the fixtures README, and keep the byte-for-byte codec formatting.

10. **Commits, in order:**
    - (a) the public recording and its test;
    - (b) the registry, `featureOn`, the section, schema and agreement, with tests;
    - (c) the surfaces (toolbar and menus, panels, links, agent API, credits) and the architecture rule;
    - (d) the fixtures and the acceptance tests;
    - (e) docs.

    A behaviour change for the public app is a bug. There should be none.

## Tests

- `features.test.ts`:
  - **Off:** for every feature, no surface reaches it (actions in every selection, compact and wide; More; panels
    mounted; links; agent tools).
  - **On:** every declared surface reaches it.
  - **Test-only feature:** bind a registry with an extra feature declared over an existing action, then switch it
    off. The action disappears everywhere with no other code.
  - **`requires`:** credits off turns off AI images and drawings; switching on AI images with credits off is a profile
    problem.
  - **Agreement:** a feature outside it is off whatever the profile says, and is reported.
  - **Audiences:** `joinery` has Make and drawings on for staff and off for clients.
  - **Designs:** a design with a sketch layout and a room, opened under `minimal` with Sketch off (and Studio off, if
    Studio is a feature), saves back byte for byte.
- `resolve-catalog.test.ts`: the `features` section, unknown keys, defaults.
- The public recording (decision 7).
- Editor: `scripts/check-add-item-flow.cjs`, and one Playwright run of the wardrobe toolbar under `minimal`
  (no Sketch, no Auto design) and under `kitchen-studio` (no wallet). Use `/opt/node-tools/node_modules/playwright` in
  cloud sessions (CLAUDE.md, Known gaps).

## Docs

- `docs/business-studios.md`: the feature list and the core list with reasons; the three layers and two audiences; how
  to add a feature (one `defineFeature`, its surfaces); that designs keep what a switched-off feature made.
- `docs/extending-editor.md`: a new tool or panel declares its feature or its core reason, or the check fails.
- `CLAUDE.md` "Where a change goes": one row for "A feature a business can switch (a tool, a panel, a link, an agent
  tool)".
- `docs/multi-tenant-tasks.md`: B45 "As built", with the feature list, anything the code disagreed with, and the fixed
  acceptance line about links.

## Verify

`node --import tsx --test tests/architecture/{features,resolve-catalog,configurability,stamp}*.test.ts`, the typechecks
(`npm run typecheck`, `npm run typecheck:editor`), `npm run check:boundaries`, `npm run check:architecture`, the two
Playwright runs above, then `npm run check` once.

## Report

In the pull request:
- the feature list and the core list, with reasons;
- every surface each feature has;
- what a design spec's `layout` does with Sketch off;
- where the code disagreed with this handoff;
- what you did not verify.
