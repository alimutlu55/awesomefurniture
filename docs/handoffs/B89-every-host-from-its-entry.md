# B89 handoff: Every host is served from its entry

## Context

B86 makes furnidraw a record in `businesses/directory.json`. Its agreement grants `marketing-site` and `account`, and
every built page carries its `#fd-business`. Two things still tell furnidraw from a business by the address alone:
- the host rule: `PLATFORM_HOSTS`, `*.workers.dev` and `kind: 'platform'` in `businessHost` and `HostAnswer`;
- the serving: `src/app/worker.ts` and the dev middleware send a `platform` host down one road and a business down
  another.

B89 makes the directory say which entry each host belongs to. The Worker and the dev server then answer every host
through one path, from that entry's agreement.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: the B89, B86, B88 and B38 sections, and B35's "Built and reviewed".
3. `docs/business-studios.md`: "The studio by address".
4. `docs/handoffs/B86-furnidraw-directory-entry.md` ("Decisions"), then B86's "As built".
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B89-every-host-from-its-entry`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B86 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B89 runs alone. When `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **furnidraw.com answers byte for byte as on the base:** the status, headers and body of every path. Check at least:
  - `/`, `/editor/`, `/editor.html`, `/guides/`, a marketing page;
  - `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/manifest.json`;
  - `/api/missing`, `/api/analytics` (POST), `/api/security/csp-report`;
  - `/.env`, `/business-assets/x`, `/_businesses/index.json`.

  `report-uri` must stay in the CSP. Do the same for `www.furnidraw.com` and a `*.workers.dev` host.
- **A business answers as on the base.** That covers `<id>.<base domain>` in the Worker, `<id>.localhost` in dev,
  suspended (503) and unknown (404) hosts. `check-businesses.cjs` passes.
- **Development.** `localhost`, `127.0.0.1` and `[::1]` serve what they serve today in `npm run dev`, and in the Worker.
- **`BUSINESS_BASE_DOMAIN`** stays a Worker variable. Label hosts (`<id>.<base>`, `<id>.localhost`) stay as they are.
- **`sweepCredits`** keeps its `https://localhost` origin (`api-router.ts:46`). It is a scheduled job with no request
  and no host, so it is not a host rule.

## What exists today (traced by the orchestrator at `bf7ff8f1`, "Start B86", before B86)

B86 moves furnidraw into the directory and may rename what it touches. Check each line against the base after B86
merges.

- **`src/domain/business/business-host.ts`.**
  - `SITE_ORIGIN = 'https://furnidraw.com'` (:3).
  - `PLATFORM_HOSTS` (:8-14): `furnidraw.com`, `www.furnidraw.com`, `localhost`, `127.0.0.1`, `[::1]`.
  - `RESERVED_BUSINESS_IDS` (:16). B86 renamed it `RESERVED_HOST_LABELS` (read only by `matchSingleLabel`) and
    `isValidBusinessId` `isBusinessRecordId` (the record id pattern alone).
  - `BUSINESS_ID_PATTERN` (:20).
  - `BusinessHostMatch` (`platform` | `business{id}` | `unknown`, :22-25).
  - `matchSingleLabel` (:43-50) and `isValidBusinessId` (:52).
  - `businessHost(host, baseDomain)` (:60-77):
    - `PLATFORM_HOSTS` → platform (:64);
    - `*.workers.dev` → platform (:65-67);
    - one label before `localhost` or the base domain → business (:69-74);
    - else unknown.
  - Readers of `businessHost`: `file-business-directory.ts:52`, `scripts/business-directory.ts:253` (no base domain),
    `business-host.test.ts`. `SITE_ORIGIN` is read by `presentation/marketing/seo.ts:1,6` (as `siteOrigin`), which
    `scripts/marketing-site.ts:10,39-41,58,108,113` and `scripts/check-search-discovery.mjs:91,93` read.
- **The port, `src/application/business/business-directory.ts`.**
  - `BusinessEntry {id, agreement, assets, studio, profile}` (:10-19).
  - `HostAnswer` = `platform` | `business{business}` | `unavailable{name}` | `unknown` (:21-25).
  - `byHost(host)` (:27-29).
