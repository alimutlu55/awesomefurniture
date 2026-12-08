# Handoff: B05 Install the catalog; stamp new pieces

You are picking up the fifth task of the business studios plan. Read this whole handoff before you start.

## Context in three sentences

B04 turns a business profile into a catalog. This task makes one catalog **the active one** in each runtime (the page and
its two workers), and makes every **new piece** start with the business's choices: its parameter defaults and its
library defaults per slot, written into the piece once at creation (D3), so later profile changes never move it. On
the public app nothing is written and every saved file stays byte for byte as today.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D1, D3, D4 and D10 shape this task), "Rules for every task", the B04
   status line, the B05 section, and B06, B18, B19–B24 and B36, which build on what you build.
3. What B01–B04 built: `src/domain/construction/` (`parameter-registry.ts`, `parameters.ts`, `piece-construction.ts`),
   `src/domain/catalog/` (`collection-registry.ts`, `resolve-collection.ts`, `profile-sections.ts`,
   `parameters-section.ts`, `collections-section.ts`, `resolve-catalog.ts`, `platform-catalog.ts`),
   `docs/business-studios.md`.
4. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B04's last commit (`81a7460`), but code moves.
Before you rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the
difference and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch, which holds B01–B04 and the plan:
  `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b claude/biz-B05-install-and-stamp FETCH_HEAD`.
  Before you begin, check that `src/domain/catalog/resolve-catalog.ts` exists.
- Commit on `claude/biz-B05-install-and-stamp` and push there. Never push to `develop` or `main`. Open a pull request
  only if you are asked to.

## What it must not change

**On the public app, nothing.** No visible change, no saved-file change. These pass **without re-recording**:
`golden.test.ts`, the hashes in `tests/fixtures/editor-baseline.json`, `buildability.test.ts`, `assembly-plan.test.ts`,
`engine.test.ts`, and every B01–B04 test. One behaviour change is allowed, in its own commit and named in it: the shelf
thickness rule (decision 6).

## What exists today (verified at `81a7460`)

