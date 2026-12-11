# B88 handoff: what tells FurniDraw from a business is its features

## Context

After B66, FurniDraw's identity is its own profile. The app still tells the public app from a business by looking at the
page and by one registry flag:
- `hasBusinessScript` (the page has `#fd-business`) turns product analytics off and drops the `/llms.txt` line from the
  start-up error page;
- `!businessSource` (no `#fd-business`) turns cloud saving on and adds `, or read /llms.txt.` to the console line;
- `platformOnly` on `price-estimates` keeps it out of every agreement, so only a catalog with no agreement (the public
  app) has it.

B86 will put `#fd-business` on furnidraw's own page too, so these page signals must go first. B88 makes each difference a
feature that the operator agrees, read from the installed catalog. Nothing visible changes: the public app's source has
no agreement (every feature), and a business in the file directory keeps exactly B35's pilot limits until B38.

The split (by the orchestrator, 2026-12-11), from the plan's B86:
- **B88 (this task):** the differences are features, the page signals read them, and `platformOnly` becomes a feature
  only the operator grants.
- **B86:** furnidraw is an entry in the directory, with its hosts, and the Worker and dev server serve every host from
  its entry (what a host serves read from the entry's agreement).

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: D9, D11 and D13, then the B88, B86 and B38 sections, then B35's "Built and reviewed".
3. `docs/business-studios.md`: "Features" (:865, its `platformOnly` paragraph at :886), the list of page signals at
   :186 and the pilot limits ("Off until B38", :973).
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B88-what-differs-is-features`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Write B88 handoff"` prints
  one line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B88 runs alone. When `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **furnidraw.com behaves exactly as today:** analytics on, cloud saving on, price estimates on, the console line ends
  `, or read /llms.txt.`, and the WebGL error page names `/llms.txt`. `public-surfaces.json`, goldens and
  `editor-baseline.json` are not re-recorded unless a fixture lists the registry's features. If it does, re-record it for
  the two new keys only and say so in the PR.
- **A business behaves exactly as today:** no analytics, no cloud saving, no price estimates, no `/llms.txt` line, and
  the same pilot refusals in the build and in Vite (`business-directory-build.test.ts`).
- **New public designs save the same file (D3).** No profile changes.
- **Serving does not change.** The Worker, the dev middleware and `business-host.ts` are B86's. Do not touch them.

## What exists today (traced by the orchestrator at `fd778ce2`, "Mark B66 done")

- **`src/domain/features/feature-registry.ts`.**
  - `Feature` has `platformOnly?: true` (:31) and `requiresBusinessId?: true` (:33).
  - `price-estimates` (:254-258) is `platformOnly`. It is read through `features.on('price-estimates')` in
    `editor-runtime.ts:250,255,286`, `insight-panel.ts:32` and `agent-api.ts:226,263,302`.
  - `credits`, `sharing` and `account` are `requiresBusinessId`.
  - `surfaces.endpoints` is declared by `credits` and `ai-images`. `featureForEndpoint` (:121) has no caller.
- **`src/domain/features/features-section.ts`.**
  - `checkPilotAgreement` (:32-61) refuses a key whose feature, or anything it `requires`, is `requiresBusinessId`. It is
    called only by `scripts/business-directory.ts:112`, for every directory record.
  - `resolveFeatures` (:112-160):
    - it refuses a `platformOnly` key in an agreement ("…is the platform's own and cannot be agreed", :123-124);
    - it leaves `platformOnly` out of the agreed keys (:132);
    - `agreement === undefined` agrees every feature, `platformOnly` included (:130-134).
  - `ResolvedFeature.agreed` exists (:148).
- **`src/app/editor.ts`.**
  - :44 `hasBusinessScript = !!document.getElementById(BUSINESS_SCRIPT_ID)`.
  - :45 passes `!hasBusinessScript` as `createAnalyticsPlatform`'s `enabled` (`analytics-platform.ts:55-63`, a boolean
    read once at creation). The analytics client is created at module scope, before `main()` installs the catalog.
  - :55-56: `businessSource = readBusinessCatalogSource(document)`, then `installCatalog(businessSource ?? furnidrawSource())`.
  - :60: the console line adds `, or read /llms.txt.` when there is no `businessSource`.
  - :70: `prepareSession(url, starter, …, !businessSource)`. The 4th parameter is `cloudSaving`
    (`session-bootstrap.ts:19-25`): when it is false there is no Supabase client and no anonymous identity.
  - :126-128: the WebGL error page names `/llms.txt` unless `hasBusinessScript`. It runs in `main().catch`, after
    `editor_startup_failed` is tracked (:115), possibly after an install that threw.
- **`src/domain/catalog/active-catalog.ts`.** `installedCatalogSource()` (:49) is `undefined` until an install succeeds.
  `activeCatalog()` still falls back to the registries' catalog (B87 removes that), so it cannot say whether anything is
  installed.
- **Tests that name the old rule.**
  - `features.test.ts:336-372`: `platformOnly` is on only for the public app and refused in any agreement.
  - `business-directory-build.test.ts:124-136`: `price-estimates` in an agreement is refused with "…the platform's own…".
- **The guard.** `scripts/architecture/business-code.mjs` refuses the names `isPlatform`, `PLATFORM_STUDIO` and
  `StudioIdentity` (B66). `configurability.test.ts` holds its cases.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **`platformOnly` becomes `operatorGrant`: a feature only the operator grants.**
   - `Feature.operatorGrant?: true` replaces `platformOnly`. `price-estimates` carries it.
   - An agreement may list an operator-granted feature. It is agreed only when the agreement lists it by name.
     `agreement === undefined` (the public app's source today, and `platformCatalog()`) still agrees every feature.
   - `resolveFeatures` no longer refuses it.
   - `checkPilotAgreement` refuses it, beside the `requiresBusinessId` ones, with "<label> is granted by the operator only
     and cannot be agreed in the pilot directory (B38)". So a business in the file directory still has no price estimates
     (D9). B86 gives furnidraw's own record the grant.
   - Rename the refusal and test texts. No other reader of the flag may remain.
2. **Two new features in the registry, next to the ones they sit with.**
   - `marketing-site`:
     - label "Marketing site";
     - help "Serves the public marketing pages, /llms.txt, the sitemap and an indexable robots.txt on this studio's
       address, and points agents to /llms.txt.";
     - `operatorGrant: true`, `defaultFor` on for both audiences, no editor surfaces.
     - B88 reads it for the two `/llms.txt` lines. B86 reads it for serving.
   - `analytics`:
     - label "Product analytics";
     - help "Sends first-party product analytics (docs/analytics.md) for this studio's visitors.";
     - `requiresBusinessId: true`: its events are not yet tagged with a business, so B38 lifts it with the other pilot
       limits;
     - `defaultFor` on for both audiences, `surfaces: { endpoints: ['/api/analytics'] }`.
   - Both go through every registry walk (`features.test.ts`, the feature surfaces checks). Add whatever a walk asks for
     with the step it names. A walk that needs a surface for every feature gets an explicit exemption only if it already
     has one for a surface-less feature: say which in the PR.
3. **One question: does the installed catalog agree a feature?**
   - Add `appAgrees(key: FeatureKey): boolean` to `src/app/audience.ts`. It is `false` when nothing is installed
     (`installedCatalogSource() === undefined`), otherwise `activeCatalog().features.get(key).agreed`.
   - These are the operator's agreement, not the audience's switches. So read `agreed`, not `on`: a business choice for
     clients must not switch off cloud saving.
4. **The page signals read it.** `hasBusinessScript` goes, and so does every use of `businessSource` except the install:
   - analytics: `createAnalyticsPlatform`'s `enabled` becomes a function, read each time an event is tracked or flushed.
     `editor.ts` passes `() => appAgrees('analytics')`. Nothing is sent before an install succeeds, and nothing after an
     install that threw (fail closed: today a broken business page has analytics off). Keep the other conditions
     (automated browsers, Do Not Track) as they are;
   - cloud saving: `prepareSession(…, appAgrees('account'))`;
   - the console line and the WebGL error page: the `/llms.txt` text when `appAgrees('marketing-site')`.
5. **The guard.** `business-code.mjs` also refuses the exact names `platformOnly` and `hasBusinessScript`, with the fix
   "Ask the installed catalog's agreement (appAgrees) (B88)". Add a case for each name to `configurability.test.ts`.
   `kind === 'platform'` and the host list stay for B86.
6. **Docs.**
   - `docs/business-studios.md`: in "Features", operator-granted features, `marketing-site` and `analytics`. In the pilot
     limits, say that each limit is now a feature the pilot directory refuses.
   - `docs/analytics.md`: analytics is the `analytics` feature.
   - `CLAUDE.md`: the feature row, if it names `platformOnly`.
   - The plan's B88 "As built".

## Ordered commits

1. **`operatorGrant`.** The registry, `features-section.ts` (`resolveFeatures`, `checkPilotAgreement`) and the two tests
   that name the old rule.
2. **The two features.** The registry entries and whatever the walks ask for.
3. **The page reads the agreement.** `appAgrees` and its test; `analytics-platform.ts` (`enabled` as a function, and its
   test); `editor.ts`.
4. **The guard.**
5. **Docs.**

## Acceptance criteria

- [ ] **No page signal.** `grep -rnw "hasBusinessScript\|platformOnly" src scripts` finds only the guard's own name
  list, and `businessSource` in `editor.ts` is read only by `installCatalog`. The guard fails on a file that adds either
  name.
- [ ] **furnidraw is unchanged.** With `furnidrawSource()` installed, `appAgrees` is true for `analytics`, `account`,
  `marketing-site` and `price-estimates`, and `features.on('price-estimates')` is true. Check the console line in the
  real editor with a one-off Playwright script on this branch and on the base: the output is identical.
- [ ] **A business is unchanged.** With joinery installed (and minimal, kitchen-studio), `appAgrees` is false for all
  four. `BUSINESSES=joinery,kitchen-studio,minimal node scripts/check-businesses.cjs` passes, and so does
  `node --import tsx scripts/check-business-build.mjs`.
- [ ] **The pilot still refuses.** A directory record whose agreement lists `price-estimates`, `marketing-site` or
  `analytics` is refused by the build and by Vite, each with its message (`business-directory-build.test.ts`).
- [ ] **Fails closed.** With nothing installed, `appAgrees` is false for every feature, and an analytics client whose
  `enabled` returns false sends nothing.
- [ ] **The operator grants.** `resolveFeatures` with an agreement that lists `price-estimates` agrees it; one that does
  not list it leaves it off (`features.test.ts`).

## Tests to run

`node --import tsx --test` on:
- `features.test.ts`, `configurability.test.ts`, `business-directory-build.test.ts`, `business-entry.test.ts`,
  `active-catalog.test.ts`, `retention.test.ts`, the analytics tests (`analytics*.test.ts`), `furnidraw-profile.test.ts`;
- your new tests.

Then:
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`;
- `npm run build && node --import tsx scripts/check-business-build.mjs && npm run check:seo`.

Then run the whole `npm test` once before you open the PR. The registry and start-up are read widely, and B66 found
its one failure only there. Say in the PR what it printed.
