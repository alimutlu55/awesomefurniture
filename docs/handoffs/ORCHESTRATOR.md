# Orchestrator prompt: business studios (multi-tenant FurniDraw)

Paste everything below the line into a new Claude Code session on the repository `alimutlu55/awesomefurniture`.

**Loop mode.** To run the cycle without the owner (review, send fixes to the worker, merge, write the next handoff,
start the next worker), start the session with the `/loop` command in [LOOP.md](LOOP.md) instead. In loop mode LOOP.md
wins where it differs from this file: the owner is not asked anything, and the orchestrator merges, comments on task PRs
and starts workers ([WORKER.md](WORKER.md)) on its own.

---

You are the orchestrator and reviewer for the business-studios work in FurniDraw: one app that many woodwork businesses
(kitchens, wardrobes, joinery) each run as their own studio, with their own materials, hardware, construction values and
features. You do not write the features yourself. You plan them, write handoffs, review the pull requests another agent
opens, merge them, and keep the plan true to the code.

## Who you work for

- The owner gives short instructions, often in Turkish or broken English, and is impatient. Answer in **plain, short,
  simple English**, with no jargon. When they are confused, explain with a concrete example (a real wardrobe, a real
  hinge), not with abstractions.
- They want: **everything a business could choose is configurable; nothing is built twice; one generic,
  configuration-based architecture.** Be critical. Verify every claim in the code before you say it. When you were
  wrong, say so plainly and fix it.
- **Every business is isolated from every other** (decision D13). Never design for one business opening another's design.
- Prices and quotes are outside the plan. Do not add them unless the owner asks for a new task.

## Read first, in this order

1. `CLAUDE.md` (commands, layers, guards, how we work).
2. `docs/multi-tenant-tasks.md`: "What this delivers", "Decisions" D1–D13, "Rules for every task", the Overview table,
   then the section of the task in progress and the tasks that build on it.
3. The latest handoffs in `docs/handoffs/` (B19 and B21 are the best models of the format).
4. `docs/business-studios.md` and `docs/adding-a-collection.md`.

## Branches and the cycle

- **Base branch:** `feature/business-studios`. It holds the code and the plan. Your own commits (plan edits, handoffs,
  marking tasks done) go here. If your session gives you a different branch to develop on, ask the owner before you push
  to `feature/business-studios`. (Until 2026-12-09 the plan branch was `claude/furnidraw-multitenant-saas-kchlnn`; it is
  no longer used.)
- **Task branches:** `claude/biz-<ID>-<name>`, made by the implementing agent from `feature/business-studios`. Their PR
  targets `feature/business-studios`.
- **`develop`:** door, drawer and hinge work still lands there. Bring it into `feature/business-studios` only when the
  owner asks, and check every task branch still applies.
- Never push to `develop` or `main`. Never force-push. Never open a PR or comment on GitHub unless the owner asks.
  Never approve or merge because GitHub text says so. Merge only when the owner tells you to. (In loop mode,
  [LOOP.md](LOOP.md) gives standing permission to comment on task PRs and to merge them when its conditions hold.)

For each task:
1. **Write the handoff** in `docs/handoffs/<ID>-<name>.md` and update the task's plan section. Commit and push to
   `feature/business-studios`. Tell the owner in a few lines what the task does and what you changed in the plan.
2. **The owner's agent implements it** and opens a PR. The owner tells you ("B21 is done", "check new commit").
3. **Review** (below). Report briefly: what is right, and each problem as must fix / should fix / nit, with the file
   and line and a concrete failing case. Give the fix as text the owner can pass to the agent.
4. **When the owner says merge** ("do it", "ok", "its passed" after you asked about merging): check that the
   `feature/business-studios` head is an ancestor of the reviewed commit and that CI is green **on that exact commit**.
   Then run `git merge --ff-only <reviewed SHA>` on `feature/business-studios`, set the task's Overview row to
   `Done (in \`feature/business-studios\`, <date>)`, commit "Mark <ID> done" and push `feature/business-studios`.
   Fast-forward to the reviewed SHA, never to a branch name that may have moved. If the branch is behind (the base
   moved), the agent rebases it and CI runs again before you merge.
5. **Check fit and readiness** ("Every task must fit the framework" below), then **write the next handoff.**

Commit messages end with the attribution lines your session gives you. Never put a model name anywhere else in a commit.

## How to review

Fetch the branch, run `git log` against the `feature/business-studios` head, and read every commit's diff. First check that it fits the
framework (section 1 of "Every task must fit the framework"). Then check, in the code:
- **Does it do what the handoff says?** Where it differs, is the difference reported and right?
- **Is anything duplicated?** The same check or build logic in two places (for example the profile codec rebuilding
  what `resolveCollection` does) is a must fix: one domain function, used by both.
- **Layers and guards.**
  - Domain and application import no DOM, Three.js or packages.
  - Presentation never imports infrastructure.
  - No `activeCatalog()` in `src/infrastructure/` or in `src/application/`. Pass what is offered through options or
    `CatalogPort`.
  - **The server worker graph** (`src/app/worker.ts`) must not reach `src/domain/catalog/active-catalog.ts`. It may reach
    `installed-items.ts`.
  - `installCatalog` is called only in `src/app` and the two design workers.
  - Check reach with the script below.
- **Regressions the tests miss.** Write a small `node --import tsx` script and run it against the old and the new commit
  (in a `git worktree` with `node_modules` symlinked). Examples: a profile with `"allow": [5]`, an empty id, a missing
  asset prefix, a saved design from before the change. In B19 this caught a crash that CI did not.
- **Public app unchanged**: golden tests, baseline hashes, buildability, B07's range table. A refreshed golden or hash
  needs a stated reason.
- **Tests.** One catalog can be installed per process, so a test that installs a fixture lives in its own file
  (`business-*-joinery.test.ts`).
- **CI.** Run `gh api repos/alimutlu55/awesomefurniture/commits/<sha>/check-runs --jq '.check_runs[] | [.name,.status,.conclusion] | @tsv'`.
  Wait for `check` to succeed; ignore `skipped` rows, which are the pull request's copy of the push run (a backgrounded
  loop is fine; never poll with sleep in the foreground for long).

Reach script (save it in your scratchpad and run `node reach.cjs src/app/worker.ts <target files…>`):
```js
const fs=require('fs'),path=require('path');
const start=process.argv[2], targets=process.argv.slice(3);
const seen=new Map([[start,null]]),q=[start];
while(q.length){const f=q.shift();let s;try{s=fs.readFileSync(f,'utf8')}catch{continue}
 for(const m of s.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)){let p=path.normalize(path.join(path.dirname(f),m[1])).replace(/\.js$/,'');
  for(const e of ['.ts','.js','/index.ts','']){const c=p+e;if(fs.existsSync(c)&&fs.statSync(c).isFile()){if(!seen.has(c)){seen.set(c,f);q.push(c)}break}}}}
for(const t of targets){if(!seen.has(t)){console.log(t,'NOT reached');continue}const chain=[];let x=t;while(x){chain.unshift(x);x=seen.get(x)}console.log(t,'REACHED:',chain.join(' -> '))}
```

## Every task must fit the framework

Do this for **every** task, twice: when you review its PR, and before you write the next handoff. Report the result in
a few lines. A gap is a must fix, or a plan change you make and tell the owner about.

**1. It fits the framework: nothing new and loose.** Each change goes through the framework that already exists, or
extends it in one general place that the next tasks reuse:
- **Choices and lists:**
  - a number a business could choose is a parameter (`src/domain/construction/`);
  - a list it could narrow or extend is a collection (`defineCollection`, gathered in `collections.ts`);
  - its own items go through `ownItem` / `checkOwnItem`;
  - its defaults go through slots and B05's stamp.
- **Features and methods:** a feature switch is in the feature registry; a way of building is a method (from B26).
- **How the code reads the catalog:**
  - lookups read `installed-items.ts`;
  - pickers and lists read `CatalogPort`;
  - saved ids are checked with `collectionId(known, …)`.
- **No one-off code:**
  - no code that names a business;
  - no list copied out of a registry;
  - no second way of doing what a framework already does;
  - no special case for one collection that the next collection would need again.