- **The adapter, `src/infrastructure/business/file-business-directory.ts`.**
  - `DirectoryRecord` (:18-27) has no `hosts`.
  - `byHost` (:51-80) calls `businessHost` first. It passes `platform` straight through without reading the index (:53),
    reads the index only for a label host (:56), maps suspended to `unavailable`, and a missing record or profile to
    `unknown`.
- **The Worker, `src/app/worker.ts`.**
  - `fetch` (:102-137):
    - `byHost(Host ?? url.host)`;
    - unknown → 404, unavailable → 503 (:113-119);
    - business → `handleBusinessRequest` (:120-121);
    - else (platform): internal paths → 404 (:122-123), then `protectRequest ?? handleApi ?? ASSETS.fetch` (:125-127).
  - `withSecurityHeaders(…, { reportCsp: answer.kind === 'platform' })` (:130).
  - `handleBusinessRequest` (:44-99):
    - `/api*`, `/_businesses*`, `/llms.txt` and `/sitemap.xml` → 404 (:52-54);
    - `protectRequest` (:56-57);
    - robots disallow (:59-64);
    - `businessManifest` (:66-73);
    - `/business-assets/*` (:75-81);
    - `/`, `/editor`, `/editor/`, `/editor.html` → `businessEditorPage` of ASSETS `/editor/` (:83-92);
    - else ASSETS, with any HTML → 404 (:95-98).
  - The Worker has no robots, sitemap or llms code of its own. They are built files (`scripts/marketing-site.ts:110-114`,
    robots indexable only on a `main` or unset branch).
- **The dev server, `scripts/business-directory.ts`.**
  - `resolveDevBusinessHost` (:249-281) calls `businessHost(host)` and returns `platform` as is.
  - The middleware (:317-410):
    - private source paths → 404;
    - `platform`: `/business-assets*` → 404, else `next()` (:333-341);
    - a business host mirrors the Worker (:356-405).
  - On a platform host in dev, `/api/*` comes from `design-image-dev.ts:15-27` (no `protectRequest`, so no CSP report
    endpoint), and robots, sitemap, llms and the marketing pages from `marketing-site.ts:54-85`. Plugin order is
    `businessDirectory(), designImageDev(), marketingSite()` (`vite.config.ts:24`). `BUSINESS_BASE_DOMAIN` is not read
    in `scripts/`.
- **The index, `dist/_businesses/index.json`** (written at `scripts/business-directory.ts:219-220`):
  `{businesses:[{id,status,name,agreement,profile,assets,studio}]}`.
- **`wrangler.jsonc`:**
  - no `routes`;
  - `vars.BUSINESS_BASE_DOMAIN: ""` (:6, :32);
  - `run_worker_first: ["/*", "!/assets/*"]` (:11).
- **Tests that pin hosts.**
  - `business-host.test.ts`: :12, with the platform list at :15-28, and :69, which expects `{kind:'platform'}` at :84-85.
  - `business-worker.test.ts`: :128, with the platform cases at :207-218.
  - `business-directory-build.test.ts`: :160, which expects `{kind:'platform'}` for `localhost:5173` at :179, and :212.
  - `security-hardening.test.ts:117-128` and `ai-design-images.test.ts:431-439` call the Worker on `furnidraw.com` with
    a fake `ASSETS` that answers the same body for every path, `/_businesses/index.json` included. The second asserts
    exactly one ASSETS call (:438).
  - `check-businesses.cjs` uses `closed.localhost`, `unknown.localhost` and the fixtures' `.localhost` hosts.
- **The guard** (`scripts/architecture/business-code.mjs`). It holds name lists (:13 B66, :16 B88), comparisons with
  the public id (:56-68), `installCatalog` and `useInstalledItems` placement. It has no host or `kind` rule. It scans
  `src/` only (`check-architecture.mjs:37,43`).
