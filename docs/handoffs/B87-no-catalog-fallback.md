# B87 handoff: No catalog fallback

## Context

B66's "No fallback" item, split out by the orchestrator (2026-12-11). It waited for B90, which passes the request's
items (`known`) through the server's image chain, so the Worker no longer needs the fallback.

Today, when nothing is installed:
- `activeCatalog()` returns the platform's catalog;
- every id lookup that reads `installedItems()` falls back to a platform registry (`HANDLES`, `HINGES`, `decorCatalog`,
  `FRONT_STYLES`, ...);
- `hinge()` and `handleKind()` also turn an unknown id into the first registry item, so
  `hinge('b:joinery:blum-110')` silently returns `standard`.

B87 makes all of these throw one error instead, and makes the editor expose `window.furnidraw` only after a successful
install. Tests, scripts and the code that resolves a catalog must then install, or pass, the items they mean.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: B87, B66 (the "No fallback" item and its As built), B90 and its As built.
3. `docs/business-studios.md`: "The active catalog", "The studio by address".
4. `docs/handoffs/B90-server-enforces-features.md`.
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B87-no-catalog-fallback`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B38 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B87 runs alone. When `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **With a catalog installed, the editor behaves exactly as today.** Every collection's `known` holds every platform
  item (`resolve-collection.ts:50`), and collection items are the registry objects themselves
  (`items: () => HANDLES`, `front-collections.ts:33`), so removing the registry fallback changes no answer.
- **Golden tests pass unchanged.** Never re-record them. If one changes, an installed item differs from its registry
  entry: fix that, not the fixture.
- **The Worker never installs a catalog** (B06, `catalog-boundary.mjs`). `active-catalog.ts` stays out of its import
  graph.
- **furnidraw.com's endpoints answer as on the base**, including the image chain and its mock.
- **Browser workers** plan and build as today, and still answer `null` to a job sent before their catalog.

## What exists today (traced by the orchestrator at `46794072`, "Mark B90 done")

Check each line against the base after B38 merges.

- **The globals.**
  - `installedItems()` returns `KnownItems | undefined` (`installed-items.ts:10-12`). Only `installCatalog` calls
    `useInstalledItems` (`active-catalog.ts:40`, guarded by `business-code.mjs:133`). The file has no runtime imports,
    so the Worker can reach it.
  - `activeCatalog()` returns `installed?.catalog ?? platformCatalog()` (`active-catalog.ts:44-46`).
  - `installCatalog` resolves first and installs after (`active-catalog.ts:27-42`). A second, different install throws
    (:31). `installedCatalogSource()` is `undefined` until then (:49-51).
- **Readers of `installedItems()` with a registry fallback.** All of them are in the Worker's import graph.

  | Lookup | Where | Fallback | Takes `known`? |
  |---|---|---|---|
  | `knownDecors()` | `decor-catalog.ts:37-39` | `?? decorCatalog` | no |
  | `findDecor` / `getDecor` | `decor-catalog.ts:43-52` | `?? decorCatalog.find` | yes (B90) |
  | `findHandleFinish` | `handles.ts:23-25` | `?? HANDLE_FINISH_DEFS.find` | yes |
  | `findHandleKind` | `handles.ts:89-91` | `?? HANDLES.find` | yes |
  | `handleKind` | `handles.ts:92` | `?? HANDLES[0]` (unknown id too) | yes |
  | `findHinge` / `hinge` | `hinges.ts:103-105` | `?? HINGES.find`, `?? HINGES[0]` | no |
  | `frontStyle` | `front-styles.ts:94-99` | `: FRONT_STYLES.find` (a ternary) | yes (`from`) |
  | `findAccessoryFinish` | `configured-materials.ts:24-26` | `?? ACCESSORY_FINISH_CATALOG.find` | yes |
  | `accessoryFinishDef` | `configured-materials.ts:28` | `?? ACCESSORY_FINISH_CATALOG[0]` | no |
  | `piecePreset` | `piece-presets.ts:109-112` | registry first, then installed `?.` | no |
  | `variantById` (`pieceVariant`) | `piece-variants.ts:19-22` | `?? entry.variants.find` | no |
  | `unitTypeOf` | `kitchen-unit-types.ts:37-42` | own type, else the platform unit | no |

  Unknown-id draw defaults that sit after a lookup: `handleFinishDef` (`handles.ts:27-28`, `?? HANDLE_FINISH_DEFS[0]`),
  `accessoryFinishDef` (above) and `styleOrSlab` (`front-styles.ts:101-102`, the slab).