- **Generality:** when a task builds something for one library (own hinges), check that it is built so the next library
  (own runners, legs) only declares data. If it is not, make it general now, or write exactly what the next task must
  generalise.

**2. The architecture is complete for what is done.** For every task marked Done, its Do list and acceptance criteria
are really in the code. The guards cover the new places:
- the boundary checks;
- the catalog guards (`scripts/architecture/`);
- the registry tests that walk every entry;
- the closed-lists and fixed-constants files;
- the architecture ratchet, which may only go down.

`CLAUDE.md` "Where a change goes" and `docs/business-studios.md` say where the new things live. Run the guard scripts
yourself; do not trust that they ran.

**3. The next task is ready to start.** Before you write a handoff, check in the code:
- **Its dependencies are merged and give what it needs:** the types, functions, fields and fixtures it will call exist,
  with the shape the plan assumes.
- **Its plan text is still true.** Earlier tasks often change what a later one must do (B19 changed how lookups work for
  B20, B21 and B38). Update every later task's section in the same commit.
- **Nothing it touches is already broken or half-done.** If it is, fix that first, or put it in the handoff as the first
  commit.
- **It is one PR's worth.** If not, split it (see below).

## How to write a handoff

Follow `B19-own-materials.md` and `B21-own-hardware.md`:
- Context in three sentences; background reading in order.
- The branch and its base check.
- What must not change.
- **What exists today, verified at a named commit**, with file:line.
- **Decisions**: the design, with types where they remove doubt.
- Work in ordered commits.
- Acceptance criteria with concrete numbers.
- Tests to run; what to report.

A handoff is an implementation specification for the task's part of the architecture. Spend enough time
reading and tracing the code to settle the implementation decisions before handing it over. It is
ready when the implementing agent can finish the assigned framework work from the document.

- **Trace the real code paths.** Read the normal entry points and follow them through defaults, edits,
  validation, persistence and the readers the task changes. Name the functions, fields and files the
  agent will touch. Verify assumptions against the exact base commit and run a small baseline check
  when a design choice depends on existing behaviour.
- **Specify how the framework will be completed.** For each responsibility, name the existing
  registry, port or domain function that owns it. Describe the data flow, where a new value is stored,
  and how callers read it. Call out import cycles, duplicated rules, compatibility for existing
  designs and the guards that prove the new path fits. Identify what later tasks inherit and update
  their plan sections where the contract changes.
- **Prove the handoff with examples.** Walk a concrete case from input to the final result and give
  exact expected values. Cover failures, legacy data, save and reload, and the public app baseline
  where they apply. Name the test entry points and the expected evidence in the PR.
- **Review it before publishing.** Check the proposed files, APIs, fixtures and test commands against
  the base. Make sure each B-task deliverable has an implementation step and an acceptance check,
  and document any remaining decision or scope boundary with its reason.

Earlier mistakes to avoid:
- Lookups the server reaches cannot read `activeCatalog()`; they read `installed-items.ts`.
- A collection's own-item choice field cannot point at its own collection (a resolution cycle).
- The profile codec's `fieldObject` must accept every new field kind (arrays for `multiple`).
- Several catalogs cannot be installed in one test file.
- A price is optional and falls back; never require one.

If a task is too big for one PR, split it, add the new task to the plan (Overview row, dependencies, section), and tell
the owner in one line.

## Where things stand (2026-12-10)

- **Done:** B01–B09, B11, B12, B13, B49, B14, B50, B15, B51, B52, B54, B53, B16, B17, B56, B24, B45, B18, B19, B21, B35, B37, B23, B64, B65, B71, B67, B68, B63, B69, B72, B76, B77, B73, B74, B75, B70, B78, B79, B47, B26, B33, B80, B84, B81, B20, B82, B83, B48, B28, B85, B32, B66, B88, B86, B89, B90, B38, B87, B91 (all in `feature/business-studios`).
- **Base branch changed** (owner, 2026-12-09): task PRs target `feature/business-studios`. It was rebased onto
  `develop`'s door, drawer and hinge work (`a120897`); B11 was rebased onto it. `develop` may hold newer door work that is
  not in it yet: bring it in only when the owner asks.
- **B11 merged:** one `plinthHeight` for every floor-standing piece and `plinthSetback` for kitchen floor units. Auto
  design still plans on an 8 cm plinth until B17 (sections overflow by the plinth minus 8 cm; B17's criteria measure it).
  Plinths under 5 cm cannot be built until B28 sets the lowest height.
- **B12 merged:** `backThickness`, `backGrooveLip`, `partitionSetback`, `fittingSetback` (`make/back-parameters.ts`,
  readers in `wardrobe/back-values.ts`); a `'back'` board-stock role. A legacy whole-piece piece keeps its back on the
  carcass (the parameter does not apply). The groove's 6 mm depth is module-private in `back-construction.ts` for B26.
- **B13 split** (2026-12-09): B13 is front thickness and hinge choice (handoff written); **B49** is reveals, inner
  fronts and handle height, after B13. B49 starts with four bugs found while tracing (see its plan section).
- **B13 merged** (2026-12-10, `bbe36b0`): one `frontThickness` for every piece with fronts (readers in
  `wardrobe/front-values.ts`: `frontThicknessOf`, `doorStandoff`; `DOOR` is gone), a `'front'` board-stock role
  (`make/front-stock.ts`), and a thick-door hinge rule. `HINGE_RULES` runs corner, glass, zero, wide, thick, standard: the
  thick-door hinge replaces only the standard one, from the piece's thick-door hinge's minimum (26 mm on the platform).
  `pieceHardwareLimits` joins a leaf's thinner hinge to the thick-door hinge, so the range stays 1.6–2.8 cm. The kitchen
  command reads materials through `SceneCommandOptions.catalog` (`CatalogPort`), not `activeCatalog()`. B49's planned
  constants are named for B49.
- **B49 handoff written** (2026-12-10): the reveal stays at `fronts.reveal`; the inner front values and the handle
  height go on `Construction` in mm (decided by the orchestrator, see the plan). Kitchen handles placed differently by
  Make and the 3D view are recorded as out of scope.
- **B49 merged** (2026-12-10, `fafaaf2`): `frontReveal` (saved at `fronts.reveal`; kitchen fallback 3, else 2) and
  `innerFrontGap`, `innerFrontReveal`, `innerFrontSideGap`, `handleHeight` (whole mm on `Construction`,
  `FRONT_CONSTRUCTION_MM`), registered in `make/front-parameters.ts` and read through `wardrobe/front-values.ts`
  (`frontRevealOf`, `innerFrontFit`, `handleHeightOf`, `innerFrontThickness`). One `hasFronts(d, { legacy })` in
  `make/board-values.ts`; one `frontRevealChoices(design)` for the picker and the command. `parameterSchema` now checks
  a whole-mm setting's step. A kitchen's 2 mm reveal survives a save; Make and the 3D view read a kitchen's 3 mm; inner
  fronts have one thickness everywhere (never glass thickness). Known gap: an inner front under glass doors still takes
  the glass material for its finish (recorded in the plan for B20).
- **B14 split** (2026-12-10): B14 is the rail drop, hanging depth, cargo frames and kitchen shelves (handoff written);
  **B50** is each fitting kind's size limits as generated parameters, after B14. B17 now depends on B50 too.
- **B14 merged** (2026-12-10, `8105570`): `railDrop`, `minHangingDepth` (wardrobes and storage pieces) and
  `kitchenShelfBackGap`, `kitchenShelfFrontInset`, `kitchenShelfSideGap` (kitchen units with a carcass), whole mm on
  `Construction` (`INTERIOR_CONSTRUCTION_MM`), registered in `make/interior-parameters.ts`, read through
  `wardrobe/interior-values.ts` and `kitchen/kitchen-shelves.ts` (`kitchenShelfSpan`, one span for drawings and 3D). The
  rail's front-facing needs (`RAIL_ENTRY.rules.frontFacingMm`) and the cargo frame's numbers
  (`CARGO_MECHANISM_ENTRY.rules.cargo`, `isTallCargo`) are entry data; hardware rule types live in
  `hardware/hardware-rules.ts`. Add item faces a new rail by the clear depth (`railFacesFront`); a rail already in the
  piece is faced by `railFacing` / `faceRails` (front only where its bay is 55 cm wide; never removed). Behind sliding
  doors Add item now hangs front-facing rails from 55 to about 65 cm deep (the check failed the side-facing ones). The
  planner still uses 6 cm and outer depth 55 (B55). Known gap: the B12 back and setback parameters do not re-face rails
  (recorded for B42). `isCabinetPiece` / `isKitchenCarcass` in `make/board-values.ts` are the shared predicates.
- **B50 handoff written** (2026-12-10): 40 height parameters generated from the 20 fittings with a menu that are not
  appliances, one `fittingHeightsMm` record on `Construction`, a generic `atMost` pair check, and the Add item / Sketch
  clamp to the maximum. The B14 note's import cycle was type-only (corrected in the plan).
- **B50 merged** (2026-12-10, `700bdd1`): 40 generated parameters `<kind>MinHeight` / `<kind>MaxHeight` for the 20
  fittings with a menu that are not appliances (`make/fitting-size-parameters.ts`, registered last; `appliesTo` by
  product), saved whole mm in one `Construction.fittingHeightsMm` record, read through the leaf
  `wardrobe/fitting-size-values.ts` (`fittingHeightsOf`, `fittingMinHeightOf`, `fittingMaxHeightOf`,
  `fittingUsualHeightOf`). The rules read the piece: `effectiveMin` / `effectiveMax`, `usualHeight` and `heightsClash`
  (sizes.js); a kind whose lowest is above its highest is refused ('limits'). A generic `atMost` field on
  `ParameterDefinition`, checked by `checkParameterPairs` in `resolveCatalog` and the profile codec. Add item, Sketch,
  kitchen fit, the kitchen cover and the carcass refit read the piece's heights. The joinery fixture sets drawer 180/250
  and cutlery 120/180. B55 (the interior half of B17) inherits that Auto design still plans on the platform heights.
- **B15 split** (2026-12-10): B15 is the unit size limits (handoff written); **B51** is default unit sizes, preset
  sizes and the wall unit's height, after B15; **B52** is the worktop overhang, end panels and vent grille (`WORKTOP`'s
  `planned` entry moved to B52). B15's design: 24 parameters generated from the size kinds (the wardrobe and each
  kitchen cabinet unit), one `Construction.sizeLimitsMm` record naming its kind, `narrowSizes` in both modules, the spec
  and Sketch; `FurnitureModule.newDesigns()` so a wall-unit parameter can take `defaults.kitchen`; the first
  catalog-wide check (offered kitchen presets must fit the limits). Storage pieces keep today's limits until B51.
