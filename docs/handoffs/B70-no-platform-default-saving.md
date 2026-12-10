# B70 handoff: no silent fallback to the platform, 1: saving, the codecs and the app

## Context

A function that falls back to the platform's configuration when a caller leaves an argument out gives a forgetful
caller the public app's items under a business. The owner does not want that second path. B70 was split in three by
layer (decided by the orchestrator, 2026-12-10, because it touches about 400 call lines). This first part covers
saving, the codecs and `src/app`:
- `known` becomes required everywhere it is a default today;
- the agent API publishes the business's spec schema, not the platform's;
- a new architecture rule fails on a platform default in `src/infrastructure` and `src/app`.

B78 (commands and the stamp) and B79 (the editor's ports, and the rule everywhere) follow.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D13 isolation), "Rules for every task", the sections B67, B70, B78 and
   B79.
3. `docs/business-studios.md` (how the catalog is installed and read) and `docs/architecture.md` (the guards).
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B70-no-platform-default-saving`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 3efd16db HEAD` succeeds (`3efd16db` is "Start B75").
- This task runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before
  your next push.

## What must not change

- The public app: goldens, baseline hashes, the welcome, the agent API's tests (their expected output), saved designs
  and links opening as before.
- What a business's editor saves and opens: the same `known` items reach the codecs as today, now passed explicitly.
- `activeCatalog()` still returns the platform's catalog when nothing is installed (B66 changes that).
- The server Worker (`src/app/worker.ts`) installs no catalog, and its image contract keeps the platform's fronts and
  materials schemas (`fronts-schema.ts:83`, `materials-schema.ts:50`) until B38 gives the server the business. They are
  module constants, not defaults; leave them.

## What exists today (verified by the orchestrator at `3efd16db`)

Infrastructure, `known: KnownItems = platformKnownItems()` as a default:
- `serialization/project-codec.ts`:
  - `parseProject` (`:371`), `parseStoredProject` (`:376`), `serializeProject` (`:381`) and `deserializeProject` (`:385`);
  - every `src` caller passes `known`;
  - the Playwright scripts `check-studio-wall-items.cjs:27`, `check-size-slider-boundaries.cjs:20`,
    `check-studio-2d-mobile.cjs:27`, `check-selection-camera.cjs:25` and `check-canvas-add.cjs:19` do not.
- `serialization/design-spec-codec.ts`:
  - `parseDesignSpec(value, known = platformKnownItems())` (`:100`); `agent-api.ts:184` passes `offer.known`;
  - `designSpecSchema = designSpecSchemaFor(platformKnownItems())` (`:97`) and
    `designSpecJsonSchema = () => z.toJSONSchema(designSpecSchema)` (`:107`): the platform's schema.
- `persistence/browser-drafts.ts:65` `createBrowserDrafts(storage, scope, known = platformKnownItems())`; production
  passes it (`app/session-bootstrap.ts:47,75`).
- `persistence/records.ts:15` `nextRecord(..., known = platformKnownItems())`; its callers pass `this.known`.
- `persistence/indexeddb/indexeddb-project-repository.ts:21` and `persistence/memory/memory-project-repository.ts:12`:
  constructor defaults, used by tests only.
- `supabase/project-repository.ts:22` (constructor) and `:75` `loadPublicSession(client, id, business, known = …)`;
  production passes it (`session-bootstrap.ts:46,95`); `scripts/verify-supabase.mts:57,58,68,70,82` does not.
- `account/guest-handover.ts:98–103` `handOver(client, project, storage, fetcher = fetch, known = platformKnownItems())`;
  `session-bootstrap.ts:39` passes both.

App:
- `app/design-link.ts:31` `designLink(scene, href, name = 'Shared design', known = knownItems(activeCatalog()))` and `:46`
  `designFromLink(hash, known = knownItems(activeCatalog()))`. Callers that leave `known` out:
  - `session-platform.ts:106` `designLink(capture(), location.href)`;
  - `editor.ts:82` `designFromLink(location.hash)`;
  - `main.ts:9` exposes `window.__furniShareLink = designLink` (used by `scripts/check-make.cjs:21`).
- `app/agent-api.ts`:
  - `:212` `createAgentApi(…, getFeatures: () => FeaturesPort = defaultFeaturesPort)` (`editor.ts:50` passes it);
  - `:287` `registerWebMcpTools(…, features: FeaturesPort = defaultFeaturesPort())` (`editor.ts:75` passes it);
  - `:228` `schema: designSpecJsonSchema` and `:292` `const spec = designSpecJsonSchema()`: an agent on a business's host
    is given the platform's schema, which names the platform's hinges, styles and materials, while `help` (`:227`)
    already names the business's (`knownItems(activeCatalog())`). This contradicts B67.
- `src/app` may read `activeCatalog()`: it is where the installed catalog is handed on (`audience.ts`,
  `session-bootstrap.ts:38`).

Guards: `scripts/architecture/catalog-boundary.mjs` has `infrastructureCatalogIssues` (`:40–49`). It flags only a call to
`activeCatalog` in `src/infrastructure`. It is run by `scripts/check-boundaries.mjs` and unit-tested in
`tests/architecture/configurability.test.ts`. `scripts/check-architecture.mjs` gathers the per-file rules (`:80–103`).

Tests: about 155 lines in about 65 test files call the project codec without `known`. About 15 lines in 7 files call
`parseDesignSpec` without it. About 20 lines in 5 files call `createBrowserDrafts` without it. About 22 lines in 7 files
construct a repository without it. `handOver` is called 7 times in 1 file, and `designLink`/`designFromLink` 7 times in
1 file.

## Decisions (decided by the orchestrator, 2026-12-10)

**1. `known` is required.** Remove every default listed above:
- each function and constructor in infrastructure takes `known: KnownItems`;
- `handOver` takes `known` before `fetcher`: `handOver(client, project, storage, known, fetcher = fetch)`. A defaulted
  `fetch` is not configuration;
- `designLink` takes `known` before `name`: `designLink(scene, href, known, name = 'Shared design')`;
- `designFromLink(hash, known)`.

Callers in `src/app` pass `knownItems(activeCatalog())` (they may read it). `main.ts` exposes a wrapper that passes it
for the page's catalog.

**2. Tests and scripts pass the platform's items by name.**
- Tests pass `platformKnownItems()` (or the catalog's `knownItems(…)` where a test installs one).
- The five Playwright scripts and `verify-supabase.mts` pass it too.
- A test helper is fine if it only names `platformKnownItems()`; never reintroduce a default.

**3. The agent API publishes the business's schema.**
- `designSpecJsonSchema(known: KnownItems)` builds from `designSpecSchemaFor(known)`. The `designSpecSchema` constant
  goes if nothing in `src` still needs it; tests that need the platform's schema call `designSpecSchemaFor(platformKnownItems())`.
- `createAgentApi`'s `schema` and `registerWebMcpTools`' `inputSchema` use `knownItems(activeCatalog())`, the same
  `known` `help` uses.
- `createAgentApi` takes `getFeatures` and `registerWebMcpTools` takes `features` with no default.

**4. A rule: no platform default.**
- A new module `scripts/architecture/platform-defaults.mjs`, run by `check-architecture.mjs`, reports each place where a
  parameter default, a destructuring default or the right side of `??` refers to one of:
  - `activeCatalog`, `platformCatalog`, `platformKnownItems`, `defaultCatalogPort`, `defaultFeaturesPort` (called or
    named);
  - `PLATFORM_STUDIO`, `decorCatalog`.
- `knownItems(activeCatalog())` counts, because it refers to `activeCatalog`.
- It checks the folders in one exported list, `PLATFORM_DEFAULT_FOLDERS = ['src/infrastructure/', 'src/app/']`. B78 adds
  `src/domain/` and `src/application/`, and B79 adds `src/presentation/`. Write that in the module's comment.
- The message names the file, line and name, and says "Pass it in: the caller holds the business's."
- Unit-test it in `configurability.test.ts`, beside `infrastructureCatalogIssues`:
  - every form fails: a parameter default, a destructuring default, a `??`, a call, a bare name, and a nested
    `knownItems(activeCatalog())`;
  - a file outside the listed folders passes;
  - `src/app/main.ts`'s `furnitureOffer(catalogPort(platformCatalog()))` (a value, not a default) passes.

**5. Nothing else in `src/app` changes.** `design-workspace.ts:44`'s defaults read the installed catalog (`appCatalog()`),
not the platform's, so the rule lets them stand. B79 decides them.

## Work, in ordered commits

1. The rule and its tests (decision 4). It fails at this commit, listing the defaults; say so in the commit message.
2. The project codec, the persistence modules, `guest-handover` and their tests and scripts (decisions 1 and 2).
3. The design spec codec, `design-link.ts`, `agent-api.ts` and `main.ts` (decisions 1 and 3), with a test that under an
   installed business the agent API's `schema()` names an own hinge (joinery's `b:joinery:blum-110`) and the
   platform's does not. Use its own test file: one catalog per file. The rule now passes.
4. Docs: `docs/architecture.md` (the new rule), `docs/design-spec.md` (the schema is the business's), and B70's criteria
   ticked in `docs/multi-tenant-tasks.md`.

## Acceptance criteria

1. **No default left.**
   - `grep -rn "= platformKnownItems()\|= knownItems(activeCatalog())\|= defaultFeaturesPort" src/infrastructure src/app`
     prints nothing.
   - `npm run check:architecture` passes with the new rule on.
2. **The rule fails on each form** (decision 4's unit tests), and on a default put back into `project-codec.ts` (show it
   in the PR: put one back, run the check, paste the line, revert).
3. **The agent API's schema is the business's.** With joinery installed, `JSON.stringify(api.schema())` contains
   `b:joinery:blum-110`. With nothing installed it does not, and it equals today's
   `z.toJSONSchema(designSpecSchemaFor(platformKnownItems()))`.
4. **The public app is unchanged.** Goldens, baseline hashes, `design-spec*.test.ts`, the agent API tests,
   `project-codec*.test.ts`, the persistence and handover tests pass. No expected output is re-recorded.

## Tests to run

- The new and changed tests; `configurability.test.ts`; `golden.test.ts`; every test file you changed.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- The five Playwright scripts you changed: run one (`check-canvas-add.cjs`, Vite on port 4173; in a cloud session use
  `/opt/node-tools/node_modules/playwright`), and say which you did not run.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- The count of call lines changed in tests and scripts.
- Differences from the handoff, with reasons, and what was not verified.
