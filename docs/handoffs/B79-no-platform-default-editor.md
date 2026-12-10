# B79 handoff: no silent fallback to the platform, 3: the editor's ports, and the rule everywhere

## Context

A function that falls back to the platform's configuration when a caller leaves an argument out gives a forgetful
caller the public app's items under a business. B70 and B78 removed every such default from `src/infrastructure`,
`src/app`, `src/domain` and `src/application`, with the rule `scripts/architecture/platform-defaults.mjs`. This last
part does the same for `src/presentation`:
- the editor's mount, runtime and panels take the features, catalog, spec offer and studio they need, with no default;
- `defaultCatalogPort()` and `defaultFeaturesPort()` are deleted;
- the spec worker keeps the catalog it installs;
- the rule covers every layer, and the boundary check stops `activeCatalog()` outside `src/app` and `src/domain/catalog`.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D13 isolation), "Rules for every task", the sections B67, B70, B78 and
   B79 (with their As-built notes).
3. `docs/handoffs/B70-no-platform-default-saving.md` and `docs/handoffs/B78-no-platform-default-commands.md` (the rule,
   and how tests name the platform's catalog).
4. `docs/business-studios.md` (how the catalog is installed and read) and `docs/architecture.md` (the guards).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B79-no-platform-default-editor`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: B78 is merged. `git log --oneline origin/feature/business-studios | grep "Mark B78 done"`
  prints one line, and `git merge-base --is-ancestor <that SHA> HEAD` succeeds.
- This task runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before
  your next push.

## What must not change

- The public app: goldens, baseline hashes, the welcome, the agent API's tests, the editor's panels and lists. No expected
  output is re-recorded.
- What a business's editor shows: `src/app` already passes its features, catalog, spec offer and studio
  (`editor.ts:99` → `createDesignWorkspace` → `mountEditor`); they keep reaching the same places.
- `activeCatalog()` still returns the platform's catalog when nothing is installed, and the id lookups through
  `installed-items.ts` (`piecePreset`, `findDecor`, `knownDecors`, `hinge`, `handle`, `unitTypeOf`) still read the
  installed items (B19). B66 makes both throw.

## What exists today (verified by the orchestrator at `55250e71`, B78's merged head; the base is `f19522c9`, "Mark B78 done")

The rule, with `src/presentation/` added to its folders, reports 16 defaults in 10 files:
- `mount-editor.ts:87` `features = defaultFeaturesPort()`, `catalog = defaultCatalogPort()`,
  `specOffer: offered = specOffer(platformCatalog())`, `studio = PLATFORM_STUDIO`. Its options type `EditorCatalog`
  (`:76–78`) is a union: `catalog` and `specOffer` both, or neither "for the platform's".
- `editor-runtime.ts:86–89` `startEditor(…, features = defaultFeaturesPort(), catalog = defaultCatalogPort(),
  studio = PLATFORM_STUDIO, specOffered?)`; it throws when `specOffered` is missing (`:91`).
- `mount-editor-bindings.js:39` `features = defaultFeaturesPort(), catalog = defaultCatalogPort(), studio = PLATFORM_STUDIO`.
- `decor-picker.ts:33` `bindDecorPicker(…, catalog = defaultCatalogPort())`; its caller `bindings/cabinet.js:83` passes it.
- `handles-panel.ts:32` `(ports.catalog ?? defaultCatalogPort())`; `HandlesPanelPorts.catalog?` (`handles-panel*.ts:23`).
- `material-panel.ts:114` `ports.materials ?? decorCatalog`; `materials?` (`:31`, "defaults to the platform catalog").
- `decor-browser.ts:11` `appendDecorBrowser(…, materials = decorCatalog)`; its caller `decor-picker.ts:64` passes it.
- `add-menu-presenter.js:36` `offer = furnitureOffer(defaultCatalogPort())`; `inspector-presenter.js:27` passes it.
- `shape-inspector.ts:32` `offer = furnitureOffer(defaultCatalogPort())`; `editor-runtime.ts:218` passes it.

`src/app`:
- `design-workspace.ts:41–44` `createDesignWorkspace({ …, features = appFeatures(platform), catalog = appCatalog(),
  specOffer = appSpecOffer(), studio = appStudio() })`, with the same `EditorCatalog` union (`:38`). Its one caller,
  `editor.ts:99`, passes all four. These read the installed catalog, not the platform's (B70 left them to B79).
- `audience.ts:13–30` `appFeatures`, `appCatalog`, `appSpecOffer`, `appStudio`: the installed catalog, handed on.

The definitions to delete:
- `catalog-port.ts:43` `defaultCatalogPort()`; `src` users are only the defaults above. Tests and scripts: 164 lines in
  60 files.
- `feature-on.ts:85–88` `defaultFeaturesPort()`; tests and scripts: 24 lines in 7 files (B70's agent API tests among
  them).

The spec worker and the catalog:
- `active-catalog.ts:25` `installCatalog(source): void`.
- `spec-worker.ts:11` installs the catalog sent to it, then reads `specOffer(activeCatalog())` for each build (`:21`).
  `planner-worker.ts:12` installs it for the id lookups only.
- The in-page path (`spec-worker-client.ts:36`) builds with the page's `offer`; since B78 both paths build from a
  `SpecOffer` and its `port`, so they have the same inputs.

The boundary check (`scripts/architecture/catalog-boundary.mjs`): `infrastructureCatalogIssues` flags `activeCatalog()`
only in `src/infrastructure/`; `workerCatalogIssues` keeps the server Worker's graph away from `active-catalog.ts`.

Scripts that mount the editor in the page with no ports: 33 lines in about 30 Playwright scripts
(`mountEditor({ root, initialScene })`, e.g. `check-size-drawer.cjs:32`, `check-corner-movement.mjs:44`).

## Decisions (decided by the orchestrator, 2026-12-10)

**1. The editor takes one spec offer; the catalog is its port.** Since B78 a `SpecOffer` carries its `port`. The union
`EditorCatalog` goes:
- `mountEditor` and `createDesignWorkspace` take `specOffer: SpecOffer`, `features: FeaturesPort` and
  `studio: StudioIdentity`, all required. The catalog is `specOffer.port`: no separate `catalog` option, so the lists and
  the welcome can never read two catalogs.
- `startEditor(…, features, studio, specOffered)`: required, and the `throw` at `:91` goes (the type now says it). Its
  `catalog` is `specOffered.port`.
- `editor.ts:99` passes `specOffer: appSpecOffer()` and drops `catalog: appCatalog()`. `appCatalog()` goes if nothing
  else uses it.

**2. Every presentation default above is required.**
- `mountEditorBindings`' `features`, `catalog` and `studio`; `bindDecorPicker`'s `catalog`; `HandlesPanelPorts.catalog`;
  `material-panel`'s `materials`; `appendDecorBrowser`'s `materials`; `createAddMenuPresenter`'s and
  `createShapeInspector`'s `offer`. Callers pass what they hold.
- Delete `defaultCatalogPort()` and `defaultFeaturesPort()`, and their entries in the rule's `PLATFORM_DEFINITIONS`.

**3. The spec worker keeps the catalog it installs.**
- `installCatalog(source)` returns the installed catalog (the same object `activeCatalog()` returns after it; on the
  "same signature" path, the one already installed).
- `spec-worker.ts` keeps it and builds with `specOffer(catalog)`; it no longer calls `activeCatalog()`.
- `planner-worker.ts` is unchanged (it installs for the lookups and reads nothing).

**4. The rule and the boundary cover every layer.**
- `PLATFORM_DEFAULT_FOLDERS` becomes `['src/']`. Say so in its comment and in `docs/architecture.md`.
- A new `activeCatalogIssues(source)` in `catalog-boundary.mjs`, run by `check-boundaries.mjs`, reports a call to
  `activeCatalog` in any `src/` file outside `src/app/` and `src/domain/catalog/`. It replaces
  `infrastructureCatalogIssues`, whose cases it covers. Keep its message: "reads the active catalog. Pass the catalog as a
  parameter."
- Unit tests in `configurability.test.ts`:
  - a default in a `src/presentation/` file fails;
  - `activeCatalog()` fails in `src/presentation/`, `src/application/` and `src/infrastructure/`;
  - it passes in `src/app/` and `src/domain/catalog/`.
- `installedItems()` stays allowed in the domain's id lookups (B19; decided by the orchestrator, 2026-12-10).

**5. Tests and scripts name the platform's ports.**
- Tests pass `catalogPort(platformCatalog())` (B78's `platform` const), `featuresPort(platformCatalog(), 'clients')`,
  `specOffer(platformCatalog())` and `PLATFORM_STUDIO` by name.
- The Playwright scripts that mount the editor pass the same values from the page.
- One shared helper for the scripts is fine if it lives outside `src/` (for example `scripts/lib/platform-mount.mjs`)
  and only names the platform's values. Nothing in `src/` gives the platform's ports to a caller that left them out.
- Change test and script lines only by the added argument.

## Work, in ordered commits

1. The rule's folders and the boundary check, with their tests (decision 4). The check fails at this commit, listing
   the defaults; say so in the commit message.
2. `installCatalog` returns the catalog; the spec worker keeps it (decision 3).
3. `mountEditor`, `createDesignWorkspace`, `startEditor` and `mountEditorBindings` (decision 1), with `editor.ts`, the
   tests and the scripts.
4. The panels and presenters (decision 2), with their tests.
5. Delete `defaultCatalogPort()` and `defaultFeaturesPort()`; tests and scripts name the platform's (decision 5). The
   rule and the boundary now pass.
6. Docs: `docs/architecture.md` (the rule's folders, the boundary), `docs/business-studios.md` (the editor takes one
   spec offer; `installCatalog` returns the catalog), and B79's criteria ticked in `docs/multi-tenant-tasks.md`.

## Acceptance criteria

1. **No default left anywhere.**
   - `npm run check:architecture` passes with `PLATFORM_DEFAULT_FOLDERS = ['src/']`.
   - `npm run check:boundaries` passes with `activeCatalogIssues`.
   - `grep -rn "defaultCatalogPort\|defaultFeaturesPort" src scripts tests` prints nothing.
   - `grep -rn "activeCatalog()" src --include=*.ts --include=*.js | grep -v "^src/app/\|^src/domain/catalog/"` prints
     nothing.
2. **The rule and the boundary fail on each new case** (decision 4's tests), and on a default put back into
   `mount-editor.ts` and an `activeCatalog()` put into `spec-worker.ts` (show both in the PR: put each back, run the
   check, paste the line, revert).
3. **A forgetful mount fails to compile.** `npm run typecheck` reports an error for `mountEditor({ root })` and
   `createDesignWorkspace` without `specOffer` (show the messages from a scratch file, then delete it).
4. **The public app is unchanged.** Goldens, baseline hashes, the welcome, the agent API tests, the editor's tests pass.
   No expected output is re-recorded.

## Tests to run

- The new and changed tests in the areas you touched; `configurability.test.ts`; `golden.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- One changed Playwright script that mounts the editor (`check-size-drawer.cjs`, Vite on port 4173; in a cloud session
  use `/opt/node-tools/node_modules/playwright`). Say which you did not run.
- Not the full suite: CI runs it on every push.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- The count of call lines changed in tests and scripts, by function.
- Differences from the handoff, with reasons, and what was not verified.
