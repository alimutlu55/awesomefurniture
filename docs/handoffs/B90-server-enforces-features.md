# B90 handoff: The server enforces features and reads the business's catalog

## Context

B38 as planned held two tasks (split by the orchestrator, 2026-12-11):
- **B90 (this task, the server):** every `/api/*` endpoint that belongs to a feature is refused when the host's entry
  does not have it, and the server code reads the entry's catalog instead of the platform's registries.
- **B38 (the designs):** a design is saved with its business, the library lists only that business's designs, shared
  links say when a design belongs to another studio, and the pilot limits on `sharing`, `account` and `analytics` are
  lifted.

B38 runs beside B90 and merges after it. Lifting the limits gives a business `/api/*` (B89 serves it with `account`), so
the server's checks must come first.

After B89, the Worker answers every host from its directory entry (`BusinessEntry`: id, agreement, assets, studio and
the raw profile text). `/api/*` goes to `handleApi` only for an entry that agrees `account`. No handler knows the entry:
- the credit endpoints serve whoever is signed in;
- `/api/design-images` checks the design against the platform's registries only;
- analytics rows carry no business.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: the B90, B38, B89, B87 and B45 sections, and D9, D12 and D13.
3. `docs/business-studios.md`: "Features", "The studio by address".
4. `docs/handoffs/B89-every-host-from-its-entry.md` and B89's "As built".
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B90-server-enforces-features`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B89 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B38 runs at the same time on `claude/biz-B38-designs-belong-to-their-business`. You share
  `src/domain/features/feature-registry.ts`, `docs/business-studios.md` and the plan: only add your own lines there. When
  `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **furnidraw.com's endpoints behave as today** for every request: status and body, the wallet, checkout, the orders
  path, spend, design images (including the mock), analytics, account merge, the webhook and the CSP report. furnidraw's
  entry agrees every feature, and its profile switches none off.
- **The payment webhook** (`/api/payments/<provider>/webhook`) is served on every entry, whatever its agreement. A
  payment allowed at checkout is credited even if the business has since switched credits off.
- **Golden tests and every AI image test pass unchanged.** The prompt text and swatches for a platform design are byte
  for byte the same.

## What exists today (traced by the orchestrator at `db408cd3`, "Start B89", before B89)

Check each line against the base after B89 merges. B89 changes `worker.ts`, the directory port and the host rule.