| Fact | Where | What it means for B05 |
|---|---|---|
| **`param()` is read only by the kitchen Size fields** (`kitchen-construction-fields.ts:33,59`). **`pieceConstruction()` has no caller.** The model is built from the design's own fields through today's readers: `plinthOf` (`carcass.ts:68`), `kitchenFrontThickness` (`installation-parts.ts:25`), `worktopThickness`, `wardrobePanelThickness`, `constructionOf` | `grep -rn "param(\|pieceConstruction" src` | A business default read by `param()` would show in the field while the model is built with the old value. **Business values reach the model only by being written into the piece** (decision 2) |
| Setting a parameter is code in the commands, not in the registry: `setKitchenConstruction` (`application/commands/kitchen-construction.ts`) raises `h` by the plinth's change and moves a shaped top with it (lines 34-41), then runs scene checks (corners, collisions, ceilings); `setPanelThickness` and `setConstruction` (`make-commands.ts`) refit the boards with `fitPanelThickness` (`application/commands/panel-thickness.ts`, which imports only the domain) | the commands | Stamping a value must do what the editor does when a person sets it, not a bare write. The piece-level part moves onto the parameter entry (decision 3) |
| A saved shelf thickness equal to `DEFAULT_BOARD_MM` (18) is dropped: `constructionOf` (`make-construction.ts:34`) and the `shelfThickness` entry's `saved` (`board-parameters.ts:37`). So shelves of 18 mm under a 19 mm carcass cannot be saved: they read back as 19. The editor has the same hole (`setConstruction({ shelfThicknessMm: 18 })` on a 25 mm piece gives 25) | `make-construction.ts`, `board-parameters.ts` | A business with 19 mm carcass and 18 mm shelves would be stamped wrong. Fixed in decision 6 |
| Collection slots read a new piece's default (`platformDefault(design)`) but nothing writes one: materials per zone (`material-collections.ts:15`), handle finish, accessory finish, front style, front overlay, handle kind (`front-collections.ts`), hinge (`DEFAULT_HINGE`, a constant: no field on the design holds a hinge until B21) | `material-collections.ts`, `front-collections.ts` | Slots get a writer next to their reader (decision 4). The hinge slot has none yet |
| Where pieces are created. A new wardrobe: `createEditorState()` (`application/projects/editor-state.ts:7`), passed as `initialDesign` to `addCabinet` (`cabinet-piece-commands.ts:68`); Add furniture, presets, starter links (`build-starter-design.ts:19`), design specs and the welcome (`build-from-spec.ts:92`) and Sketch's new piece all go through `addCabinet`. A new kitchen unit: `createKitchenDesign` in `kitchen-commands.ts:97`; neighbour-matched fillers, corner covers and end panels are derived in `kitchen-commands.ts`. Reset: `resetCabinetState` (`editor-state.ts:12`) | the files named | A handful of creation points in the application layer (decision 5) |
| Copies take their source's state: `addCabinet(true, …)`, `duplicateKitchenUnit`, pull-to-array (`kitchen-commands.ts:140-150`) and narrowed copies (`:210-219`) clone the original | `kitchen-commands.ts`, `cabinet-piece-commands.ts` | A copy is not a new piece: it keeps its source's values and is never stamped |
| `createInitialDesign()` (`domain/wardrobe/default-design.ts`) is also the base of `createKitchenDesign` and of `sketchToDesign`'s default | `kitchen-design.ts:75`, `sketch-design.ts:17` | Do not stamp inside it: a kitchen unit would get the wardrobe's board stock in its saved JSON |
| Two workers build designs: the planner (`presentation/editor/planner-worker.ts`, Auto design) and the spec worker (`presentation/experience/spec-worker.ts`, which builds the welcome's pieces through `buildFromSpec` and so **creates pieces**). Each receives `{ id, cfg }` / `{ id, spec }` | the worker files and their clients | Each worker must install the page's catalog before its first job (decision 7) |
| `node --test` runs each test file in its own process (`package.json` `test`) | `package.json` | A test that installs a catalog gets a fresh process per file. No reset function is needed |
| B04 left three notes for this task in the plan's B05 section: the domain accepts any `schemaVersion`; `catalog.parameters.get('typo')` compiles; the public business is `platform` in `platformCatalog()` but `furnidraw` in B18 and B35 | plan, B05 | Decision 1 |

## Decisions for this task

1. **B04's notes first.**
   - `resolveCatalog` refuses any `schemaVersion` other than `CURRENT_PROFILE_VERSION`, at `schemaVersion`.
   - `catalog.parameters.get(key)` and `catalog.collections.get(key)` take only the platform registry's keys in the
     platform's types. Tests over custom registries keep working through the type parameter or a widened type.
   - **The public business id is `furnidraw`.** B18 ("absent means `furnidraw`") and B35 already use it. Export it once
     (`PUBLIC_BUSINESS` next to `platformCatalog()`) and use it everywhere. Never write the string again.

2. **Business values reach a piece only by being written into it at creation (D3). `param()` does not change.**
   - The plan said `param()` and `pieceConstruction()` would read the business's default between the saved value and
     the fallback. The model does not read `param()`, so the field and the model would disagree.
   - On a business's studio every editable piece is created there and stamped. A piece from elsewhere opens read-only
     (B18). So `param()` stays `saved ?? fallback`, and the plan's note about `shelfThickness`'s fallback chain no
     longer applies.
   - Correct the plan's B05 section to say so.

3. **A parameter knows how it is set: `assign`.**
   - Add `assign?(design, value): EditorDesign | null` to `ParameterDefinition`. It returns a new design with the value
     set as the editor sets it, or `null` when the piece cannot take it. It never changes its input.
   - It is required for every parameter with the `business` level. `defineParameter` throws without it.
   - The piece-level code moves from the commands into the entries, in a **move commit** with no behaviour change:
     - the plinth's height change and the shaped top's shift move from `setKitchenConstruction`;
     - the board refit moves: `fitPanelThickness` goes to the domain (`src/domain/make/panel-thickness.ts`); it already
       imports only the domain;
     - front thickness, worktop thickness and corner strip are a plain write.
   - The commands then call `assign` and keep their scene checks (corners, collisions, ceilings, reporting) where they
     are. Existing command tests pass unchanged.

4. **A library slot knows how it is set: `assign`.**
   - Add `assign?(design, id): EditorDesign` to `CollectionSlot`, next to `platformDefault`. It writes the id where the
     piece keeps it, as the Finish panel and Doors & handles commands do (`paint-commands.ts`). Reuse their domain code;
     do not write a second version.
   - Give `assign` to every registered slot that has a field on the design: the material zones, handle finish, accessory
     finish, front style, front overlay and handle kind.
   - The **hinge** slot has no field until B21. While a slot has no `assign`, a business default for it is refused by
     `resolveCatalog` at `collections.<key>.defaults.<slot>.<kind>` ("cannot be set on a piece yet"). A profile must
     never accept a setting that does nothing. B21 adds the hinge's `assign`.

5. **One function stamps; the creation points call it.**
   - `stampNewPiece(design, catalog = activeCatalog())` in `src/domain/catalog/stamp.ts`. On the public catalog it
     returns the design unchanged.
   - Otherwise, for the piece's kind (`furnitureModule(design).key`):
     1. **First every collection slot** whose business default is defined for that kind and whose `assign` exists:
        `assign(design, defaultFor(slot, kind))`.
     2. **Then every parameter** with a business default for that kind that applies to the piece (`appliesTo`) and lies
        inside the piece's own range (`parameterRange`): `assign(design, value)`. A value outside the range, or an
        `assign` that returns `null`, is **skipped** and listed in the result: the piece keeps the platform's value.
   - It returns `{ design, skipped }`. Slots go first because a thickness may follow a material (D4). Parameters go in
     registry order.
   - **Called by:**
     - `createEditorState()` (the new wardrobe behind `addCabinet`, presets, starter links, specs, the welcome and
       Sketch's new piece);
     - a regular new kitchen unit in `kitchen-commands.ts`;
     - **reset** (`resetCabinetState`): new defaults for wardrobes and regular kitchen units are stamped before merging, keeping the piece's size.
   - Duplicates, pull-to-array and narrowed copies keep their source settings. Fillers, corner covers and end panels
     keep the settings of the unit they are fitted to. Standalone fillers and end panels take the business's finish
     defaults and any applicable parameter defaults as of B06. A standalone filler follows the business's plinth
     height, and an end panel has no plinth.
   - Do not stamp inside `createInitialDesign()` (see the facts table).
   - **The creators are found, not listed.** A test searches `src/application`, `src/presentation` and `src/app` for
     calls of the creation primitives (`createEditorState(`, `createKitchenDesign(`, `createKitchenCover(`,
     `createInitialDesign(`, `newDesign(`). It checks each call site against a classification in the test: `stamps`,
     `copy`, or `check only` (for example `wardrobe-shelf-thickness.ts:30`, which reads limits). A new call site fails
     until it is classified. Each `stamps` site has a behaviour test.

6. **Shelf thickness keeps what was chosen.** *Behaviour change*, in its own commit:
   - A saved shelf thickness is dropped only when it equals the piece's own board stock (the saved carcass thickness,
     else `DEFAULT_BOARD_MM`), not when it equals 18.
   - Change `constructionOf` and the `shelfThickness` entry's `saved` together.
   - Existing files read the same. The only file the new rule reads differently would hold shelves of 18 mm with
     another saved carcass, and the save path never writes one (`setPanelThickness` drops the shelf value). Check this
     against every fixture, and say what you checked.
   - It also fixes the editor: shelves of 18 mm on a 25 mm piece now stay 18.

7. **Installed once per runtime.** `src/domain/catalog/active-catalog.ts`:
   - `installCatalog({ business, profile })`: the profile is already parsed and migrated by the caller; the domain
     parses no JSON. It resolves with `resolveCatalog` and throws, listing every problem, if the profile does not
     resolve.
     - Installing the same business and profile again is a no-op. A different one throws.
     - It keeps the source for `installedCatalogSource()`.
   - `activeCatalog()`: the installed catalog, else `platformCatalog()`, so tests, scripts and agents keep working.
   - `src/app/editor.ts` installs `{ business: PUBLIC_BUSINESS, profile: { schemaVersion: 1 } }` before mounting the
     editor. B36 replaces it with the business's.
   - **Both workers** (planner and spec): their clients send `{ catalog: installedCatalogSource() }` as the first message
     after creating the worker, before any job. The worker installs it. The planner reads nothing from the catalog yet
     (B17, B23 will). It is installed now so that no worker ever runs on the wrong catalog.

8. **Lookups are not routed in this task.** The plan asked B05 to route `getDecor`, `decorCatalog`'s readers,
   `hardware`, handles, `piecePreset`, `FURNITURE` and the furniture taxonomy through the catalog.
   - Platform items are all known, so routing their lookups changes nothing until own items exist. Each library's own
     task (B19–B24) adds own items, the **offered** pickers and the **known** lookups for its library together, in one
     change of those files.
   - Doing it here would edit the same readers twice.
   - Move each lookup to its task in the plan: materials to B19; finishes and front styles to B20; hardware and handles
     to B21; presets, kitchen units and `PIECE_PRESET_IDS` to B23; `FURNITURE`, the taxonomy and `contextual-actions.js`
     to B24. Each task says it routes its known lookups through `activeCatalog()`.

## What to build

1. **B04's notes** (decision 1).
2. **Move commit:** `fitPanelThickness` to the domain. Imports change; nothing else does.
3. **Parameter `assign`** (decision 3), with the commands calling it. No behaviour change.
4. **Slot `assign`** (decision 4) and the refusal for slots without one.
5. **Shelf thickness** (decision 6), *behaviour change*.
6. **`active-catalog.ts`** and the installs: `editor.ts` and both workers (decision 7).
7. **`stamp.ts`** and its calls at the creation points (decision 5).
8. **Docs:**
   - `docs/business-studios.md`: "The active catalog" and "Stamping" (when, what, order, skips, copies, reset).
   - `docs/adding-a-parameter.md`: `assign`, required with the `business` level.
   - `docs/adding-a-collection.md`: a slot's `assign`.
   - The plan:
     - B05 as built (decisions 2, 5, 8);
     - the lookups moved into B19, B20, B21, B23 and B24;
     - B19's "new pieces use the zone defaults" becomes "through the slots' `assign` (B05)";
     - B21 adds the hinge slot's `assign`;
     - B06's `installCatalog` rule allows `src/app/` and the two workers.
   - `CLAUDE.md`: in the parameter row, "an entry with the business level declares `assign`".

## Tests

New `tests/architecture/active-catalog.test.ts`:
1. With nothing installed, `activeCatalog()` is `platformCatalog()`, whose business is `furnidraw`.
2. Installing the same source twice is a no-op. Installing a different one throws. Installing an invalid profile
   throws, naming its problems. `installedCatalogSource()` returns what was installed.
3. B04's notes: `resolveCatalog({ schemaVersion: 2 })` fails at `schemaVersion`; a `@ts-expect-error` line proves
   `get('plinthHeigth')` does not compile.

New `tests/architecture/parameter-assign.test.ts`:
4. Every parameter with the `business` level has `assign`; `defineParameter` throws without it.
5. **Round trip.** For every such parameter and every kind whose new piece it applies to: `assign` at the range's ends
   and one value between gives a design whose `param()` reads that value back, and whose other parameters read as
   before. This is the test that catches the shelf rule.
6. `assign` never changes its input. It returns `null` where the piece cannot take the value (a board stock too thick
   for the piece's shape).

New `tests/architecture/slot-assign.test.ts`:
7. For every slot with `assign` and every kind it applies to: assigning an offered item reads back through
   `platformDefault`, and assigning the platform's own default leaves a new piece deep-equal to before.
8. A profile with a default on the hinge slot fails at its path.

New `tests/architecture/stamp.test.ts`, one file per installed fixture where a test installs (a process each):
9. **`kitchen-studio`:**
   - a new base unit through the commands has `plinthHeight` 10 and its height raised by 2, with the carcass
     unchanged;
   - its JSON holds the value;
   - `param()` reads 10 under any catalog;
   - a copy and a pull-to-array copy equal their source;
   - reset stamps again and keeps the size.
10. **`joinery`:** a new wardrobe has 19 mm boards, passes `verifyPiece` (buildability), and its new Sketch piece has no
    sketch problems. A new kitchen unit has plinth 12 and fronts 2.2.
11. **`minimal`:** a new wardrobe's materials, handle, handle finish and front style are the fixture's.
12. **Skips:** a default outside a piece's range is skipped, reported, and the piece keeps the platform's value.
13. **Public:** with the public catalog installed, a new wardrobe, kitchen unit, filler and cover are deep-equal to the
    same creation with nothing installed. Golden passes unchanged.
14. **Creators found** (decision 5): the search, the classification, and a failing sample of an unclassified call.

Worker tests. No worker test exists today (verified): load each worker module with a small fake `globalThis`
(`onmessage`, `postMessage`):
15. Each worker installs from its first message and refuses a job that arrives first. The spec worker under
    `kitchen-studio` builds a stamped kitchen unit.

Run, in proportion:
- the new tests, plus `parameters.test.ts`, `collections.test.ts`, `resolve-catalog.test.ts`,
  `business-profile*.test.ts`, the kitchen-construction and make-command tests (find them with
  `grep -rl "setKitchenConstruction\|setPanelThickness\|setConstruction" tests`), and `buildability.test.ts`;
- `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`;
- `scripts/check-add-item-flow.cjs`; Playwright in cloud sessions runs from `/opt/node-tools/node_modules/playwright`
  (CLAUDE.md, Known gaps);
- `npm run check` once at the end.

## Acceptance criteria

- [ ] Golden, baseline, buildability, assembly-plan and engine tests pass **without re-recording**; on the public app
      every new piece is deep-equal to today's.
- [ ] Under `kitchen-studio`, a new unit is saved with its plinth; a copy keeps its source's; `param()` reads the
      saved value whatever catalog is active.
- [ ] Every business parameter and every settable slot round-trips through `assign`; a slot that cannot be set refuses a
      business default.
- [ ] Every creation point is found by search and classified; each stamping point has a behaviour test.
- [ ] A second, different install throws; the same one twice is a no-op; both workers install before their first job.
- [ ] Shelves of 18 mm under a 19 mm carcass save and read back as 18 (behaviour change, own commit).
- [ ] B04's three notes are done, and the public business is `furnidraw` everywhere.

## Commits

Small commits in the order of "What to build". Each builds and its tests pass. Moves are their own commits. The shelf
rule is the only behaviour change and says so.

## Not in this task

- No routing of library lookups and no pickers (B19–B24, decision 8).
- No business-aware `param()` or fallback (decision 2).
- No hinge `assign` (B21). No new parameters or levels.
- No loading a business's profile from a host or the database (B35–B38). The page installs only the public catalog.
- No change to the project codec or to designs from other catalogs (B18).

## When you finish

Report:
- what you built, file by file;
- which tests and checks you ran, with their results;
- anything you could not verify;
- every place where the code disagreed with this handoff, or where you had to choose differently, and why.