- **Fallbacks from a passed `known` to the global.**
  - `design-spec-codec.ts:81`: `known.get('handles', kind)?.item ?? handleKind(kind)`.
  - `materials-schema.ts:50`: `handleSizeFits(known.get(...)?.item ?? m.handleKind, ...)`. The string reaches
    `handleKind` (`handles.ts:100`), which reads the global. In the Worker that path is taken for a handle kind `known`
    refuses. After the throw it would answer 500 instead of 400, unless Zod skips the refine after the field fails
    (check it).
- **Catalog resolution reads the lookups before anything is installed.** This is the biggest risk.
  - `resolveCollection` calls `slot.platformDefault(newDesign(kind))` for every slot and kind
    (`resolve-collection.ts:357`).
  - `front-collections.ts:19` and `:28` call `resolveFronts(design)`, which calls `styleOrSlab` → `frontStyle` →
    `installedItems()` (`front-styles.ts:344`).
  - `front-collections.ts:36` calls `resolveHandle` → `handleKind` → `findHandleKind` → `installedItems()`
    (`handles.ts:108`).
  - Every `installCatalog`, every `requestBusiness` in the Worker (B90), `siteEntry()` and the build's
    `business-directory.ts` resolve a catalog this way. With a throwing lookup, nothing could ever be installed.
  - `catalog-checks.ts` also builds designs during resolve: `presetDesign`, `applyDefaults` (:208-211),
    `createKitchenDesign`, `module.newDesign()` (:319) and `withHardwareVariant` (:339). Some of these already avoid the
    global: `profileVariantOf` (:344-350) and the `preset*` variants in `starting-values.ts` ("before any catalog is
    installed", :63).
- **The server.**
  - The image chain passes `known` all the way: `api-router.ts:44` → `design-image-handler.ts:61,90` → the contract,
    `selectedDecors`, `serializeConfigurationSummary`, `decor-prompt-manifest.ts` and `decorSwatchInputs`.
  - Nothing else in `worker.ts`, `api-router.ts` or `src/infrastructure` calls a lookup without `known` (traced by
    grep). The Worker still reaches the lookup modules through `resolveCatalog` (the item above) and through
    `feature-registry.ts` → `front-styles.ts`, which is an import only.
- **The editor** (`app/editor.ts`).
  - `createAgentApi` and both `defineProperty` calls (`furnidraw`, `wardrobeForge`) run at module load (:49-52).
    `installCatalog` runs later, in `main()` (:56).
  - The start-up error page reads only `appAgrees` (guarded by `installedCatalogSource`, `audience.ts:36-39`).
    `appFeatures(platform)` is read only in the WebGL branch (:132), which happens after a successful install.
  - `app/main.ts:22-28` (the marketing page) already installs in a `try` and starts nothing when it fails.
- **Browser workers.**
  - `planner-worker.ts:11-19` and `spec-worker.ts:11-18` install from the page's `installedCatalogSource()` before any
    job, and answer `null` to a job sent earlier.
  - Their clients start no worker while nothing is installed (`planner-worker-client.ts:13-14`,
    `spec-worker-client.ts:13-14`). An install that throws inside a worker fires `onerror`, and the page then plans in
    place. This is already safe.
- **Tests.**
  - `npm test` is `node --import tsx --test tests/*.test.cjs tests/architecture/*.test.ts`: 74 `.cjs` files and 359
    `.ts` files. Each file runs in its own process.
  - 65 files call `installCatalog` themselves, each with its own catalog. There is no shared install helper.
  - 187 files pass `platformCatalog()` explicitly (or `PLATFORM_OFFER`, `platform-offer.ts`, or `editor-fixture.cjs:5`)
    and rely on the fallback for every lookup inside.
  - The plan's probe at `fd778ce2` (throwing lookups) failed 334 of 428 files.
  - Tests that assert the fallback:
    - `active-catalog.test.ts:7-12`;
    - `app-studio-fails-closed.test.ts:9` (the message changes);
    - `business-agent-schema-joinery.test.ts:25-35` (calls `api.schema()` before its install);
    - `front-styles-installed.test.ts:24` (the comment);
    - `business-accessories.test.ts:12` ("runs with no catalog installed").
  - `ai-design-images.test.ts` and `feature-endpoints.test.ts` build designs with `buildFromSpec`, so they will need an
    install. Once they have one, they no longer prove that the Worker needs none.
  - `page-entry-install.test.ts:11-27` already runs a case in a child process.
- **Scripts that run domain code outside an installed page.**
  - `scripts/lib/platform-mount.mjs:12-14` mounts the editor in 34 Playwright scripts with platform ports and no
    install.
  - `scripts/marketing-site.ts:20-21` builds the home figures (`homeBody` → `home-figures.ts` → `buildFromSpec`) in
    the Vite process, during `npm run build` and in dev.
  - Node scripts that build or draw designs: `check-corner-joints.mjs`, `planner-review.mjs`,
    `planner-diagnostics.mjs`, `preview-kitchen-drawings.mjs`, `professional-drawing-fixtures.mjs`,
    `installation-drawing-fixture.mjs`, `render-planner-thumbnails.mjs` and `verify-decor-colors.mjs`.
    `write-agent-guide.mjs` passes `platformKnownItems()`.
- **Guards.**
  - `platform-defaults.mjs` reports `??`, `||` and default values that name `activeCatalog`, `platformCatalog`,
    `platformKnownItems`, `decorCatalog` or `kitchenPreset` (:19-22).
  - It exempts the bodies of `activeCatalog`, `knownDecors` and `findDecor` (:27-33).
  - It knows no other registry (`HANDLES`, `HINGES`, `FRONT_STYLES`, ...) and no ternary.
  - `business-code.mjs:129-134` limits `installCatalog` to `src/app/` and the two workers.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **One error, thrown in two places.**
   - `installed-items.ts` exports `NO_CATALOG = 'No studio catalog is installed.'`.
   - `installedItems()` returns `KnownItems` and throws that error when nothing is installed.
   - `activeCatalog()` throws the same error. The file keeps no runtime imports.
2. **Each lookup reads `known ?? installedItems()` and nothing after it.**
   - Remove every registry fallback in the table above. `knownDecors`, `findHinge`, `hinge`, `accessoryFinishDef`,
     `piecePreset` and `unitTypeOf` gain an optional `known`, like the rest.
   - `piecePreset` keeps the registry first. An id that is not a platform preset reads `known ?? installedItems()`.
   - `variantById` reads the installed items only for an entry that has a collection. An entry without one reads its
     own variants, which is not a fallback.
   - `hinge()` and `handleKind()` throw `Unknown hinge: <id>` and `Unknown handle: <id>`, as `getDecor` does.
   - `handleFinishDef`, `accessoryFinishDef` and `styleOrSlab` keep their draw defaults for an id the catalog does not
     know. They are not catalog fallbacks: their lookup has already thrown when nothing is installed.
   - `design-spec-codec.ts:81` and `materials-schema.ts:50` read only `known`. A kind that `known` does not know is
     already refused by `collectionId`, so they skip the size check for it.
3. **Resolving a catalog never reads the installed items.**
   - `platformDefault(design, known)` receives the items being resolved: the platform items of the collection itself,
     plus the collections resolved before it (the `ItemLookup` that `ownItem.build` already gets).
   - `front-collections.ts:19,28,36` pass that `known` to `resolveFronts` and `resolveHandle`.
   - Every check in `catalog-checks.ts` that reaches a lookup uses its `known` variant, as `profileVariantOf` does.
   - Never install anything during a resolve.
4. **The editor exposes its agent API only after a successful install.**
   - Move `createAgentApi` and both `defineProperty` calls into `main()`, right after `installCatalog`, before the
     editor mounts. Agents keep working when WebGL fails.
   - Put the step in a small function in `src/app/` (it takes the document and the window), so a Node test can check
     it with a fake window, as `page-entry-install.test.ts` does.
5. **Browser workers stay as they are.** Add a test that a worker whose install throws answers `null` and the page plans
   in place, if none covers it.
6. **Tests install what they mean, one line each.**
   - New `tests/helpers/install-platform.ts` installs
     `{ business: PUBLIC_BUSINESS, profile: { schemaVersion: CURRENT_PROFILE_VERSION } }`. That is the profile
     `platformCatalog()` resolves, so the items are the ones the tests read today. A `.cjs` twin requires it.
   - Each test file that needs it imports the helper first. Use the probe's list of failing files.
   - Not a `--import` preload in `npm test`, for three reasons:
     - it would clash with the 65 files that install their own catalog;
     - it would hide the server's need for no catalog;
     - a single file run as `CLAUDE.md` shows would skip it.

     The cost is about 330 one-line edits, made by a script.
   - Rewrite the tests that assert the fallback: they assert the throw, or they compare against
     `designSpecSchemaFor(platformKnownItems())` directly.
7. **The server proves it needs no catalog.** New `server-without-catalog.test.ts`:
   - the parent process builds an image request (with the helper);
   - a child process with nothing installed answers it through `worker.fetch`, for furnidraw's entry with the mock image
     (as `page-entry-install.test.ts` runs its child);
   - it asserts 200, that nothing was installed, and 400 (not 500) for an unknown handle kind;
   - it also asserts that a fixture business's `/api/*` resolves without an install.
8. **Scripts install the entry they serve.**
   - `platform-mount.mjs` installs `readBusinessCatalogSource(document)` before it returns the same ports as today.
   - `marketing-site.ts` installs `(await siteEntry()).source` before it renders. This installs furnidraw in the Vite
     process, which also serves the dev API. Accept that: B90's `known` and test 7 cover the server.
   - The Node scripts listed above install `(await siteEntry()).source` at the top.
9. **A guard refuses a new fallback.** Extend `platform-defaults.mjs`:
   - drop `activeCatalog`, `knownDecors` and `findDecor` from `PLATFORM_DEFINITIONS`;
   - report `installedItems()` that is optional-chained, tested, or on the left of `??` or `||`;
   - report a lookup on an installed or passed item (`.get(<collection>, id)`) followed by `??`, `||` or a ternary that
     names a registry. `REGISTRY_NAMES` sits next to `PLATFORM_NAMES`: `HANDLES`, `HINGES`, `FRONT_STYLES`,
     `HANDLE_FINISH_DEFS`, `ACCESSORY_FINISH_CATALOG`, `decorCatalog` and `PIECE_PRESETS`;
   - add cases to `configurability.test.ts` beside :179-230.

   Out of scope: plain registry reads with no installed lookup before them (`hardware.ts:154`,
   `hardware-list.ts:127`).
10. **Docs.**
    - `docs/business-studios.md`: "The active catalog" (nothing installed throws, the test helper, the scripts).
    - `CLAUDE.md`: the per-file test command, where a test needs the helper.
    - The plan's B87 "As built".

## Ordered commits

1. **Resolution reads its own items.** `platformDefault(design, known)` and the catalog checks' `known` variants. The
   fallback is still in place, so nothing changes.
2. **Lookups take `known`.** The optional `known` parameters, `design-spec-codec.ts:81` and `materials-schema.ts:50`.
   No behaviour change.
3. **Tests and scripts install what they mean.** The helper and its imports (run the probe first: throw locally, run
   `npm test`, and collect the failing files), `platform-mount.mjs`, `marketing-site.ts` and the Node scripts. Nothing
   changes yet, because the fallback still answers.
4. **No fallback.** `NO_CATALOG`, the throwing `installedItems()` and `activeCatalog()`, the removed registry
   fallbacks, `hinge()` and `handleKind()`, and the rewritten fallback tests.
5. **The agent API after install.** `editor.ts` and its test.
6. **The guard and the server test.** `platform-defaults.mjs`, its cases, and `server-without-catalog.test.ts`.
7. **Docs.**

## Acceptance criteria

- [ ] With nothing installed, these each throw `No studio catalog is installed.`: `activeCatalog()`, `findHinge`,
  `findHandleKind`, `frontStyle`, `findDecor`, `findHandleFinish`, `findAccessoryFinish`, `knownDecors` and an own-id
  `piecePreset` (`active-catalog.test.ts` and the hinge and handle tests).
- [ ] `hinge('b:joinery:blum-110')` with nothing installed throws. With joinery installed it returns joinery's hinge.
  An unknown id throws `Unknown hinge`.
- [ ] `installCatalog` succeeds for furnidraw's entry and every fixture business. `resolveCatalog` reads no installed
  items, so a test resolves joinery in a process with nothing installed.
- [ ] A page whose install throws has no `window.furnidraw` and no `window.wardrobeForge`, and shows the start-up error.
  A page whose install succeeds has both, even when WebGL fails.
- [ ] `server-without-catalog.test.ts` passes: the Worker answers an image request and a business's `/api/*` with
  nothing installed.
- [ ] Golden tests pass unchanged. Report every other test you changed, and why.
- [ ] The guard reports a new `installedItems()?.`, `?? HANDLES[0]` and `known ? ... : FRONT_STYLES.find`, and reports
  nothing on the branch.
- [ ] `catalog-boundary`, `check:architecture` and `check:boundaries` stay green.

## Tests to run

`node --import tsx --test` on:
- `active-catalog.test.ts`, `install-catalog.test.ts`, `hinges.test.ts`, `hinge-choice.test.ts`, `handles.test.ts`,
  `handle-positions.test.ts`;
- `front-styles-installed.test.ts`, `decor-catalog.test.ts`, `app-studio-fails-closed.test.ts`, `app-agrees.test.ts`,
  `page-entry-install.test.ts`;
- `planner-worker-catalog.test.ts`, `spec-worker-catalog.test.ts`, `business-agent-schema-joinery.test.ts`;
- `ai-design-images.test.ts`, `feature-endpoints.test.ts`, `business-worker.test.ts`, `server-without-catalog.test.ts`
  (new), `golden.test.ts`, `configurability.test.ts`.

Then:
- `npm run check:architecture`, `npm run check:boundaries`, `npm run typecheck`, `npm run typecheck:editor`;
- one Playwright script that uses `platform-mount.mjs` (for example `check-professional-drawings.mjs`), with
  `/opt/node-tools/node_modules/playwright` in cloud sessions.

This change is broad (every test file and shared domain lookups): run the whole `npm run check` before you open the PR,
and say in the PR what it printed.