- **`kind === 'platform'` today:** `worker.ts:130`, `file-business-directory.ts:53`, `scripts/business-directory.ts:333`,
  and the types at `business-directory.ts:22` and `business-host.ts:23`.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **A record's own hosts.**
   - A record may list `hosts`: exact, lowercase host names, with no port, scheme or wildcard.
   - furnidraw's record lists `["furnidraw.com", "www.furnidraw.com"]`.
   - The build refuses:
     - a host that is not a valid host name;
     - a host listed twice, in one record or across records;
     - a development host (decision 2) listed as a record's own;
     - a record that lists `hosts` in a pilot directory (fixtures): a pilot business is served on its label only, until
       B38.
   - A record that lists `hosts` is served on those hosts only, never on a label (`<id>.<base>`, `<id>.localhost`).
     This replaces the host-label reservation of `furnidraw` that B86 kept: `RESERVED_HOST_LABELS` goes, and `furnidraw.localhost` stays unknown because furnidraw's record lists hosts.
2. **The development mapping.**
   - `businesses/directory.json` holds
     `"development": { "entry": "furnidraw", "hosts": ["localhost", "127.0.0.1", "[::1]"], "hostSuffixes": [".workers.dev"] }`.
   - It is the only place these hosts are written.
   - The build refuses:
     - a `development` in more than one source directory, or in a fixtures directory;
     - an `entry` that names no active record;
     - a host that is also a record's own.
   - A source with no `development` serves no development host.
   - `index.json` carries `hosts` on each record and the `development` mapping.
3. **One host rule, from the index.**
   - `src/domain/business/business-host.ts` keeps the pure rule, with the host table passed in:
     `hostEntry(host, table, baseDomain)` returns `{kind:'entry', id}` or `{kind:'unknown'}`.
   - It checks, in this order:
     1. a record's own host;
     2. a development host or suffix;
     3. a single label before the base domain or `localhost` that names a record without `hosts`.
   - `PLATFORM_HOSTS`, `SITE_ORIGIN` (decision 6), `RESERVED_HOST_LABELS` and `BusinessHostMatch`'s `platform` go.
   - `HostAnswer` becomes `entry{business}` | `unavailable{name}` | `unknown`. Name it for what it is, and rename its
     readers to match.
   - `byHost` reads the index for every host. A missing or unreadable index answers `unknown` for every host, including
     furnidraw.com (fail closed, decision 7 guards the build).
   - The Worker keeps one directory per `env.ASSETS` binding (a `WeakMap`), so an isolate reads the index once. Tests
     that count ASSETS calls change their count and say why.
4. **One serving path, by agreement.**
   - The Worker answers every entry through one function:
     - internal paths (`/_businesses*`) → 404;
     - `/business-assets/*` from the entry's assets (404 when it has none);
     - `protectRequest`.
   - Then, by the entry's agreement (`entry.agreement`, the operator's, as `appAgrees` reads it in the page):
     - **`account` agreed:** `/api/*` through `handleApi`, and the CSP carries `report-uri`. Not agreed: `/api/*` → 404
       and no `report-uri`, as a business has today. B38 refines `/api/*` per endpoint.
     - **`marketing-site` agreed:** the built pages are this entry's (B86 stamped them). `/`, the editor, the marketing
       pages, `/robots.txt`, `/sitemap.xml`, `/llms.txt` and `/manifest.json` come from ASSETS as built.
     - **Not agreed:** what `handleBusinessRequest` does today:
       - `/llms.txt` and `/sitemap.xml` → 404;
       - robots disallow;
       - `businessManifest`;
       - the editor page through `businessEditorPage` at `/`, `/editor`, `/editor/` and `/editor.html`;
       - any other HTML → 404.
   - Nothing compares the entry's id.
   - The dev middleware follows the same agreement rules: a `marketing-site` entry goes to `next()` (Vite and
     `marketingSite()` serve the pages), `/api/*` goes to `next()` only when `account` is agreed, and the rest as the
     Worker does.
   - Share what the two can share: the decisions in one function in `src/` that both call, the Worker and the
     middleware only adapting request and response.
