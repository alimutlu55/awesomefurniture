# B86 handoff: FurniDraw is a directory entry

## Context

After B66 and B88, FurniDraw's identity is a profile file in `src/app/` (`furnidrawSource()`), and what differs from a
business is the agreement (`appAgrees`). Businesses come from the file directory (`businesses/directory.json`, B35),
each with its profile, agreement and assets, and their pages carry the entry as `#fd-business`. FurniDraw is not in the
directory: the editor falls back to `furnidrawSource()` when the page has no entry.

B86 makes furnidraw one record in that directory, with its own agreement, and makes every page the build or the dev
server makes carry an entry. The editor and the marketing client then install from the page only.

The split (by the orchestrator, 2026-12-11):
- **B88** (before this): the differences are features in the agreement.
- **B86 (this task):** furnidraw is a directory entry, and the pages carry it.
- **B89** (after this): hosts come from the directory, and the Worker and the dev server serve every host through one
  path. B86 does not change host matching or the Worker's routing.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: D11, D12 and D13, then the B86, B89, B88 and B38 sections, and B35's "Built and
   reviewed".
3. `docs/business-studios.md`: "The studio by address" and the pilot limits ("Off until B38").
4. `docs/handoffs/B88-what-differs-is-features.md` ("Decisions").
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B86-furnidraw-directory-entry`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B88 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B86 runs alone. When `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **furnidraw.com is unchanged except for its entry in the page.**
  - Build on the base and on your branch, then compare every HTML file under `dist/` with the base's. The only
    difference is one `<script type="application/json" id="fd-business">…</script>` before `</head>`.
  - `sitemap.xml`, `llms.txt`, `robots.txt`, `manifest.json` and every non-HTML file are byte-identical.
  - In the real editor, the title, menu title, support email, console line, analytics, cloud saving and price estimates
    are as on the base (B88's acceptance script, run again).
- **A business is unchanged.** Its page is written as today. Its `#fd-business` replaces furnidraw's, so there is still
  exactly one. `check-businesses.cjs` and `check-business-build.mjs` pass.
- **New public designs save the same file (D3).** furnidraw's profile is moved, not edited.
- **Host matching and the Worker's routing** are B89's. `furnidraw.<base domain>` and `furnidraw.localhost` stay
  unknown hosts.

## What exists today (traced by the orchestrator at `d8e732fe`, "Plan: split B89 from B86")

Check each line against the base after B88 merges. B88 changes `features-section.ts`, `feature-registry.ts` and
`src/app/editor.ts`.

- **The directory build, `scripts/business-directory.ts`.**
  - `loadValidatedBusiness` (:93-185) checks, in order:
    - the id, through `isValidBusinessId` (:99). That function refuses `furnidraw`: `RESERVED_BUSINESS_IDS`
      (`business-host.ts:16`, :52-53) reserves it so that `furnidraw.<base>` is never a business host;
    - status, name, and the agreement as a list of strings;
    - `checkPilotAgreement` for every record (:112-116);
    - the profile file, the codec and `studio.name` (:137);
    - `resolveCatalog` with the agreement (:141-149);
    - `assets`, which is effectively required (`resolve(dir, record.assets)`, :151).
  - Normalization (:172-181) gives `profile: '<id>/profile.json'`, `assets: '<id>/assets/'` and `studio`.
  - `buildBusinessDirectory` (:192-232) refuses duplicate ids across sources (:207) and writes `_businesses/`.
  - `writeBundle` (:411-421) runs before `marketingSite`'s (plugin order in `vite.config.ts`), so
    `dist/editor/index.html` does not exist yet when it runs.
  - The dev middleware writes a business's editor page from the source `editor.html` through
    `server.transformIndexHtml`, then `businessEditorPage` (:390-396). localhost requests go to `next()` (:339).
- **The pages.**
  - `vite.config.ts` builds `index.html`, `editor.html` and `examples/multiple-editors.html`.
  - `marketingSite().transformIndexHtml` (`marketing-site.ts:87-91`) is the only HTML hook; it changes only
    `index.html`.
  - `marketingSite().writeBundle` (:92-116) renders every marketing page from the built `dist/index.html`, and copies
    `dist/editor.html` to `dist/editor/index.html` byte for byte (:102-103).
  - Every marketing page loads `src/app/main.ts` (`index.html:20`).
- **The page entry.**
  - `businessEditorPage` (`business-page.ts:53-109`) inserts `#fd-business` (`{id, agreement, assets, profile}`, with `<`
    escaped) before `</head>`. Every rewrite needs exactly one match (`replaceOnce`, :14-29).
  - `readBusinessCatalogSource` (`business-entry.ts:19-47`) reads it back, and requires a non-empty `assets`.
- **The readers of `src/app/furnidraw.ts`:**
  - `editor.ts:56` installs `businessSource ?? furnidrawSource()`;
  - `main.ts:20` uses `catalogPort(furnidrawCatalog())`. It never installs, yet `__furniShareLink` reads
    `activeCatalog()` (:12);
  - `scripts/marketing-site.ts:19` builds `siteCatalog` (home figures and `llms.txt`);
  - `scripts/preview-kitchen-drawings.mjs:22` and `scripts/check-corner-joints.mjs:39` use the studio's name;
  - `scripts/lib/platform-mount.mjs:12` passes the studio, in the browser, served by Vite;
  - `examples/drawer-assembly-review.ts:19` and `examples/multiple-editors.ts:7`, in the browser;
  - `tests/architecture/furnidraw-profile.test.ts` and `retention.test.ts:17-20`.
- **The audit.** `scripts/check-business-build.mjs` (:15-75) runs `businessEditorPage` for every active record and
  asserts a business's title, `noindex,nofollow`, no `rel="help"`, no `/llms.txt`, and its own profile in
  `#fd-business`.
- **The tests that pin today's directory.**
  - `business-directory-build.test.ts:22,25`: the built ids are exactly the four fixtures.
  - `cloudflare-production.test.ts:58`: a `main` build emits `{businesses: []}`.
  - `business-worker.test.ts:23-66`: a hand-written fake `ASSETS` serving the source `editor.html`.
- **Boundaries.** `check-boundaries.mjs` scans only `src/`. `tests/`, `scripts/` and `examples/` may read `businesses/`,
  but `src/` may not.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **A record may be named `furnidraw`.**
   - The record id check is `BUSINESS_ID_PATTERN` alone.
   - The reservation stays where it means something: a host label (`matchSingleLabel`) is never `furnidraw`. Rename what
     you split so that each name says which it is.
2. **furnidraw's record.**
   - `businesses/directory.json` holds one record:
     `{ "id": "furnidraw", "status": "active", "name": "FurniDraw", "pilot": false, "agreement": [ … ], "profile": "furnidraw/profile.json" }`.
   - Its profile is `src/app/furnidraw-profile.json`, moved with `git mv` to `businesses/furnidraw/profile.json`, in a
     commit of its own.
   - The agreement lists every key in `FEATURES`, in registry order. This is operator data, not a copy of the
     registry's meaning. A test asserts that it equals `FEATURES`' keys, so a new feature makes the operator decide.
3. **`pilot`.** A record's B35 pilot limits are its own.
   - `pilot` is optional and true unless the record says `false`.
   - `checkPilotAgreement` runs only for pilot records.
   - B38 removes the field and the limits. Write that in the field's comment and in the docs.
4. **`assets` is optional.** A record without it may reference no `asset:` file. Nothing is copied, and the normalized
   record still says `<id>/assets/`, so `/business-assets/*` answers 404 on its host.
5. **One marketing site.** The build refuses a second record that agrees `marketing-site`, across all source dirs:
   "only one entry may hold the marketing site: <a>, <b>". The test fixtures never agree it.
6. **Every page the build or the dev server makes carries the marketing-site entry.**
   - One `transformIndexHtml` hook in `businessDirectory()` inserts that record's `#fd-business` before `</head>` in
     `index.html`, `editor.html` and `examples/multiple-editors.html`, in build and in dev.
   - The marketing pages inherit it from the built `dist/index.html`, and `dist/editor/index.html` from `dist/editor.html`.
   - The script is written by one function in `business-page.ts`, `pageEntryScript(entry)`, which `businessEditorPage`
     also uses.
   - `businessEditorPage` now replaces the one existing `#fd-business` (exactly one, through `replaceOnce`) instead of
     inserting. Test fixtures that feed it the source `editor.html` first pass it through the same insertion.
   - `check-business-build.mjs` skips the marketing-site record's rewrite. It asserts instead that the built editor page
     carries that record's entry verbatim, and that each business's rewrite carries exactly one `#fd-business`, its own.
7. **The page is the only source in the browser.**
   - `editor.ts` installs `readBusinessCatalogSource(document)`. Without an entry it throws "This page has no studio
     entry.", which shows the start-up error page. B88's `appAgrees` then reads furnidraw's agreement.
   - `main.ts` installs the page's entry too, passes `appCatalog()` to `startMarketing`, and its analytics reads
     `() => appAgrees('analytics')` instead of B88's `() => true`. Without an entry the Sketch
     does not start, and it logs the same error. `__furniShareLink` then reads the installed catalog.
   - `platform-mount.mjs` and the two examples take the studio from the page's entry.
   - `src/app/furnidraw.ts` goes.
8. **Node scripts and tests read the directory through one helper.**
   - `scripts/lib/site-entry.ts`, `siteEntry()`: it reads `businesses/directory.json`, takes the record that agrees
     `marketing-site`, and validates it with `loadValidatedBusiness`. It returns its `CatalogSource` and resolved catalog.
   - `marketing-site.ts`, `preview-kitchen-drawings.mjs`, `check-corner-joints.mjs`, `furnidraw-profile.test.ts`
     (renamed for what it now checks, the entry) and `retention.test.ts` use it.
9. **Docs.**
   - `docs/business-studios.md`: furnidraw is a directory entry, `pilot`, optional `assets`, and the page entry on every
     page. The production directory is no longer empty.
   - `CLAUDE.md`: the "Serving a business studio by address" row if it names the files you change.
   - The plan's B86 "As built".

## Ordered commits

1. **The record id rule.** `business-host.ts` and its test.
2. **`pilot`, optional `assets`, one marketing site.** `scripts/business-directory.ts` and
   `business-directory-build.test.ts`.
3. **Move the profile** (`git mv` only).
4. **furnidraw's record and `siteEntry()`.** `businesses/directory.json`, `scripts/lib/site-entry.ts`, the scripts and
   tests that read furnidraw's profile, and the tests that pin today's directory (`cloudflare-production.test.ts`,
   `business-directory-build.test.ts`).
5. **The page entry.** The `transformIndexHtml` hook, `pageEntryScript`, `businessEditorPage` replacing, the audit, and
   `business-worker.test.ts`'s fixture.
6. **The browser reads the page.** `editor.ts`, `main.ts`, `platform-mount.mjs`, the examples; remove
   `src/app/furnidraw.ts`.
7. **Docs.**

## Acceptance criteria

- [ ] **No profile in `src/`.** `src/app/furnidraw.ts` and `src/app/furnidraw-profile.json` are gone. Nothing in `src/`
  names `furnidraw-profile` or reads `businesses/`.
- [ ] **furnidraw is unchanged except for its entry.** Report the `dist/` comparison with the base: which files differ,
  and that each difference is the one script. Run `npm run check:seo` and `node scripts/check-search-discovery.mjs`
  (or the npm script that runs it). Run B88's editor check again: identical.
- [ ] **A business is unchanged.** `BUSINESSES=joinery,kitchen-studio,minimal,closed,unknown node
  scripts/check-businesses.cjs` passes, and so does `node --import tsx scripts/check-business-build.mjs`. A business page
  has exactly one `#fd-business`, its own.
- [ ] **Fails closed.** A page without an entry shows the start-up error "This page has no studio entry." (a node test of
  the install step, or a Playwright run on a page with the script removed).
- [ ] **The directory.** A `main` build emits furnidraw's record only. A non-main build emits it and the four
  fixtures. A second `marketing-site` grant, `pilot: false` with `price-estimates` (allowed), and `pilot` omitted with
  `price-estimates` (refused) are each tested.
- [ ] **D3.** A new public wardrobe and kitchen unit save the same document as on the base, with the entry installed.

## Tests to run

`node --import tsx --test` on:
- `business-host.test.ts`, `business-directory-build.test.ts`, `business-worker.test.ts`, `business-entry.test.ts`,
  `cloudflare-production.test.ts`, `features.test.ts`, `retention.test.ts`, the renamed furnidraw test,
  `configurability.test.ts`;
- your new tests.

Then:
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`;
- `npm run build && node --import tsx scripts/check-business-build.mjs && npm run check:seo`.

Then run the whole `npm test` once before you open the PR, and say in the PR what it printed.