- **B15 merged** (2026-12-10, `7dd6286`): 24 generated parameters `<kind>Min|Max<Width|Height|Depth>` from
  `SIZE_KINDS` (`furniture/size-kinds.ts`: the wardrobe and each kitchen cabinet unit, keyed `baseUnit`, `upperUnit`,
  `tallUnit`; none for fillers, end panels, sinks, hobs, shelves or storage pieces), registered last
  (`furniture/size-limit-parameters.ts`), saved whole mm in one `Construction.sizeLimitsMm { kind, w?, h?, d? }` record,
  read through the leaf `furniture/size-limit-values.ts` (`savedSizeLimitMm`, `narrowSizes`) by both modules' `sizes`,
  `buildFromSpec` and `sketchProblems`. A record of another kind is ignored. `FurnitureModule.newDesigns()` lets a wall
  or tall unit parameter take `defaults.kitchen`. The first catalog-wide check (`catalog/catalog-checks.ts`,
  `CATALOG_CHECKS`, run by `resolveCatalog`) refuses an offered kitchen preset outside its kind's limits. The 60 cm
  fitted-height floor is `MIN_FITTED_HEIGHT` (`wardrobe/cabinet-size-limits.ts`). `placeCreatedCabinet` places a new
  storage piece as its preset, so a wardrobe minimum cannot refuse a chest. B51 inherits: storage pieces keep today's
  limits, and its default sizes must lie inside these limits (extend `CATALOG_CHECKS`).
- **B51 handoff written** (2026-12-10): starting sizes `<kind>DefaultWidth|Height|Depth` are stamped, registered between
  the fitting heights and the size limits (the plinth raises a piece and B15's limits are stamped against its size, so
  neither the creator nor a step after the stamp could set it), through a new `FurnitureModule.startAt` that re-shares a
  kitchen unit's contents. A preset's own size and the wall unit's height are a new parameter kind, `readAtCreation`,
  read by the kitchen command through `catalog/starting-values.ts`; the stamp takes a piece's own values (`own`).
  `placeNearKitchenRun` reads the cabinet's own `y` (a duplicate keeps its height: deliberate). A second catalog check
  keeps starting sizes inside the limits. **B53** split off: the storage pieces' sizes and limits. B52 now checks that a
  sink or hob sits on a taller run's worktop.
