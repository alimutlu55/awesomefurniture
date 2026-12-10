# B78 handoff: no silent fallback to the platform, 2: the commands and the stamp take the catalog

## Context

A function that falls back to the platform's configuration when a caller leaves an argument out gives a forgetful
caller the public app's items under a business. The owner does not want that second path. B70 was split in three by
layer (decided by the orchestrator, 2026-12-10). B70 made `known` required in saving, the codecs and `src/app`, and added
the rule `scripts/architecture/platform-defaults.mjs`. This second part covers `src/domain` and `src/application`:
- the stamp functions, `createEditorState`, the scene, kitchen, sketch and design commands, and the two commands that
  read `activeCatalog()` take the catalog from their caller;
- Auto design's `fittings` limit and the `materials` lists are required;
- the rule's folders gain `src/domain/` and `src/application/`.

B79 (the editor's ports, `defaultCatalogPort()` and `defaultFeaturesPort()` deleted, the rule everywhere) follows.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D13 isolation), "Rules for every task", the sections B23, B70, B74, B78 and
   B79.
3. `docs/handoffs/B70-no-platform-default-saving.md` (the rule, and how tests name the platform's items).
4. `docs/business-studios.md` (how the catalog is installed and read) and `docs/architecture.md` (the guards).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B78-no-platform-default-commands`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: B70 is merged. `git log --oneline origin/feature/business-studios | grep "Mark B70 done"`
  prints one line, and `git merge-base --is-ancestor <that SHA> HEAD` succeeds.
- This task runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before
  your next push.

## What must not change

- The public app: goldens, baseline hashes, the welcome, the agent API's tests, the Add sheet's cards. No expected output
  is re-recorded.
- What a business's editor makes: the same catalog reaches the stamp, the offer and Auto design as today, now passed
  explicitly. The B23, B53, B63, B73, B74 and B75 tests keep passing unchanged except for the added argument.
- `activeCatalog()` still returns the platform's catalog when nothing is installed, and the id lookups through
  `installed-items.ts` (`piecePreset`, `findDecor`, `knownDecors`, `hinge`, `handle`, `unitTypeOf`) still read the
  installed items: that is the framework (B19), not a default.
- Presentation changes only where a signature here forces it (decision 6). B79 owns the presentation defaults.

## What exists today (verified by the orchestrator at `0464c2ee`; line numbers may move after B70)

The stamp (`src/domain/catalog/stamp.ts`), each with `catalog = activeCatalog()`:
- `stampNewPiece(design, catalog, own)` (`:10`), `kitchenUnitStart(preset, catalog)` (`:17`),
  `storagePieceStart(preset, catalog)` (`:24`), `storagePieceSize(preset, catalog)` (`:30`).
- They need `StampCatalog = Pick<Catalog, 'parameters' | 'collections'>` (`stamp-defaults.ts:43`). `CatalogPort`
  (`catalog-port.ts:12`) does not give these; `catalogPort(catalog)` is built from a `CatalogForPort` that holds both.
- Callers that leave the catalog out: `editor-state.ts:23,42`, `sketch-commands.ts:19`, `kitchen-commands.ts:104,115,127`,
  and `editor-runtime.ts:240,260` (`startOf: storagePieceSize`, passed as a function, so its default applies).

`src/application/projects/editor-state.ts`:
- `createEditorState(preset?)` (`:20`) stamps through the default and fills an own preset's layout with
  `offeredFittings()` (`:31`), which reads `activeCatalog()`.
- `resetCabinetState(current, initialDesign)` (`:39`) stamps through the default (`:42`) and reads `offeredFittings()`
  (`:53`).
- `emptyCabinet()` (`:34`) calls `createEditorState()`.
- Callers in `src`: `build-from-spec.ts:120,122`, `editor-model.ts:15`, `sketch-commands.ts:18`, and
  `scene-commands.ts`' default `initialDesign = createEditorState` (`:41`). Tests: 317 lines in 125 files.

`src/application/commands/scene-commands.ts`:
- `createSceneCommands(getScene, { …, catalog = defaultCatalogPort() } = {})` (`:40–41`).
- Callers that leave it out: `build-from-spec.ts:87`, `build-starter-design.ts:22,33`, `cabinet-size-range.ts:20`,
  `tactile-edits.ts:18`. `editor-runtime.ts:138` and `scene-measurements.ts:27` pass it. Tests: 170 lines in 80 files.
- It builds `createKitchenCommands(getScene, { …, presetOf })` (`:63`); `kitchen-commands.ts:39` defaults
  `presetOf = kitchenPreset`.

Commands that read `activeCatalog()` themselves:
- `board-finish-command.ts:82` `resolveDrawerStockForFitting(design, kind, limits)` reads the offered materials.
- `make-commands.ts:23` `createMakeCommands`' `offeredMaterials`.

Auto design's fittings:
- `createDesignCommands(getDesign, effects, options)`: `options.fittings?` (`design-commands.ts:29`), "absent: every
  fitting". Callers that leave it out: `build-from-spec.ts:166`, `cabinet-piece-commands.ts:102,178`,
  `paint-commands.ts:83`, `scene-commands.ts:48,57`, `ceiling-commands.ts:58`, `scene-measurements.ts:27`. Tests: 85
  lines.
- `createWardrobeGeometry(getDesign, getBudget, { fittings })` (`wardrobe-geometry.js:20–23`): the limit goes only into
  `plannerConfig()` (`wardrobe-rules/planner-config.js:27`). 38 `src` callers, most of them measuring.
- `preset-layout.ts:20` `everyFitting`, the default of `presetLayoutDesign` (`:33`) and `presetLayoutProblems` (`:50`).
  `furniture-collections.ts:60` calls `presetLayoutProblems(preset)`: the registry's own check of a preset's layout.
- The inventory's lead: `cabinet-renderer.js:39` makes a geometry without the limit and calls
  `WardrobePlanner.configure(geometry.plannerConfig())` on every draw (`:363`, likewise
  `cabinet-layout-renderer.js:107`). `editor-runtime.ts:104` gives its own geometry the limit.

Materials taken as the offer:
- `sketchToDesign(…, materials = decorCatalog)` (`sketch-design.ts:22`); callers that leave it out:
  `sketch-catalog-offer.ts:26`, `preset-layout.ts:38`, `build-from-spec.ts:154` (passes the optional
  `options.materials`).
- `createSketchCommands({ …, materials = decorCatalog })` (`sketch-commands.ts:29`); `sketch-wiring.ts:45` passes it only
  when it has it, `marketing/wardrobe-planner.ts:33` never.
- `boardFinishGroups(design, items = decorCatalog)` (`configured-materials.ts:63`); callers:
  `material-collections.ts:14` (reads only the group ids) and `cabinet-piece.ts:69` (`finishGroups()`, whose choices no
  caller reads for a cabinet: `piece.ts:88` asks only whether there are any).
- `buildFromSpec(spec, id, { sketch?, materials?, offer })` (`build-from-spec.ts:81`): `agent-api.ts:188` and
  `spec-worker.ts:22` pass the offered materials; `spec-worker-client.ts:36`, `experience.ts:163`, `home-figures.ts:29`
  and `build-starter-design.ts:14` do not, so they get `decorCatalog`. `specOffer(catalog)` (`:53`) already builds a
  `catalogPort(catalog)`.

## Decisions (decided by the orchestrator, 2026-12-10)

**1. The port gives what the stamp needs.** `CatalogPort` gains `readonly stamp: StampCatalog`, built by
`catalogPort(catalog)` from the catalog's `parameters` and `collections`. One object reaches every factory; no second
argument beside the port. The four stamp functions take `catalog: StampCatalog` with no default; callers pass
`port.stamp`.

**2. `createEditorState(catalog: CatalogPort, preset?: string)`.** The catalog comes first because `preset` is optional
(the plan wrote `(preset, catalog)`; this order needs no `undefined` at the 200-odd calls without a preset). It stamps
with `catalog.stamp` and fills an own preset's layout with `furnitureOffer(catalog).offersFitting`. `offeredFittings()`
goes. `resetCabinetState(current, initialDesign, catalog)` and `emptyCabinet(catalog)` take it too.

**3. The scene commands take the catalog.** `createSceneCommands(getScene, options)`: `options` and `options.catalog`
are required. `initialDesign` defaults to `preset => createEditorState(catalog, preset)`, built from the given catalog
(not a platform default). The kitchen, sketch, design and ceiling commands it builds get the same catalog.
`createKitchenCommands`' `presetOf` is required.

**4. The two commands take the materials from their caller.**
- `resolveDrawerStockForFitting(design, kind, limits, offered)` (and the callers that reach it) take the offered
  materials, as `resolveDrawerStockForItems` and `applyBoardMaterial` do.
- `createMakeCommands({ …, materials })` takes the offered materials (`readonly BoardDecorSKU[]`); `editor-runtime.ts:229`
  passes the items of `catalog.offered('materials')`.
- After this, no `activeCatalog()` call is left in `src/application`.

**5. Auto design's limit is required where a plan is made.**
- `createDesignCommands`' `options.fittings` becomes a required key, typed `readonly FittingKind[] | undefined`. A
  business that offers every fitting passes `undefined` through `fittingLimitOf` (`offer.fittingLimit`), never by
  leaving the key out.
- `presetLayoutDesign` and `presetLayoutProblems` take `offersFitting` with no default; `everyFitting` goes.
  `furniture-collections.ts:60` (the registry's own check, before any business) passes an explicit
  `() => true` named for what it is, with a comment.
- `createWardrobeGeometry`'s `fittings` option stays optional: a geometry that only measures needs no offer, and
  requiring it would touch 150 lines for nothing (narrowed from the plan's "fittings are required", decided by the
  orchestrator). The places that configure or run the planner must carry the limit instead: check the inventory's
  lead. If a draw's `WardrobePlanner.configure(geometry.plannerConfig())` can leave the planner configured without the
  business's limit when Auto design, Add item or Fill runs, give the renderers the limit (the runtime's offer) and add a
  test that under a business offering no drawers no plan holds a drawer. If it cannot, say why in the PR with the code
  path.

**6. The materials lists are required.**
- `sketchToDesign`'s and `createSketchCommands`' `materials` lose their default. `sketch-wiring.ts` passes the offered
  materials it holds (always, not only when given); `marketing/wardrobe-planner.ts` passes the public page's own list
  by name (`decorCatalog`, a value).
- `boardFinishGroups(design, items)` loses its default. Where a caller reads only the zones
  (`material-collections.ts:14`), give it a zones-only function (`boardFinishZones(design)`) instead of a list.
  `cabinet-piece.ts`' `finishGroups()`: decide from the callers, and say how in the PR; it must not offer the platform's
  list as a business's choices.
- `buildFromSpec` loses its `materials` option: `SpecOffer` gains `port: CatalogPort` (from `specOffer`, which already
  builds it), and the build reads the offered materials, the scene commands' catalog and `createEditorState`'s catalog
  from `offer.port`. Every caller then builds the same way from its offer. Under the platform's catalog the welcome and
  home figures must come out the same: if the platform's offered materials differ from `decorCatalog`, show the
  difference in the PR before going on (do not change the expected output).

**7. The rule covers `src/domain/` and `src/application/`.** Add both to B70's folder list in
`scripts/architecture/platform-defaults.mjs`, and add `kitchenPreset` to the names it reports (a default that hands the
platform's kitchen presets). `src/domain/catalog/` is checked like the rest: its singletons (`activeCatalog`,
`platformCatalog`) are definitions, not defaults. Extend its unit tests in `configurability.test.ts`: a default in a
`src/domain/` and in a `src/application/` file fails; `kitchenPreset` as a default fails.

**8. Tests name the platform's catalog.**
- Tests pass `catalogPort(platformCatalog())`, or the installed catalog's port where a test installs a business. Declare
  it once per file (`const platform = catalogPort(platformCatalog());`). Do not import `defaultCatalogPort()` in a
  changed line: B79 deletes it.
- A test helper is fine if it only names the platform's catalog; never reintroduce a default.
- Change test lines only by the added argument or option. A test whose meaning changes says so in the PR.

## Work, in ordered commits

1. The rule's folders and names, and its tests (decision 7). It fails at this commit, listing the defaults; say so in
   the commit message.
2. `CatalogPort.stamp` and the stamp functions; `createEditorState`, `resetCabinetState`, `emptyCabinet` and their
   callers and tests (decisions 1, 2 and 8).
3. The scene and kitchen commands and their callers and tests (decision 3).
4. The two commands that read `activeCatalog()` (decision 4).
5. Auto design's limit and the lead (decision 5), with the test if the lead is real.
6. The materials lists and `buildFromSpec` (decision 6). The rule now passes.
7. Docs: `docs/architecture.md` (the rule's folders), `docs/business-studios.md` (the port gives the stamp), and B78's
   criteria ticked in `docs/multi-tenant-tasks.md`.

## Acceptance criteria

1. **No default left in `src/domain` and `src/application`.**
   - `npm run check:architecture` passes with both folders listed.
   - `grep -rn "activeCatalog()" src/application` prints nothing.
   - `grep -rn "= activeCatalog()\|= defaultCatalogPort()\|= decorCatalog\|= kitchenPreset\|everyFitting" src/domain src/application`
     prints nothing.
2. **The rule fails on each new case** (decision 7's tests), and on a default put back into `stamp.ts` (show it in the
   PR: put one back, run the check, paste the line, revert).
3. **A forgetful caller fails to compile.** `npm run typecheck` reports an error for `createEditorState()`,
   `createSceneCommands(() => scene)` and `stampNewPiece(design)` (show the three messages in the PR from a scratch file,
   then delete it).
4. **The lead is settled** (decision 5): a test, or the code path that shows no leak.
5. **The public app is unchanged.** Goldens, baseline hashes, the welcome, the agent API tests, the B23, B53, B63, B73,
   B74 and B75 tests pass. No expected output is re-recorded.

## Tests to run

- The new and changed tests in the areas you touched (`node --import tsx --test tests/architecture/<file>.test.ts`);
  `configurability.test.ts`; `golden.test.ts`; `buildability.test.ts` if a stamp change reaches it.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs it on every push (the plan's "Verify: npm run check" is CI's run).

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- The count of call lines changed in tests, by function.
- How `cabinet-piece.ts`' `finishGroups()` was decided, and whether the platform's offered materials equal
  `decorCatalog`.
- Differences from the handoff, with reasons, and what was not verified.