- **Routing.**
  - `worker.ts:102-131` (before B89) called `handleApi(request, env, { waitUntil })` on platform hosts only. Since B89
    (checked by the orchestrator against B89's as-built), `serveEntry(request, env, entry, waitUntil)` in `worker.ts`
    calls it for every entry whose `entryRoute` (`infrastructure/business/entry-serving.ts`) gives `api: true` (the
    entry agrees `account`), with the entry in hand. The directory remembers the index and each profile once read well
    (`file-business-directory.ts`, `remembered`), one directory per ASSETS binding. In dev, the middleware sends
    `/api/*` to `next()` when `route.api`, after `resolveDevBusinessHost` has found the entry.
  - `api-router.ts:19-37`:
    - `/api/account/*` → `handleAccount` (only `/api/account/merge`, `account-http.ts:67`);
    - `/api/analytics` → `handleAnalytics`;
    - `handleRest` builds `createCreditRuntime(env, url.origin, …)` (:29-37), then `/api/design-images` →
      `handleDesignImage(…, featureCharge(credits, 'ai-image'), …)` (:32-33), else `handleCredits` or a 404.
  - `ApiOptions` (:12-16) has only `allowTest` and `waitUntil`. No handler receives a host, entry or catalog.
  - `protectRequest` (`request-security.ts:13-25`) rate-limits `/api/*` per IP, exempts the Stripe webhook (:18) and
    answers `/api/security/csp-report`.
  - In dev, `scripts/design-image-dev.ts:15-28` calls `handleApi` with no directory lookup.
- **The registry's endpoints** (`feature-registry.ts`).
  - Surfaces:
    - `credits` (:208-218): `/api/credits`, `/api/credits/checkout`, `/api/credits/spend`, `/api/credits/orders`. The
      real orders path is `/api/credits/orders/<uuid>` (`credit-http.ts:92`), so an exact lookup misses it.
    - `ai-images` (:227-234): `/api/design-images`, with `requires: ['credits']` and `paidAs: 'ai-image'`.
    - `analytics` (:293-299): `/api/analytics`.
  - `drawings` has no endpoint and is paid through `/api/credits/spend` (`paidAs: 'technical-drawings'`). `account` has
    none: `/api/account/merge` is unlisted. So are the webhook and the CSP report.
  - `featureForEndpoint` (:121) is an exact-string lookup, used only by `features.test.ts:392`.
  - `featureOn(catalog, key, audience, piece?)` (`feature-on.ts:38`) is pure and safe for the Worker. `sessionAudience`
    returns `'clients'` until B39.
- **Credits** (`credit-http.ts`).
  - The webhook (:69-78) comes before the origin and auth checks.
  - The other routes, after the origin check (:81) and auth (:82-83):
    - `GET /api/credits` (:86);
    - `POST /api/credits/checkout` (:87-91);
    - `GET /api/credits/orders/<uuid>` (:92-93);
    - `POST /api/credits/spend` with `body.feature`, a credit-feature key such as `technical-drawings` (:94-98).
  - Nothing reads the business.
- **The design-image chain.**
  - `handleDesignImage` (`design-image-handler.ts:29`): its steps run in this order, and `parseDesignImageRequest` is at
    :59.
  - `design-image-contract.ts`:
    - It uses the module-level `materialsSchema` and `frontsSchema` (:2-3, :32, :34), which are built once from
      `platformKnownItems()` (`materials-schema.ts:57`, `fronts-schema.ts:83`).
    - `isPlatformFrontDecor` reads `decorCatalog` (:15-17, :54-56).
    - The swatch refine calls `selectedDecors` (:71-76).
    - `parseDesignImageRequest(value)` (:77-80) takes no lookup.
  - `selectedDecors(spec)` (`selected-decors.ts:20-37`) calls `getDecor` (:24).
  - `generateDesignImage` (`generate-design-image.ts:58`) calls `decorSwatchInputs` (:76) and
    `serializeConfigurationSummary` (:77). From the summary:
    - `configuration-summary.ts:48-51`: `finishDescription` calls `getDecor`;
    - `decor-prompt-manifest.ts`:
      - `getDecor` (:49, :57, :61, :65);
      - `handleFinishDef` (:43);
      - `resolveHandle`, which calls `handleKind`;
      - `madeStyle` / `resolveFronts`, which call `frontStyle` (`front-styles.ts:94-101`);
      - `findDecor`;
    - `configured-materials.ts:130-140`: `findAccessoryFinish` and `findHandleFinish`.
  - Every one of these reads `installedItems()` (never set in the Worker) with a platform fallback. `getDecor` falls back
    to `decorCatalog` (`decor-catalog.ts:36-48`).
  - `materialsSchemaFor(known)`, `frontsSchemaFor(known)` and `designSpecSchemaFor(known)` already take `known` and are
    cached per `KnownItems` (WeakMaps). `knownItems(catalog)` is cached per catalog (`known-items.ts:28-51`).
- **What the Worker has per request** (after B89): the entry, with `profile` as raw JSON text. The build has already
  parsed and resolved it (`scripts/business-directory.ts:164,173`). B35 decided that "the Worker never parses a profile"
  (`business-studios.md:983`, `file-business-directory.ts:43`). B06 forbids `active-catalog.ts` in the Worker's import
  graph (`catalog-boundary.mjs:55-61`).
- **Analytics.**
  - `analytics-http.ts:17-42` adds `userId`, `isAnonymous`, `country`, `currency` and `source`.
  - `analytics-store.ts:32-46` upserts into `analytics_events`.
  - The table (`supabase/migrations/20261108120000_analytics.sql:5-23`) has no business column.
- **Tests:**
  - `ai-design-images.test.ts` (about 25 tests, which call `handleDesignImage` with nothing installed);
  - `decor-catalog.test.ts:105`;
  - `credits.test.ts` (18 tests, the webhook at :67 and :152);
  - `security-hardening.test.ts:51,66,93,117`;
  - `analytics.test.ts:94-117`;
  - `business-worker.test.ts`.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **The Worker resolves the entry's catalog, once per isolate.** This replaces B35's "the Worker never parses a
   profile".
   - One function in `src/application/business/` (or beside the port) turns an entry into its resolved catalog:
     `parseBusinessProfile(JSON.parse(entry.profile))`, then
     `resolveCatalog(profile, { business: entry.id, agreement: entry.agreement, assets: entry.assets })`.
   - It caches by entry id and profile text, so a new deploy's profile is resolved again.
   - A profile that fails to resolve answers 500 with the request id, as a thrown error does today. Log it with the
     business id. The build has already refused such a profile.
   - `active-catalog.ts` stays out of the Worker (B06). The catalog is passed in, never installed. Update
     `docs/business-studios.md` where it says the Worker never parses a profile.
2. **`handleApi` receives the request's business:** `{ entry, catalog }` in `ApiOptions`, required (no default). The
   Worker and the dev middleware pass it. Tests that call `handleApi` pass furnidraw's entry and catalog through one
   helper.
3. **Each endpoint belongs to one feature, and the router checks it.**
   - `featureForEndpoint(path)` matches an exact path or a listed prefix followed by `/`, so `/api/credits/orders/<uuid>`
     is `credits`'.
   - `account` lists `/api/account/merge`.
   - The router refuses a feature's endpoint with 403 JSON `{ "error": "feature-off", "feature": "<key>" }` when
     `featureOn(catalog, key, 'clients')` is false. Use the audience `sessionAudience` gives until B39, named in one
     place.
   - It checks before any handler runs, so a refused request never reaches auth, Gemini or the ledger.
   - Endpoints that belong to no feature are listed once, where the router reads them: the payment webhooks and the CSP
     report. They are served as today.
   - A test walks every route `handleApi` answers and asserts that each is in exactly one feature or in that list.
4. **Spend checks the feature it pays for.** `POST /api/credits/spend` refuses with the same 403 when the registry
   feature whose `paidAs` is `body.feature` is off (for example `technical-drawings` while `drawings` is off). It does
   this beside the `credits` check, before the ledger. The image charge already names `ai-image`, so
   `/api/design-images` is covered by its endpoint (`ai-images`, which requires `credits`).
5. **The design-image chain reads the request's items.**
   - `parseDesignImageRequest(value, known)` uses `materialsSchemaFor(known)` and `frontsSchemaFor(known)`. The
     module-level `materialsSchema` and `frontsSchema` go once nothing imports them.
   - The leaf-decor check asks `known` (`collectionId` / `known.get('materials', id)`), not `decorCatalog`.
   - `selectedDecors(spec, known)`, the configuration summary and the decor prompt manifest take `known` (or a narrow
     lookup port built from it) and look up decors, front styles, handle kinds, handle finishes and accessory finishes
     through it.
   - Each function that today calls `getDecor`, `findDecor`, `frontStyle`, `styleOrSlab`, `handleKind`,
     `handleFinishDef`, `findHandleFinish` or `findAccessoryFinish` on the server path gets a variant that takes the
     lookup, or takes the lookup itself. The browser keeps calling what it calls today. B87 then removes the fallbacks.
   - `known` is `knownItems(catalog)` of the request's catalog.
   - A design that uses a business's own material, front style or handle is accepted on that business's host, and is
     refused (400, as an unknown id today) on furnidraw.com.
6. **Analytics carries the business.**
   - A migration adds `business_id text not null default 'furnidraw' references businesses(id)` to `analytics_events`.
   - `handleAnalytics` writes the request entry's id. The browser never sends it.
   - Server events written by the credits code take the business of the request they come from. A webhook's event takes
     its order's request business when the order records one, else `furnidraw`. If orders record no business, write
     `furnidraw` and say so.
   - Views that should split by business are B38's, not this task's.
7. **The dev server** passes the host's entry and catalog to `handleApi`, as the Worker does
   (`scripts/design-image-dev.ts` resolves the host through the same lookup B89 gives the dev middleware).
8. **Docs.**
   - `docs/business-studios.md`: "Features" (the server's checks and the list of unowned endpoints) and "The studio by
     address" (the Worker resolves the entry's catalog).
   - `docs/analytics.md`: the business column.
   - The plan's B90 "As built".

## Ordered commits

1. **The entry's catalog in the Worker.** The resolving function and its cache, `ApiOptions` carrying
   `{ entry, catalog }`, the Worker and dev passing it, and a test helper.
2. **Endpoints belong to features.** Prefix matching, `/api/account/merge`, the unowned list, the router's check, the
   spend check, and the route walk test.
3. **The image chain takes the request's items.** The contract, the schemas, `selectedDecors`, the summary and the
   manifest.
4. **Analytics carries the business.** The migration and the handler.
5. **Docs.**

## Acceptance criteria

- [ ] **Refused whatever the page sends** (new `feature-endpoints.test.ts`, through the Worker's `fetch` on a fixture
  entry). For an entry that agrees `account` but has `ai-images` or `credits` off, these each answer 403 with the
  feature named and never reach auth, the ledger or Gemini:
  - `POST /api/design-images`;
  - `POST /api/credits/checkout`;
  - `POST /api/credits/spend` (for `technical-drawings` with `drawings` off);
  - `GET /api/credits/orders/<uuid>`.
- [ ] **The webhook is exempt.** A signed webhook for an order completed earlier is credited on an entry with `credits`
  off.
- [ ] **furnidraw.com is unchanged.** `credits.test.ts`, `ai-design-images.test.ts`, `security-hardening.test.ts`,
  `analytics.test.ts`, `decor-catalog.test.ts` and the golden tests pass. Report any test you had to change, and why.
- [ ] **A business's own items reach the image.** A design using joinery's own material (or front style or handle) is
  accepted with joinery's catalog. Its prompt text names that item, and its swatch is the item's own. The same design is
  refused with furnidraw's catalog.
- [ ] **Analytics carries the business.** A test of `handleAnalytics` with a fixture entry writes its id.
  `supabase/tests/` has a test for the column's default and foreign key.
- [ ] **The guards stay green:** `catalog-boundary` (no `active-catalog.ts` in the Worker graph), `check:architecture`,
  `check:boundaries`.

## Tests to run

`node --import tsx --test` on:
- `feature-endpoints.test.ts` (new), `features.test.ts`, `credits.test.ts`, `ai-design-images.test.ts`,
  `decor-catalog.test.ts`;
- `security-hardening.test.ts`, `analytics.test.ts`, `business-worker.test.ts`, `golden.test.ts`,
  `configurability.test.ts`.

Then:
- `npm run typecheck`, `npm run check:boundaries`, `npm run check:architecture`;
- the Supabase tests you add, if a local database is available (say if it is not).

Then run the whole `npm test` once before you open the PR, and say in the PR what it printed.