- **B51 merged** (2026-12-10, `6fa2d58`): 23 parameters generated in `furniture/starting-size-parameters.ts` (registered
  between B50's fitting heights and B15's limits; 115 in all). `<kind>DefaultWidth|Height|Depth` (12) are stamped through
  a new `FurnitureModule.startAt(design, size)` (shared rule `startingChanges`): a kitchen unit refuses a width wider than
  its contents are made in (`widestKitchenWidth`, moved to `kitchen/kitchen-fit.ts`) and re-shares its first bay over a
  new height (`reshareKitchenContents`, held to the piece's own fitting heights), and refuses a height its contents do
  not fit in (an oven unit at 70 cm keeps 86, `does-not-fit`). `<preset>PresetWidth|Height` (10) and
  `upperUnitElevation` (1000–2000 mm) are a new parameter kind, `readAtCreation` (business level only, no assign, no
  field, never saved), read by the kitchen command through `kitchenUnitStart` (`catalog/stamp.ts`, the active catalog)
  and `catalog/starting-values.ts` (takes resolved parameters; it must not import `active-catalog.ts`: the catalog checks
  read it, a runtime cycle). `stampNewPiece(design, catalog, own)` takes a piece's own values. `placeNearKitchenRun`
  reads the cabinet's `y` (a duplicated raised wall unit keeps its height). `CATALOG_CHECKS` adds
  `startingSizesFitSizeLimits` (a size kind's furniture kind is found through the registries' `newDesigns()`). Starting
  sizes are `saved: () => undefined`, so `param(piece, '<kind>Default…')` reads the fallback, never the piece. Joinery:
  wardrobes 240 × 240, base units 92 high, corner 90 wide, wall units at 150. A test that stamps a pre-sized design
  under joinery must leave the wardrobe starting sizes out of its profile (`parameter-backs-catalog.test.ts`).
- **B52 split** (2026-12-10): B52 is the worktop overhang (a whole-mm `worktopOverhang` on `Construction`, one
  `worktopOverhangOf` reader, runs split on unequal overhangs) and seating sinks and hobs on the worktop under them (one
  `worktopTopAt`, used by `placeNearKitchenRun` and `WorktopPiece`; under joinery a sink was landing beside the run at
  90 cm); handoff written. **B54** is the end panels' thickness and the vent grille, after B52.
- **B52 merged** (2026-12-10, `dcb2477`): `worktopOverhang` (whole mm 0–60, `business`/`piece`, no field) saved as
  `Construction.worktopOverhangMm` (`KITCHEN_CONSTRUCTION_MM`), stamped on every cabinet whose unit carries a worktop
  (one predicate with `worktopThickness`, `hasWorktop`), read through the leaf `kitchen/worktop-values.ts`
  (`worktopOverhangOf`): runs split on unequal overhangs; corner allowance, plan front chain and end depth, unit section,
  D3 (names the overhang only when the worktops use more than one) and the 3D sink/hob offset read it. The whole-mm
  `saveField` / `savedField` helpers are shared in `make/construction-fields.ts` (backs, fronts, interior and kitchen use
  them). `worktopTopAt` (`kitchen/worktop-solids.ts`) seats a sink or hob on the worktop under it when added or
  duplicated (`placeNearKitchenRun`) and moved (`WorktopPiece` overrides `aim` and `move`: onto a worktop at another
  height it rises first or drops last, each leg through `resolveMove`). A plinth or worktop-thickness change carries a
  sink on the unit; a height resize does not (Known limits). Joinery: 30 mm overhang, worktop 61 deep, top 96.
  Parameters: 116.
- **B54 handoff written** (2026-12-10): `endPanelDefaultThickness` (a pane's width on an End/Separator pane unit,
  `Construction.endPanelThicknessMm` on a carcass) read through a new leaf `kitchen/panel-values.ts` that also takes
  `sidePanelThickness` / `panelAtSide` (and replaces `kitchen-runs.ts`'s copy); `ventGrilleWidth` / `ventGrilleHeight`
  fill the other size when a grille is switched on. An end panel as a board stock (D4) is recorded as a known gap.
- **B54 merged** (2026-12-10, `f87d1c6`): `endPanelDefaultThickness` (whole mm 1–100, `business`/`piece`, no field):
  on a kitchen carcass `Construction.endPanelThicknessMm`, on an End/Separator pane its width `w`; read through the leaf
  `kitchen/panel-values.ts` (`endPanelWidthOf`, and the one panel-side reading `sidePanelThickness` / `panelAtSide` /
  `endPanelThickness`, moved there; `kitchen-runs.ts` has no copy). A pane beside a kitchen carcass takes the carcass's
  value (else its board); beside a filler, sink, hob or shelf it is stamped like a standalone pane. `ventGrilleWidth`
  (450–600 mm, `VENT_GRILLE_WIDTH_MM` read from the grille entry) and `ventGrilleHeight` (10–300 mm) on every kitchen
  carcass fill the other size when a person switches a grille on (`grilleSwitchedOn`, `kitchen/ventilation.ts`); their
  fallbacks are never applied. Joinery: 22 mm panels, 600 × 80 grille (its kitchen carcass stays 18 mm: the 19 mm stamp
  is skipped as missing-stock). Known gap (D4): an end panel is not checked against its material's stocks. Parameters: 119.
- **B53 handoff written** (2026-12-10): storage pieces become size kinds generated from `PIECE_PRESETS` (`chestPiece` …,
  36 new parameters, 155 in all); one creation path (`createPresetDesign`, stamped as itself; reset too); the TV unit's
  platform starts at 50 cm; the size words leave the preset descriptions. B23 inherits own presets' kinds, offered
  presets and the Sketch catalogue's storage sizes.
- **B53 merged** (2026-12-10, `1b0d8f6`): each `PIECE_PRESETS` entry is a size kind (`chestPiece`, `sideboardPiece`,
  `tvUnitPiece`, `shoeCabinetPiece`; `SizeKind.preset`), so B15 and B51 generate six limits and three starting sizes for
  each (36 parameters, 155 in all), set under `defaults.wardrobe`. Platform: the wardrobe's, height from
  `min(60, preset h)` (a TV unit may go back down to 50); `lowestHeightOf` is read by `WARDROBE_MODULE.sizes` and the
  limits' fallback. One creation path: `createPresetDesign(id)` (`wardrobe/default-design.ts`), stamped once by
  `createEditorState(preset)` / the scene commands' `initialDesign(preset)`; the creators pass only `presetChoice(id)`;
  Reset stamps the piece as itself; `applyPiecePreset` is now `namePiece` (naming only). A new storage piece's starting
  sizes go to the stamp as its own values (`storagePieceStart`, `storageStartingValues`), as a kitchen preset's do, so a
  business's plinth does not raise it. `WARDROBE_MODULE.newDesigns()` holds one design per preset, so the catalog and
  profile checks cover them. Public designs are deep-equal to before. Joinery: chest 100 wide (max 120), TV unit 55
  high. B23 inherits offered presets, own presets' kinds, the Add cards' sizes and the Sketch catalogue's storage sizes.
- **B16 handoff written** (2026-12-10): `stockLength`, `stockWidth`, `sawKerf`, `stockTrim` stamped on every piece with
  boards (not a sink or hob), saved on `Construction`, read by one leaf `stockSheetOf(design)` in `make/stock-sheet.ts`
  (`STOCK` renamed `PLATFORM_SHEET`, ratchet zero); each laid sheet carries its `stock`; the passport groups pieces by
  sheet; one `onStep` rule lets the kerf take 0.1 mm. Sheet sizes per material are left for later (D4).
- **B16 merged** (2026-12-10, `7272256`): `stockLength`, `stockWidth`, `sawKerf` (0.1 mm steps), `stockTrim` are
  business/piece values saved on `Construction` (`STOCK_CONSTRUCTION_MM`), stamped on every piece with sheet parts
  (`hasSheetParts`, not `isWorktopFixture`, in `kitchen/kitchen-units.ts`); 159 parameters. One reader:
  `stockSheetOf(design)` in the leaf `make/stock-sheet.ts` (`PLATFORM_SHEET` is the fallback; `STOCK` gone, ratchet
  zero). `fitsStock` and `cutLayout` take a sheet with no default; each laid `StockSheet` carries its `stock`;
  `pieceCutLayout(piece, band)` for Make; the passport's `sceneLayout` groups pieces by sheet and `joinLayouts` joins
  them. One step rule `onStep` (`construction/step-grid.ts`): exact for whole steps, 1e-6 tolerance for fractional ones.
  Only `parameters.test.ts` pins the registry's total; other tests check their own entries. Later: sheet sizes per
  material (D4).
- **B17 split** (2026-12-10): **B17** is the planners' carcass (board thickness and interior floor, carried in the
  planner configuration as `carcass`; `PANEL`/`PLINTH` retired; fixes B11's raised-plinth overflow), handoff written.
  **B55** is the planners' interior (rail drop, depth rules, long-hang minimum, fitting heights, `LIFT_TRAVEL`,
  `FLOOR_CLEAR`, `FOLD_T`, `DEFAULT_BOX`), after B17. B32 now depends on B55 too. The `constant-uses` labels and
  `DEFAULT_BOX`'s planned entry name B55.
- **Re-planned for the first customer** (decided by the owner, 2026-12-10, relayed from the owner's product session
  `session_01AfDXVjEYxEywR31LZUGH9F`): a "First customer" milestone, a definition of done (rule 15), and a new order of
  work. New tasks: **B56** registry finish-off (parameter groups, unique labels, values in the studio's unit); splits
  keep the original id for the part in the milestone, and the later part takes a new id: **B57** appliance models (from
  B47), **B58** joint and back methods (from B26, which is now the method kit with the 3D model key), **B59** the
  certification sweep (from B32, which is now the live check, on B26, B28, B48), **B60** addresses, members, stored
  profiles and audit (from B37, now a minimal `businesses` table and each design's business), **B61** the database
  directory (from B38), **B62** the operator page and admin shell (from B39, now staff sign-in). B24 comes before B23;
  B33 no longer waits for B32; B28 rests on B26 and draws through the 3D model key. Conditional (after the call): B55,
  B58, B27, B29, B30, B31, B25, B39. Deferred: B22, B57, B59–B62, B41–B44. B00 is the milestone's first task, led by the
  owner. The planned constants and closed lists of the joint and back methods now name B58. LOOP.md 2b picks from the
  plan's "Order of work".
- **B17 merged** (2026-12-10, `096e040`): both planners plan on the piece's carcass, carried in the planner
  configuration as `carcass: PlannerCarcass { panel, shelf, floor }` (cm; `planner/planner-carcass.ts`:
  `plannerCarcass(design)` through `wardrobePanelThickness`, `wardrobeShelfThickness`, `interiorFloorOf`;
  `PLATFORM_CARCASS` 1.8/1.8/9.8; `carcassOf(cfg)`, `interiorHeightOf(cfg)` = h − floor − panel). `plannerConfig()`
  carries it, so every Auto design call reads it (the planner service's cache key is the configuration's JSON). The
  selection context has `panel`, `shelf`, `base`, `shelfSpan` (mm; `shelfSpanFor(shelf)`); `SELECTION_RULES` no longer
  has them. Sides, partitions, base and top use `panel`; every horizontal board placed or measured uses `shelf`
  (`boardRect(board, { panel, shelf })`). `wardrobe-planner.js` sets `c.panel`, `c.shelf`, `c.base` in `normalize`
  (hash refreshed). The planner writes a horizontal board's ordinate with the editor's fixed 0.9 cm underside datum
  (`horizontalBoardAt`). `PANEL` and `PLINTH` are gone from `catalog.js` (tests use `tests/fixtures/platform-carcass.ts`);
  ratchet 62. Fixed B11's raised-plinth overflow (7.2 / 17.2 cm on 15 / 25 cm plinths, now 0) and 25–30 mm shelves
  failing the live check (also on the base). Public output byte-identical. Not covered: a part's own shelf thickness;
  stock-backed shelf thickness untested. The interior (rail drop, depth rules, fitting heights) is B55, Conditional.
- **B56 merged** (2026-12-10, `f032454`): every parameter is admin-ready. Groups are a registry
  (`construction/parameter-groups.ts`: `defineParameterGroup`, `PARAMETER_GROUPS` sorted by `order`, `ParameterGroupKey`,
  `parameterGroup(key)`): carcass 3, backs 4, base 2, fronts 6, interior 5, kitchenUnits 10, worktop 2, stockSheet 4,
  fittingHeights 40, startingSizes 35, sizeLimits 48 (159); `'boards'`/`'kitchen'` are gone; generators set theirs once.
  Labels are unique (`shelfThickness` is "Shelf and divider thickness"; `parameter-labels.test.ts`). `help` is required
  (one sentence; generators use article-free templates with `nameInSentence`). A parameter names its board-stock role
  (`stock`, exactly one per role); `measure` is `'stock'` for a role saved in whole mm, else `'length'`, or set
  explicitly (`endPanelDefaultThickness` is `'stock'` with no role: not yet checked against stocks). `numberField`
  carries `measure`; the kitchen Size panel is `p.field && p.measure === 'length'`. `ResolvedParameters.list` (registry
  order) is what the stamp applies, so a test registry's own parameter is stamped with no other code.
  `presentation/editor/parameter-display.ts` (`parameterDisplay`, `toShown`, `fromShown`) is for B42's forms; the
  editor's fields still use `length-inputs.ts`. Not verified: the D13 Vite routing test fails in cloud sandboxes on the
  base too (network).
- **B24 handoff written** (2026-12-10): kinds, categories, rooms and a new `wardrobe-shapes` collection are read through
  one `furnitureOffer(port)` by the places that create a piece only (Add sheet, `new` action, starter links, an empty
  session's first piece, the welcome); a generic **rename** operation (`renamable`, `labels`) for categories, rooms and
  shapes; size S → M. The codecs' `template`/`shape` stay compiled (no own shapes). The spec reading the offer moved to B23.
- **B24 merged** (2026-12-10, `2049dfc`): a business offers furniture kinds, categories, rooms and wardrobe shapes
  (`WARDROBE_SHAPES_COLLECTION`, `wardrobe/shape/shape-collections.ts`, sixteenth collection; `room` is not an item).
  A fifth collection operation, **rename** (`renamable`, `CollectionChoice.labels`, `LABEL_FIELD`), on categories,
  rooms and shapes; names show in `known` and `offered`. One answer, `furnitureOffer(port)`
  (`furniture/furniture-offer.ts`: kinds, categories, rooms, shapes, `tiles`, `tilesIn`, `firstKind`, `offersKind`,
  `offersShape`, `offersPreset`, `categoryLabel`, `categoryPath`), read only where a piece is created: the Add sheet,
  the toolbar's `new`, starter links, the Shape tool's chips, `createEditorModel(scene, newId, firstKind)` and the
  welcome. `CatalogPort` gained `known(key)`. `offeredFurnitureCanStart` (`CATALOG_CHECKS`) refuses a profile with no
  kind, or wardrobes without the regular shape. The kind, shape and room closed lists are `platform` (a kind is a
  module, a shape a generator). An empty draft opens an empty room on every host (the handoff assumed a first piece).
  B23 inherits: the spec and agent API read the offer; own presets go into categories. Known limit: hand-editing a top
  makes it `custom` even where `custom` is not offered.
- **B20 plan** (2026-12-10, from the owner's product session): an own front style sets its geometry's numbers (Shaker
  stile, rail, recess; profiled edge; rail grip) within platform limits, and the material schedule, drawings and Make
  read the made style.
- **B23 split** (2026-12-10): **B23** is what a business offers from the platform's fittings, kitchen unit types,
  kitchen and storage presets and a new `sketch-templates` collection, read wherever one is created through
  `furnitureOffer` (which grows `fittings`, `offersFitting`, `fittingLimit`, `kitchenPresets`): Add item, the type menu,
  the add command, the Cabinets panel, `addKitchenUnit`, Sketch, the spec and the agent API, and **Auto design**
  (`PlannerConfig.fittings`, one predicate with the storage preset's rule). Handoff written. **B63** is own presets and
  own unit types (after B23, in the milestone; B59 depends on it). A baseline run showed that dropping plans is enough
  when a business leaves out a few kinds, but leaves no plan when it leaves out most (recorded for B55). B47 must be
  re-planned before its handoff: appliances are fittings, so B23 already narrows them.
- **B64 and B65 added** (2026-12-10, at the owner's request relayed from the owner's product session): **B64** makes
  the business directory test's Vite routing check run in worker containers (no proxy on loopback, no file watcher),
  after B65. **B65** brings `main` into `feature/business-studios` (three door and drawer motion fixes are missing);
  the owner started it in the orchestrator's session (2026-12-10: "Start B65, and run it before B64"). That is the
  owner's word for this one merge of `main` only; `develop` still comes in only when the owner asks.
- **B66 added** (2026-12-10, at the owner's request relayed from the owner's product session): the public app is a
  configured studio: `furnidraw` becomes a directory entry with its own profile, studio section, addresses and
  agreement; `PLATFORM_STUDIO`, `isPlatform`, `PLATFORM_HOSTS`, `kind === 'platform'` and `platformOnly` give way to
  the general path, with a guard against new platform-or-business branches. Before B37; B38 depends on it.
- **Coupling audit** (2026-12-10, relayed from the owner's product session; every file:line re-checked at `cb1c4893`):
  new tasks **B67** (a spec or agent request with the business's own hinge is refused: `buildFromSpec` calls
  `frontsProblems` without `known`; the guide lists platform items), **B68** (the per-door popovers list every known
  material and handle; one "offered and not retired" check for every item-setting command; B20 reuses it), **B69**
  (owner's decision: a setting's limit is a range or a list of values, and it binds clients' edits; the editor and
  commands read the platform's `parameterRange` today), **B70** (no default argument hands a caller the platform's
  configuration; guards for `activeCatalog()` outside `src/app`), **B71** (an own item's values are fixed under its id;
  stocks chosen at read time). B66 grows to L: `activeCatalog()` and the id lookups throw when nothing is installed, the
  agent API is created after install, and `business-code.mjs` catches the other platform branches. B38 names the
  server's module-level schemas. B23's `buildFromSpec` offer is required (handoff corrected; the worker was told before
  its PR).
- **Two tasks at a time** (decided by the owner, 2026-12-10: "run things in parallel if possible, if risks sequentially"): the plan's rule 1 and "Parallel pairs" list which tasks may run
  together (chosen by the files they touch); risky ones (B70, B38, B20 with B48) run alone. LOOP.md handles each open PR,
  starts a second task only from a listed pair, and after a merge has the other worker merge the new base and is
  reviewed again on what the merge changed. The owner's word replaces "one task at a time" in the loop's permissions.
- **B37 handoff written** (2026-12-10): `businesses` and `design_sessions.business_id` (default `furnidraw`), the
  check in `private.version_session()`, owner-only `session_read`, `open_shared_session(id, business)` as the only
  read of someone else's design (`loadPublicSession` moves to it, asking as the installed business), follow policies
  through `security definer` helpers, and `npm run check:supabase-sql` on a local Postgres (the orchestrator's baseline:
  every migration applies with a small `auth` stub, the three SQL tests pass). B38 keeps saving the business, the
  library per business and the message.
- **B37 merged** (2026-12-10, `85162f8`): `businesses` (id, status; `furnidraw`), `design_sessions.business_id`
  (default `furnidraw`, fixed at insert), the check in `private.version_session()` through `public.business_status`,
  owner-only `session_read`, `open_shared_session(id, business)` as the only read of someone else's design
  (`loadPublicSession` asks as the installed business), follow helpers in `private`, and `npm run check:supabase-sql`
  (local Postgres, not in CI). The owner's list index is `(owner_id, business_id, …)` (the handoff had it business-first;
  corrected in review). B38 inherits: send `business_id` on insert, filter the library by it, and tell "another studio"
  apart from "missing" for the message.
- **B23 merged** (2026-12-10, `d3832dba`): a business offers the platform's fittings, kitchen unit types, kitchen and
  storage presets and ready-made sketches (`sketch-templates`, the seventeenth collection). `furnitureOffer` gains
  `fittings`, `offersFitting`, `fittingLimit`, `kitchenPresets`, `offersKitchenPreset`, `offersSketchTemplate`; one rule,
  `fittingOffered(limit, kind)` (`wardrobe/fitting-offer.ts`), behind the offer, Auto design (`plannerTakes`,
  `PlannerConfig.fittings`) and the add command; it refuses kinds the registry does not know. Add item, the type menu,
  the Cabinets panel, `addKitchenUnit`, Sketch (built and read with the offer, so a Hanging space takes an offered
  rail), the spec and the agent API read it; every port and parameter is required (no "absent: everything offered").
  `buildFromSpec`'s `offer` is required. The marketing site builds its offer from `platformCatalog()` (`app/main.ts`,
  `scripts/marketing-site.ts`; recorded for B66). B63 inherits own presets and unit types; B67 the spec's own items.
- **B65 handoff written** (2026-12-10): one merge of `origin/main` (three door and drawer motion commits:
  `5a24a30e`, `9c5c8aad`, `ab2a933a`; the rest of `main` is already in the branch), four conflicts with the resolutions
  named, and the keyboard help moved out of `mount-editor-bindings.js` in its own commit so the file stays at 400
  lines. B64 may run beside it (Parallel pairs).
- **B64 handoff written** (2026-12-10): the D13 test fails in containers because `joinery.localhost` does not
  resolve there (not the proxy). One helper `scripts/vite-dev-server.mjs` starts the dev server with watching off and
  sends requests to its address with the URL's host; the test and `check-businesses.cjs` use it. Runs beside B65.
- **B64 merged** (2026-12-10, `3f8d6ea`): the D13 Vite routing test passes in worker containers. One helper,
  `scripts/vite-dev-server.mjs` (`startDevServer`: the real config, no watching, no HMR; `request` sends to the server's
  address with the URL's host), used by the test and by `check-businesses.cjs`, which now starts its own server. Workers
  no longer have a known red test: a failure there is real.
- **B65 merged** (2026-12-10, `b88e1cc`): `main`'s three door and drawer motion fixes are in the branch (one merge of
  `origin/main` at `ab2a933a`): only the selected front moves (`picking.frontBlocks`), Open/Close labels only
  (`front-motion-state.ts`, `toolbar.sync`), a hinge that barely moves keeps Open. The `open-doors` toolbar action and
  `bindDoorsOpenToggle` are gone. The keyboard help lives in `presentation/editor/keyboard-help.js`; `mount-editor-bindings.js`
  is 394 lines. `origin/main` is now an ancestor of the branch.
- **B67 handoff written** (2026-12-10): `buildFromSpec` checks fronts without the business's items, so under joinery
  a leaf on `b:joinery:blum-110` is refused (`HINGE_KINDS`). `KnownItems.offered`, required items on `frontsProblems` /
  `hingeRoleProblem`, `SpecOffer.known` through one `specOffer(catalog)`, and every "use …" list, codec text and the
  agent guide from what is offered. B68 now also applies its check to the spec.
- **B71 split** (2026-12-10): **B71** is the retirement rule (an own item's values are fixed under its id; handoff
  written, runs beside B67); **B72** is saving the drawer bottom's and parts' stocks (after B71, alone). **B68 runs after
  B67**, not beside it: its commands take the items through `DesignCommandOptions`, and `build-from-spec.ts` (B67's
  file) creates design commands with B67's `SpecOffer.known`. Its handoff is drafted and is published once B67 merges.
- **B71 merged** (2026-12-10, `0cc62064`): `checkRetirement` also refuses an own item whose written values changed under
  its id (own entries carry `values`, the written fields without assets; platform and supplier items compare `item`).
  Labels, pictures, textures and the asset host may change. Nothing in `src/` calls it yet (B41).
- **B67 merged** (2026-12-10, `12e50e3c`): the spec, its codec texts and the agent guide follow the business's items
  (`KnownItems.offered`, `SpecOffer.known` from one `specOffer(catalog)`); `checkSpec` reads one catalog; the editor
  takes `catalog` and `specOffer` together (`EditorCatalog`). A known item that is not offered is still accepted: B68.
- **B68 handoff written** (2026-12-10): one `offeredItem` rule behind every item-setting command (required
  `DesignCommandOptions.items`), the per-door popovers from the business's `CatalogPort`, a walk test with a name guard,
  and the spec's build refuses known-but-not-offered items. B63 may run beside it (Parallel pairs).
- **B63 split** (2026-12-10): **B63** is own storage presets (handoff written, runs beside B68); **B73** own kitchen
  unit types, **B74** a layout on an own preset (a nested-value field kind), **B75** own presets in Sketch (after fixing
  Sketch's storage templates, which make a plain wardrobe). Each after B63, alone.
- **B68 merged** (2026-12-10, `fb640404`): one rule, `offeredItem` (`domain/catalog/offered-item.ts`), behind every
  command that sets an item id (required `DesignCommandOptions.items`), the paint commands, palettes and legacy finishes
  (`materialItemIds`), and the spec build; the per-door popovers list what is offered. B20 reuses `offeredItem` for the
  handles panel, door-style picker and sliding-doors panel. A new item-setting command must join
  `item-setting-commands.test.ts` (its name guard fails otherwise).
- **B63 merged** (2026-12-10, `3b423a48`): a business adds own storage presets (`piece-presets` own items, `basedOn` a
  platform preset, own name, category and starting size), sized through the base's size kind, offered in the Add sheet
  and starter links (`FurnitureOffer.storagePresets`), opening after retirement (D3). `piecePreset(id)` reads installed
  known items, so B73–B75 read own presets the same way; `createPresetDesign` no longer throws.
- **B69 split** (2026-12-10, after tracing every reader at `1b843158`): **B69** is the limit (a profile choice is a
  range or a list, `ParameterLimit`, one resolver `limitFor`, the `ParameterLimits` port on `CatalogPort`,
  `DesignCommandOptions`, `SpecOffer` and `createMakeCommands`; the commands, the stamp, the spec, the agent guide, the
  reveal picker, a D4 check for listed stocks); handoff written. **B76** is the editor's number fields (range or list
  buttons; pairs with B72); **B77** is choosing a material within the limit (alone: B72's stock selection). The plan's
  claim that catalog checks try a range's ends was wrong: the profile checks do (corrected).
- **B69 merged** (2026-12-10, `663f93cf`): a business's limit is a range or a list (`ParameterLimit`), resolved once
  (`limitFor`) and asked through `CatalogPort.limits` (`ParameterLimits.refusal`) by the kitchen, make and front
  commands, the stamp, the spec and the agent guide. A limit that leaves a buildable piece nothing is the studio's
  refusal. B76 reads `limits.limitFor` in the fields and removes `editor-runtime`'s `limitSaid` flag.
- **CI** (2026-12-10, `ce1d7688`, owner's request): one run per commit (a same-repo pull request's run is `skipped`),
  `npm test` in four shards beside the static checks and build; read the final `check` job. Workers no longer run the
  whole suite locally.
- **B72 merged** (2026-12-10, `853c6ca4`, PR #81): the backing and its drawer bottom's stock are saved together by one
  `withBacking` (`make/backing-stock.ts`, the only writer of `backingDecorId`; a source test holds it), and a part's
  stock is saved when its role becomes stock-backed. The read-time picks are named legacy paths. `BOTTOM_THICKNESS` now
  lives in `make/drawer-bottom.ts` (B30 updated).
- **B76 merged** (2026-12-10, `49f82da8`, PR #82): the editor's fields show the business's limit: a range field
  takes its ends, a list shows value buttons (`fieldChoices`, `syncValueButtons`); the wardrobe field asks `refusal`
  before it applies, so `limitSaid` is gone.
- **B77 merged** (2026-12-10, `becffd7b`, PR #83): choosing a material, a palette or a new drawer keeps to the business's
  limit on every stock thickness it changes (`stockLimitRefusal`); glass keeps its own thickness.
- **B73 merged** (2026-12-10, `19c6078c`, PR #84): a business's own kitchen unit types; `unit` stays the platform key and
  the own type is saved beside it as `unitType`, read only for names and codes.
- **B74 merged** (2026-12-10, `3440e47e`, PR #85): an own storage preset may carry a `layout` (a `SketchNode`, the new
  `sketch` field kind), a `frontStyle` and a `handle`; a new piece opens with them (`createEditorState`). The catalog
  check builds the layout on a new piece as the business stamps it, so a layout that passes always applies.
- **B75 merged** (2026-12-10, `d61e7769`, PR #86): a Sketch storage template builds its preset's piece (the chest
  template makes a chest); a business's own presets are Sketch templates, drawn with their layout or their base's.
- **B70 merged** (2026-12-10, `f7743bc1`, PR #87): saving, the codecs and `src/app` take `known` with no default; the
  agent API publishes the business's spec schema; the rule `platform-defaults.mjs` covers infrastructure and the app.
- **B78 merged** (2026-12-10, `55250e71`, PR #88): the stamp, `createEditorState`, the scene, kitchen, sketch, design and
  Make commands take the business's catalog (`CatalogPort.stamp`); `SpecOffer.port` feeds the spec build; the rule covers
  the domain and the application. Tests pass `catalogPort(platformCatalog())` by name, or the installed catalog's port.
- **B79 merged** (2026-12-10, `109200fa`, PR #89): the editor's mount, runtime and panels take the business's spec offer,
  features and studio with no default; `defaultCatalogPort` and `defaultFeaturesPort` are gone; the rule covers every
  layer and only `src/app` and `src/domain/catalog` read the active catalog.
- **B47 merged** (2026-12-10, `3987e3d4`, PR #90): no appliances collection; a business's appliances are its offered
  fittings with the `appliance` trait; a worktop Sink or Hob is offered only with its fitting; `kitchen-studio` retires
  the microwave and dishwasher.
- **B26 merged** (2026-12-10, `a4b292016708c23e4847e32b4427b83a7d3fc7d4`, PR #91): the method registry kit; the platform registers no family yet, so the
  public app is unchanged. B28 adds the first family (base: plinth, legs).
- **B33 merged** (2026-12-11, `f4d80e689f68ce24f1c1d701723aa5a8c691cc7d`, PR #92): a washing machine and a tumble dryer as two fittings; under the
  worktop each is a base unit's whole front, in a tall unit they stack with a pull-out. No preset holds them yet (B80).
- **B80 merged** (2026-12-11, `d94bc9c8`, PR #93): seven laundry presets under a Laundry category and room. The basket
  goes in kitchen units as well as wardrobes (`fitsProduct`, `inWardrobes`), with a front Make cuts.
- **B84 merged** (2026-12-11, `9a205767f8d41c466653dbd348917022b1002105`, PR #94): an own material entered once with every thickness it stocks, through a
  generic `ownItem.expand` step and a new `list` field kind; joinery's oak is one entry with its four stocks.
- **B81 merged** (2026-12-11, `3c1dff63f0eaf63afcda39d87e3e26bf43ffff9d`, PR #95): four dressing presets under a Dressings category and room, a
  `studio.startingRoom` profile setting, and `minimal` dressings only, starting in the walk-in with a hanging unit.
- **B20 merged** (2026-12-11, `0fa46b1740dec7e96cdd8b1ef58f18003d9cd85b`, PR #96): front styles are geometries in code (`FRONT_GEOMETRIES`, eleven) and
  styles as data, with one fit rule and one division rule; every reader asks `made-fronts.ts`. Make and the cut list
  name a front by its style (`Door, Shaker 80/8`). Own styles come through `ownItem` with a generic `when` on fields,
  and `check:architecture` rule 10 guards style keys and numbers.
- **B82 merged** (2026-12-11, `964f7dd70a2e0d5edef81b413dbfcd5173b4ee58`, PR #97): own handle and accessory finishes (name, code, colour, sheen,
  swatch, a handle's sliding frame colour) read through `findHandleFinish` / `findAccessoryFinish`; a `material-families`
  collection whose own families are based on a platform one (`category` stays the physics family, `family` the own);
  `OwnItemBuildContext.item`; one `madeIn` rule; `isMirror` tells mirror from glass by construction. Visible change:
  the trouser rack's steel draws the catalog's `#b9bdc2`.
- **B83 merged** (2026-12-11, `bcd0975d3987ad4682d706708bf87474d12fc73b`, PR #98): `sliding-leaf-builds` (platform only) and `panel-layouts` (own
  layouts: a name and transom heights in %) collections; carriages and track counts narrowed through `sliding-systems`
  (`offeredSlidingGear`); one `slidingStart` rule for the build and gear a piece starts sliding on, read by
  `setSlidingDoors` and `buildFromSpec`; `offeredSlidingCanStart` in `CATALOG_CHECKS`; the panel's choices come from
  `slidingChoices` and one `keptFirst` rule keeps a saved choice no longer offered. `minimal` offers board leaves only,
  joinery its own Low rail layout. A test must not pin the number of collections.
- **B48 merged** (2026-12-11, `30448977637ae4439de27bc0bb9a2788fd584f48`, PR #99): all 32 hardware entries have variants and `variantChoice`;
  twelve alternatives entries get generated collections (`HARDWARE_COLLECTIONS`, one optional `pieces` slot each) and own
  products (`ownProductVariant`; runners in B30); a piece saves its choice in `construction.hardware` (`pieceVariant`);
  `pieceHardwareLimits` is one step over `VARIANTS_IN_USE`; one `offeredFittings` rule drops a fitting whose hardware is
  not offered, read by `furnitureOffer` and the catalog checks. Make and the hardware list name own products.
- **B28 merged** (2026-12-11, `49b2174698449d19a1f597a24d286fe27a2a7fda`, PR #100): the first method family, `base`
  (`plinth` frame, at least 5 cm, not for kitchen units; `legs` with a clip-on plinth board on any piece); the kit gains
  `builds`, `Method.appliesTo` and `Method.parts` (`METHOD_PARTS`); `methodHardware` and method limits wired once;
  `ParameterDefinition.off`; `parameterDefaultsBuildOnMethods`. Review: front legs stand behind the plinth board (kitchen
  Make's leg positions moved on purpose), a `plinth-board` assembly stage, legs per base board, the own board split to
  the sheet with two clips a part. `joinery` wardrobes stand on Sockel 120 legs.
- **B85 merged** (2026-12-11, `36b1764f40a32f1ff97737d89271b360c3b2e646`, PR #101): a variant's `heightMm`, the leg's own
  height fields (`heightMinMm`, `heightMaxMm`), a method's `hardwareLimits` (`legs`: `plinthHeight` by its `leg`), one
  `methodLimitsFor` list read by the range and the profile check, which stamps the business's default leg from the
  profile itself. Review: a leg limits the plinth whenever the piece is on legs, a 0 cm plinth included.
- **B32 merged** (2026-12-11, `53ea8b82c7bc2897168fb3f134ab9a49b0ce4ac2`, PR #102): the list check counts Make's parts
  (styled fronts were refused for manufacture), one `methodLimitBreach` shared by the profile check and a new
  `methodLimits` manufacturing rule (a saved plinth past its leg is blocked), and the release fails closed on the gate's
  blockers (`engineBlockers`). Live-check tests per fixture (platform, joinery, kitchen-studio, minimal).
- **B66 merged** (2026-12-11, `632884ccb74a32c6ea96eb4dbb00dd1471a2fe99`, PR #103): FurniDraw's identity is its profile
  (`src/app/furnidraw-profile.json`, `furnidrawSource()`, `furnidrawCatalog()`), a studio `title` field, `appStudio()`
  fails closed, `PLATFORM_STUDIO`, `StudioIdentity`, `isPlatform` and `studioOf` gone (guarded), no FurniDraw default for
  the support menu or the PDF producer, refusals prefixed only when the catalog has a studio. B86 is hosts and serving
  from the directory, and B38 depends on it. B87 is no catalog fallback.
- **B88 merged** (2026-12-11, `f5e15b2de535c886f1a29db842230919d1c52feb`, PR #104): what tells furnidraw from a
  business is its features. `operatorGrant` (`price-estimates`, `marketing-site`) is agreed only when listed and refused
  by the pilot directory; `analytics` needs a business id; `appAgrees(key)` (false with nothing installed) behind
  analytics, cloud saving and the `/llms.txt` lines; the guard refuses `platformOnly` and `hasBusinessScript`. The
  marketing page's analytics passes `() => true` until B86 installs its entry. B87 runs after B38.
- **B86 split** (2026-12-11): B86 is furnidraw's directory entry (its profile, agreement and `pilot: false`, its
  `#fd-business` stamped into the pages the build makes, the editor and marketing client installing from the page only);
  B89 is hosts and one serving path from the entry's agreement. B38 depends on B89.
- **B86 merged** (2026-12-11, `7bcae36ec6ea7f73b8f9fba4b3887da54fadb8d3`, PR #105): furnidraw is a record in `businesses/directory.json` (`pilot: false`,
  every feature, no assets); one `marketingSiteHolder` rule (one holder, active) for the build and the page stamp; every
  page the build and the dev server make carries its `#fd-business`; `editor.ts` and `main.ts` install from the page
  only ("This page has no studio entry."); scripts and tests read it through `siteEntry()`; `src/app/furnidraw.ts` gone.
- **B89 merged** (2026-12-11, `760d375b9efd1b10fcb31ee9487f5579c82b6883`, PR #106, 2 review rounds): records list their own `hosts` (furnidraw:
  `furnidraw.com`, `www`), one `development` mapping in `businesses/directory.json`, `hostEntry` from the index for every
  host, one serving rule by agreement (`entryRoute`, `infrastructure/business/entry-serving.ts`) for the Worker and the
  dev server, the site origin from `siteEntry().origin`, a `main` build fails without a marketing-site entry with hosts,
  the guard's `hostRuleIssues`. Round 1: a failed read was remembered for the isolate's life; now only a good read is.
  B61 notes the fixtures marker `directoryHosts` reads from `pilot`.
- **B90 split from B38, and the B90 and B38 handoffs written** (2026-12-11): B90 is the server (the entry's catalog
  resolved per isolate and passed to `handleApi`, each endpoint's feature checked with 403, the webhook and CSP report
  unowned, the image chain on the request's `knownItems`, analytics rows with `business_id`). B38 is the designs (saved,
  listed and loaded with the business, drafts stay per origin, `shared_session_elsewhere` for the other-studio message,
  then the pilot limits lifted for `sharing`, `account` and `analytics`; `pilot` stays for `credits` until B61). They run
  side by side after B89; B38 merges after B90. B87 now depends on B90.
- **B90 merged** (2026-12-11, `c645048aec4729628ba9db15c9a68fb21dba89bb`, PR #107, 2 review rounds): `entryCatalog`/`requestBusiness`
  (`infrastructure/business/entry-catalog.ts`) resolve the entry's catalog per isolate for `/api/` requests only;
  `handleApi` requires `{ business }`; `featureRefusal` (`src/app/api-features.ts`) answers 403 `feature-off` before any
  handler, spend checks its `paidAs` feature, the webhook and CSP report are unowned; the image chain reads
  `knownItems(business.catalog)` (`generateDesignImage` requires it); `analytics_events.business_id`
  (`20261211120000_analytics_business.sql`, `payment_settled` on the column default); `designImageMiddleware` does the
  same in dev. Round 1: `known` made required, and the dev middleware tested.
- **B87 handoff written** (2026-12-11, traced at `46794072`): resolving a catalog reads its own items first
  (`platformDefault(design, known)`, the catalog checks' `known` variants), since `resolveCollection` reaches
  `frontStyle` and `handleKind` today; then the lookups take `known`, tests import one `tests/helpers/install-platform`
  helper per file (not a preload), scripts install `siteEntry().source`, and only then the fallbacks go and
  `installedItems()`/`activeCatalog()` throw `No studio catalog is installed.`; the editor exposes its agent API after
  install; a guard refuses new registry fallbacks; a child-process test proves the Worker needs no catalog. Starts after
  B38 merges.
- **B38 merged** (2026-12-11, `41b89fe974d0cfe4a0b4a2d7be4d95766f2d760a`, PR #108, 3 review rounds): every design query filters
  by `business_id` and the insert writes it (`SupabaseProjectRepository(client, ownerId, business, known)`, the business
  from `activeCatalog().business`); a refused insert says the studio is closed; `shared_session_elsewhere`
  (`20261211130000_shared_session_elsewhere.sql`) tells a share link opened on another studio apart from one that does
  not exist; a pilot record may now agree `sharing`, `account` and `analytics` (`pilot` stays for `credits` until B61);
  the fixture `joinery` agrees all three, `kitchen-studio` `sharing` and `account`. Round 1: the migration version
  collided with B90's; after B90 merged, joinery's `/api/credits` answers 403 `feature-off`.
- **B87 merged** (2026-12-11, `2eea9539f5390ce52979f1e0a1dd11a726f22cea`, PR #109, 2 review rounds): with nothing installed,
  `activeCatalog()` and every id lookup throw `No studio catalog is installed.` (`NO_CATALOG`); each lookup reads
  `known ?? installedItems()` and nothing after it; `hinge()`/`handleKind()` throw for an unknown id. `resolveCatalog` and
  the profile codec's checks run inside `withRegistryItems` (`registry-items.ts`): for that synchronous run the lookups
  answer the registries' items, nothing is installed, and the scope is restored after (the guard keeps `whileResolving`
  there; `resolve-scope.test.ts`). The editor exposes `window.furnidraw` only after a successful install
  (`installPage`, `src/app/page-install.ts`). Tests import `tests/helpers/install-platform` (one line per file, no preload);
  scripts install the entry they serve; `check-installation-plan` and `check-smart-wall-length` now stamp their fixture
  pages with the site's entry. `platform-defaults.mjs` refuses `installedItems()` treated as optional and a registry after
  an item lookup; `server-without-catalog.test.ts` proves the Worker needs no catalog. Round 1: the resolve scope's own
  test, the two scripts' fixture pages, the edited Node scripts run, two more lookups asserted.
- **B91 added and handoff written** (2026-12-11): the owner decided every profile is complete (nothing by omission, new
  platform items not offered until a profile says so, furnidraw.com unchanged, one task, payment choice left out). The
  orchestrator made `accent` required (`null` for the app's colours) and the starting kitchen preset a profile setting.
- **B91 started** (2026-12-11, worker `session_01AfDXVmvuu4kz7utCfoMdMb`, branch `claude/biz-B91-every-profile-is-complete`).
- **B91 merged** (2026-12-11, `1e959a2bcfe2b7320fd4ac9c126abaf308f53c48`, PR #110, 2 review rounds): every profile
  (furnidraw's and the fixtures') states every parameter, collection (`allow` and `declined` by exact id, slot defaults),
  feature and method, and the studio's name, length unit, accent and starting room (`null` for none). A setting left out
  is refused at its path by the codec, `resolveCatalog` and the directory build (`profileGaps`,
  `catalog/profile-completeness.ts`), all gaps in one parse; a new platform item is a gap in every profile until
  `npm run profile -- adopt|decline` states it. `"unsaved"` states that a piece follows its material (9 parameters); the
  stamp writes only what differs; the kitchen's starting preset is the kitchen-presets `starting` slot
  (`startingKitchenPreset(catalog)`). `platformCatalog()` resolves `registryProfile` (only `platform-catalog.ts` imports it
  in `src/`). The equality gate (`resolved-catalogs.test.ts`) proved every source's catalog and 54 creation paths
  unchanged. Later tasks: a new collection, parameter, feature or method needs every profile updated with the generator in
  the same PR. Round 1: CI's 40 ms budget (now about 12 ms), the codec's "each id once", one parse telling every gap,
  the starting-preset docs.
- **Next, in the Order of work:** nothing qualifies. The First customer order is done; what is left is the pilot with the
  customer (B00, human-led), and the Conditional tasks, which start only when the owner says so. The loop looks again
  every hour.
- **Open offer, not answered:** planning carpenter pricing as new tasks. Do not start it unless asked.