5. **The dev server resolves hosts as the Worker does.** `resolveDevBusinessHost` builds its table from the validated
   source directories (decision 2's mapping included) and calls `hostEntry`. In dev the base domain stays empty.
6. **The site's origin is its entry's.**
   - The canonical origin of the marketing site is `https://` + the `marketing-site` entry's first host.
   - `scripts/marketing-site.ts` and `check-search-discovery.mjs` take it from `siteEntry()` (B86).
   - `seo.ts` takes it as a parameter instead of importing a constant. If anything in the browser reads `siteOrigin`,
     pass it from the page's entry; report which readers you found.
   - Support email addresses and `alternateName` text are copy, not hosts, and stay.
7. **The build guards the serving.**
   - A build whose directory has no active `marketing-site` entry with `hosts` fails on a `main` build: production would
     otherwise answer 404 everywhere.
   - `check-business-build.mjs` asserts that the built index maps `furnidraw.com` and `www.furnidraw.com` to the entry
     that agrees `marketing-site`, and that it has the development mapping.
8. **The guard** (`business-code.mjs`) also refuses:
   - a comparison of a `kind` with `'platform'` (and a `case 'platform'` under a switch on `kind`);
   - the name `PLATFORM_HOSTS`;
   - an array literal whose elements are all host-shaped strings (`localhost`, an IP, `[::1]`, a dotted lowercase name):
     a fixed host list.

   Run the rule over `src/` and `scripts/business-directory.ts`. Test each refusal and a near miss in
   `configurability.test.ts`.
9. **Docs.**
   - `docs/business-studios.md` "The studio by address": hosts from the directory, the development mapping, one path by
     agreement, the human steps (a record's `hosts` need DNS and a Worker route, as the base domain does).
   - `CLAUDE.md`'s "Serving a business studio by address" row if it names what you change.
   - The plan's B89 "As built".

## Ordered commits

1. **The directory's hosts.** `hosts` and `development` in the build's validation and in `index.json`; furnidraw's
   record and the mapping in `businesses/directory.json`; `business-directory-build.test.ts`.
2. **The host rule from the index.** `hostEntry`, the port's `HostAnswer`, the adapter, the per-binding directory;
   `business-host.test.ts`.
3. **The Worker's one path.** `worker.ts` and the shared serving decisions; `business-worker.test.ts`,
   `security-hardening.test.ts`, `ai-design-images.test.ts` (their fake ASSETS serves a real index).
4. **The dev server's one path.** `scripts/business-directory.ts`; `business-directory-build.test.ts`.
5. **The site's origin from its entry.**
6. **The guard.**
7. **Docs.**

## Acceptance criteria

- [ ] **No platform kind.** `grep -rn "PLATFORM_HOSTS\|'platform'\|RESERVED_HOST_LABELS\|SITE_ORIGIN" src scripts`
  finds only the guard's own lists. Report what it prints.
- [ ] **furnidraw.com is unchanged.** A node test (or script) runs the Worker over the built `dist/` (an ASSETS that
  reads files) on the base and on your branch, for the paths in "What must not change", on `furnidraw.com`,
  `www.furnidraw.com` and a `*.workers.dev` host. It reports that status, headers and body are identical. Report the
  path count.
- [ ] **A business is unchanged.**
  - The same comparison for `joinery.<base>` (a non-main build), and for a suspended and an unknown host.
  - `BUSINESSES=joinery,kitchen-studio,minimal,closed,unknown node scripts/check-businesses.cjs` passes.
- [ ] **Served by agreement, not by id.** Worker tests with a hand-made index:
  - an entry that agrees `account` but not `marketing-site` gets `/api/*` and `report-uri`, and its editor page
    rewritten;
  - an entry that agrees `marketing-site` but not `account` gets the built pages and a 404 on `/api/*`;
  - a record with `hosts` is not served on its label.
- [ ] **Fails closed.**
  - A missing index answers 404 on furnidraw.com.
  - A `main` build without a `marketing-site` entry with hosts fails.
  - Each build refusal in decisions 1 and 2 is tested.
- [ ] **The guard** refuses each new pattern (tests).

## Tests to run

`node --import tsx --test` on:
- `business-host.test.ts`, `business-worker.test.ts`, `business-directory-build.test.ts`,
  `cloudflare-production.test.ts`, `security-hardening.test.ts`, `ai-design-images.test.ts`, `configurability.test.ts`;
- your new tests.

Then:
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`;
- `npm run build && node --import tsx scripts/check-business-build.mjs && npm run check:seo`, and
  `node scripts/check-search-discovery.mjs`;
- `BUSINESSES=joinery,kitchen-studio,minimal,closed,unknown node scripts/check-businesses.cjs`.

Then run the whole `npm test` once before you open the PR, and say in the PR what it printed.
