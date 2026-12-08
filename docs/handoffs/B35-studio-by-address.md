# Handoff: B35 The studio by address, from profile files

You are picking up the last task of the pilot (M2: B18 → B19 → B21 → **B35**). Read this whole handoff before you start.

## Context in three sentences

B02–B21 made everything a business can choose a profile that `installCatalog` installs, but nothing installs a
business's profile yet: `editor.ts` always installs the public one. This task makes the address decide the business:
`joinery.<base domain>` (and `joinery.localhost` in development) opens Atelier du Bois's studio from a profile file, with
its name, logo, colour, units, language, libraries and own items, and an unknown address gets 404, never the public app.
Profiles come from files in this task; B38 swaps in the database behind the same port.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`:
   - "Decisions" D9 (no three-way quotes on a business studio), D11 (settings and items reach the browser in two parts),
     D12 (features in one place), D13 (businesses are isolated);
   - "Defaults" (the address `<business>.<BUSINESS_BASE_DOMAIN>`);
   - "Rules for every task", rule 14 above all;
   - the B35 section, then B37, B38 and B22, which build on what you build.
3. What B02–B21 built: `src/domain/catalog/` (`active-catalog.ts` with `CatalogSource {business, profile, agreement,
   assets}`, `profile-sections.ts`, `business-profile.ts` with `STUDIO_FIELDS`, `catalog-port.ts`),
   `src/infrastructure/serialization/business-profile-codec.ts` (`parseBusinessProfile`), `src/domain/features/`
   (`feature-registry.ts`, `features-section.ts`, `feature-on.ts`), `src/app/audience.ts`, `docs/business-studios.md`.
4. The serving code: `src/app/worker.ts`, `wrangler.jsonc`, `vite.config.ts`, `scripts/marketing-site.ts`,
   `src/app/editor.ts`, `src/app/session-bootstrap.ts`, `src/presentation/i18n/language.ts`,
   `src/presentation/editor/length-unit-state.ts`.
5. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B21's merge (`1305b419`), but code moves. Before you
rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the difference and
report it. Two facts to check first, because decisions rest on them: Cloudflare's `run_worker_first` accepts negative
patterns (`"!/assets/*"`), and Vite's dev server accepts `*.localhost` hosts without `server.allowedHosts`.

**Set up.** The container may start without dependencies: run `npm ci` first. Playwright: see CLAUDE.md, Known gaps.

## Branch

- Start from the plan branch: `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b
  claude/biz-B35-studio-by-address FETCH_HEAD`. Before you begin, check that `docs/adding-an-accessory-for-a-business.md`
  exists (B21). Its presence confirms you have the right base.
- Open the pull request against **the plan branch**. Never push to `develop`, `main`, `feature/business-studios` or the
  plan branch.

## Scope: what moved out of B35

- **To B38** (they need the database's `business_id`, B37):
  - cloud saving, accounts, sharing, credits and analytics on a business's host (decision 6 turns them off there until
    then);
  - `/api/*` on a business's host (404 here; B38 opens it with the server's feature checks);
  - resolving a profile once per saved revision and keeping it (here the build checks every profile, and the browser
    resolves the one it gets).
- **To B22** (already there): item details loading per collection (D11). Here the page carries the whole profile, as it
  is small; the plan's "first paint does not wait for item details" check moves with it.
- **Not in this plan:** a business's own support email address is added here as a studio field, but its own domain names
  and embedding are not (plan, "Not in this plan").

## What it must not change

- **The public app.** `localhost:5173/editor/`, `furnidraw.com` and every marketing page work exactly as today: same
  page, same headers, same title, same features, same saving. `furnidraw.com/` is still the marketing home page.
- The hashes in `tests/fixtures/editor-baseline.json` (`editor.html` and `editor.css` are not edited: the business page
  is written from the built page, decision 4), golden output, and every B01–B21 test.
- The saved design format and the profile format (`schemaVersion: 1`; the studio section gains one optional field,
  decision 7).
- The server guard: nothing the Worker imports reaches `active-catalog.ts`. The Worker never parses or resolves a
  profile (decision 3).
- Payment webhooks and every `/api/*` endpoint on FurniDraw's own hosts.

## What exists today (verified at `1305b419`)

**Serving.**
- `worker.ts`: `fetch` returns `protectRequest(...) ?? handleApi(...) ?? env.ASSETS.fetch(request)`, wrapped in
  `withSecurityHeaders`. It never looks at the host.
- `wrangler.jsonc`: `assets: { binding: ASSETS, run_worker_first: ["/api/*"], directory: ./dist, html_handling:
  auto-trailing-slash, not_found_handling: none }`. So static files, including `/editor/`, never reach the Worker.
- `vite.config.ts`: inputs `index.html`, `editor.html`, `examples/multiple-editors.html`; plugins `designImageDev`,
  `marketingSite`, and an audit of `dist`. `marketingSite` (`scripts/marketing-site.ts`) maps `/editor/` to `/editor.html`
  in development and copies `dist/editor.html` to `dist/editor/index.html` at build.
- Security headers: CSP `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:` and Supabase.

**The editor page and start-up.**
- `editor.html` (root) head: `<title>FurniDraw Studio — Furniture Designer</title>`, a FurniDraw `description`, a
  `rel=help` link to `/llms.txt`, five icon links, `rel=manifest` `/manifest.json`. The body is
  `src/presentation/editor/editor.html`, whose menu shows `<div class="dd-title">FurniDraw <small>4.16.7</small></div>`
  and a Support item mailing `support@furnidraw.com` (lines 53 and 63).
- `editor.ts` `main()`: `installCatalog({ business: PUBLIC_BUSINESS, profile: { schemaVersion: CURRENT_PROFILE_VERSION }
  }); await initializeLanguage();` then `prepareSession(...)` and the mount. Analytics are created before `main()` with
  `createAnalyticsPlatform(new URL(location.href), ...)`; the console line names FurniDraw.
- `prepareSession` (`session-bootstrap.ts`) always creates a Supabase client and an anonymous identity; designs are saved
  to Supabase under it. Browser drafts are per origin (`localStorage`).
- `language.ts`: `initializeLanguage` picks query, then stored, then browser languages; `setLanguage` stores the choice
  and sets `document.title = translate('FurniDraw Studio — Furniture Designer')`.
- `length-unit-state.ts`: `current` is read from `localStorage` (`wardrobeForge.lengthUnit`) **when the module loads**,
  else `DEFAULT_LENGTH_UNIT`.
- `pdf-writer.ts:66` writes `/Producer (FurniDraw)`.
- `public/manifest.json`: name and short name FurniDraw, FurniDraw icons, `start_url` `/editor.html`.
- `editor.css:2–5`: `--acc` is `#0071e3` (light) and `#4da3ff` (dark, in a media query and `[data-theme="dark"]`).

**The profile.**
- `STUDIO_FIELDS` (`business-profile.ts:30`): `name`, `logo` (asset), `accent` (colour), `lengthUnit`, `language`. The
  studio section's `resolve` (`profile-sections.ts:84`) freezes the choice as it is: **the logo stays `asset:...`**,
  unlike collection assets, which `resolve-collection.ts:123–140` turn into URLs with the catalog's `assets` prefix and
  refuse without one.
- `tests/fixtures/businesses/` holds `joinery.json`, `kitchen-studio.json`, `minimal.json` and a README. Tests read them
  by name. **No asset files exist**: joinery names `asset:studio/atelier-du-bois.png`, `asset:textures/oak.webp`,
  `asset:hardware/hinge-110.webp` and `asset:hardware/oak-bar.webp`.

**Features.** `FEATURES` has 13 entries. `credits` owns `/api/credits*`; `drawings` and `ai-images` require it;
`design-check`'s help names the three-way price. `features-section.ts` agrees every feature when the source has no
agreement, else only the agreed keys. The three-way quotes are drawn by `insight-panel.ts:70` (Price tab) and
`make-panel.ts:77` (`estimateCard`), from `engine-service.ts:87`.

## Decisions

**1. One port, `BusinessDirectory`; a file adapter here, the database in B38.** In `src/application/business/`:
```ts
export type HostAnswer =
  | { readonly kind: 'platform' }
  | { readonly kind: 'business'; readonly business: BusinessEntry }
  | { readonly kind: 'unavailable'; readonly name: string }   // suspended
  | { readonly kind: 'unknown' };
export interface BusinessEntry {
  readonly id: string;
  readonly agreement: readonly FeatureKey[];   // always given for a business (decision 5)
  readonly assets: string;                     // '/business-assets/' on its own host
  readonly profile: string;                    // the published profile's JSON, as stored
}
export interface BusinessDirectory { byHost(host: string): Promise<HostAnswer>; }
```
`byHost` is right for B38 too: B37 keeps addresses in `business_addresses`. The file adapter
(`src/infrastructure/business/file-business-directory.ts`) takes a `read(path): Promise<string | null>` so the Worker
gives it `ASSETS.fetch` and the dev server gives it the file system. It maps hosts with decision 2 and reads decision 3's
index.

**2. One pure host rule, `businessHost(host, baseDomain)`** in `src/domain/business/business-host.ts`, returns
`{ kind: 'platform' } | { kind: 'business', id } | { kind: 'unknown' }`:
- platform: `furnidraw.com`, `www.furnidraw.com`, any `*.workers.dev` (previews), `localhost`, `127.0.0.1`, `[::1]`;
- business: exactly one label before `baseDomain` or before `localhost`, matching the business id rule (lowercase letters,
  digits and single hyphens, 1–40 characters; reuse the collection id rule if it is the same). `furnidraw.localhost` and
  any id the directory lacks are unknown;
- everything else, including a business label with a second label (`a.joinery.<base>`), is unknown.

The host is lower-cased and the port dropped first. The Worker reads `BUSINESS_BASE_DOMAIN` from its environment (a var in
`wrangler.jsonc`, empty by default: then only `.localhost` business hosts exist, and those only in development, because
the Worker never sees them). FurniDraw's own host names live once, next to `siteOrigin`, not in the Worker.

**3. Profiles are deployed as files; the build checks them; the Worker only copies them.**
- One folder format, read by the file adapter: `directory.json` = `{ "businesses": [{ "id", "status": "active" |
  "suspended", "name", "agreement": [...], "profile": "<file>.json", "assets": "<folder>/" }] }`. `name` is shown only
  on the unavailable page.
- `businesses/directory.json` (new, at the root) is the production list, empty for now (`{ "businesses": [] }`).
  `tests/fixtures/businesses/directory.json` lists the three fixtures plus `closed` (status `suspended`, profile
  `minimal.json`), with their assets in `tests/fixtures/businesses/assets/<id>/`.
- A Vite plugin `businessDirectory()` (`scripts/business-directory.ts`, next to `marketing-site.ts`):
  - **build:** copies `businesses/` (and the fixture folder when `WORKERS_CI_BRANCH !== 'main'`, so previews carry the
    pilot and production does not) into `dist/_businesses/` as `index.json`, `<id>/profile.json`, `<id>/assets/**`.
    Before copying, it parses every profile with `parseBusinessProfile` and resolves it with `resolveCatalog(profile,
    { business: id, agreement, assets: '/business-assets/' })`, checks the agreement's keys (decision 5), that the
    profile has a studio name (decision 4) and that every `asset:` reference has a file.
    **Any problem fails the build**, naming the business and the path;
  - **dev:** a middleware answers business hosts (decision 4) through the same file adapter over the source folders.
- The Worker reads `/_businesses/...` with `env.ASSETS.fetch` and never parses a profile: what it serves was checked at
  build. `auditPublicAssets` must accept the folder (check what it refuses).

**4. The Worker answers by host; the page is written by one shared function.**
- `wrangler.jsonc`: `run_worker_first: ["/*", "!/assets/*"]` (hashed build files skip the Worker). On a platform host the
  Worker behaves as today, except that `/_businesses/*` and `/business-assets/*` are 404.
- On a **business** host:
  - `/`, `/editor/` and `/editor.html` → the business page; `/manifest.json` → the business manifest; `/robots.txt` →
    `User-agent: *` / `Disallow: /`; `/business-assets/<path>` → `/_businesses/<id>/assets/<path>` (that business's only:
    D13); `/api/*` → 404 until B38; `/_businesses/*` → 404;
  - any other path is fetched from `ASSETS`, and an HTML answer becomes 404: marketing pages exist only on FurniDraw's
    hosts. Everything else (icons, textures, chunks) passes through.
- **unavailable** → 503, a plain page "<name> is unavailable", `noindex`, no FurniDraw branding. **unknown** → 404.
- One pure function `businessEditorPage(html, studio, entry)` (`src/infrastructure/business/business-page.ts`) writes
  the business page from the built editor page, used by the Worker and by the dev middleware (dev passes the page through
  `server.transformIndexHtml` first). It:
  - sets the title to the studio name and the `description` to it; removes the `rel=help` link;
  - sets `<meta name="robots" content="noindex,nofollow">`;
  - replaces the icon links with the logo (`/business-assets/<logo>`), or with one `data:` SVG of the name's first letter
    on the accent when there is no logo;
  - sets `style="--acc:<accent>"` on `<html>` (an inline style wins over every `editor.css` rule, both themes);
  - adds `<script type="application/json" id="fd-business">` holding `{ id, agreement, assets, profile }` with every `<`
    written as `<`.
  Each replacement must find its target exactly once, or the function throws: a test runs it on the built
  `dist/editor/index.html`, so a change to `editor.html` that breaks it fails CI. `businessManifest(manifest, studio)`
  beside it sets name, short name and icons.
- The page's studio values come from the profile JSON the function receives, read with the studio section's field
  descriptors (`STUDIO_FIELDS`), never with `installCatalog`. A business served by address must have a studio name:
  the build refuses a profile without `studio.name` (decision 3). `minimal` and `kitchen-studio` have no studio section
  today: give each one (a name; kitchen-studio also an accent and no logo, to exercise the letter icon), written with the
  codec's formatting, and update the README.

**5. D9 by the feature registry: a platform-only feature.** Add `platformOnly?: true` to a feature entry: it is agreed
only when the catalog has **no** agreement (the public app; B37's `furnidraw` row has a null agreement). Add the feature
`price-estimates` ("Price estimates": the three-way quotes), `platformOnly`, surfaces: the Design check's Price tab and
Make's estimate card; move "three-way price" out of `design-check`'s help into it. Everywhere the quotes reach a person or
an agent reads the feature (check `inspect_design`'s output). A directory or profile that lists a platform-only key in an
agreement is refused ("Price estimates is the platform's own and cannot be agreed"). Say so in `docs/business-studios.md`.

Every business in a directory must give an agreement (never "all"). The fixtures' agreements leave out `credits` (so
`drawings` and `ai-images`, which require it, stay off), `account` and `sharing`, because they need B38 (decision 6).

**6. Until B38, a business's studio keeps its work in the browser.** On a business host `editor.ts`:
- calls `prepareSession` with cloud saving off: no Supabase client, no anonymous identity, browser drafts only (add an
  option; the dev path with no Supabase settings already works without a client);
- creates analytics switched off;
- has `account`, `sharing` and `credits` off through its agreement (decision 5).
Nothing from a business's studio reaches the database or the public analytics, so nothing has to be moved or deleted
when B38 adds `business_id`. Browser drafts are already per origin. Write this in `docs/business-studios.md`.

**7. The studio's settings reach every place that names FurniDraw.**
- `STUDIO_FIELDS` gains `supportEmail` (optional text, checked as an e-mail address). The studio section's `resolve`
  turns `logo` into a URL with the catalog's `assets` prefix, by the same code as collection assets (extract it from
  `resolve-collection.ts` into a shared function in a move commit), and refuses a logo with no prefix the same way.
- `appStudio()` in `src/app/audience.ts` returns the installed studio, or the platform's own values (name `FurniDraw`,
  support `support@furnidraw.com`), kept once next to `PUBLIC_BUSINESS` in `platform-catalog.ts`. It is passed to
  presentation like `appCatalog()`, never read there from `activeCatalog()`.
- Uses: the menu title (`dd-title`); the Support item (the studio's address, hidden when it has none); the document title
  in `setLanguage` (the studio name, not translated; the platform keeps today's translated title); the PDF producer (the
  drawings' callers pass it to `pdf-writer.ts`); the console line in `editor.ts`. Anything else that shows "FurniDraw"
  to a person in the editor: find it with `grep -rn FurniDraw src/presentation src/app` and list what you changed and
  what you left (for example `window.furnidraw`, an API name, stays).

**8. First visit: the business's unit and language; the person's choice still wins.**
- `length-unit-state.ts`: `useFirstVisitLengthUnit(unit)` sets `current` when nothing is stored, without storing it.
  `editor.ts` calls it after installing and before mounting.
- `initializeLanguage({ firstVisit?: AppLanguage })`: query, then stored, then the business's language, then the
  browser's.

**9. `editor.ts` installs what the page carries.** At the top of `main()`: read `#fd-business`; if absent, install the
public catalog as today. If present, `parseBusinessProfile(JSON.parse(profile))`, then `installCatalog({ business: id,
profile, agreement, assets })`; any error shows the startup error (`startupFailureProperties`), never the public app. Put
the reading in one small function in `src/app/` (for example `business-entry.ts`) with a test. Workers get the source
through `installedCatalogSource()` as today.

## Work, in ordered commits

Keep each commit green on its own tests. A move or rename is its own commit (CLAUDE.md).

**(a) Host rule and port (no behaviour change).** `business-host.ts` and its test; the `BusinessDirectory` port; the file
adapter and its test over the fixture folder; `directory.json` files; fixture assets (copy
`src/presentation/viewport/textures/oak_veneer_02_diff.webp` for the oak texture; small generated images for the logo,
hinge and handle; keep each under 50 kB).

**(b) Build step.** `businessDirectory()` plugin: copy, check, fail. A test builds the plugin's output from the fixture
folder into a temporary directory, and one bad profile, one missing asset and one platform-only agreement key each fail
naming the business and path. `cloudflare-production.test.ts` extended: a `main` build carries no fixture business.

**(c) Platform-only feature and `price-estimates` (no change on the public app).** Decision 5; `features.test.ts` and the
features guard updated.

**(d) Studio settings (no change on the public app).** The asset move commit first; then `supportEmail`, the logo through
the prefix, `appStudio()`, and decision 7's uses. Joinery's fixture gains a `supportEmail`; update the README.

**(e) Page and Worker.** `businessEditorPage`, `businessManifest`, the Worker's host answers, `run_worker_first`, the dev
middleware. Tests: new `business-worker.test.ts` calls the Worker's `fetch` with a fake `ASSETS` over a temporary
`dist/_businesses/` for each kind of host and path in decision 4, including joinery asking for kitchen-studio's asset path.

**(f) Install and first visit.** Decisions 6, 8 and 9 in `editor.ts`, `session-bootstrap.ts`, `language.ts`,
`length-unit-state.ts`.

**(g) Playwright and docs.** New `scripts/check-businesses.cjs` (Vite dev on port 4173, `<id>.localhost:4173`); a
`docs/business-studios.md` section "The studio by address" (hosts, the folder format, the build check, what is off until
B38, the human steps); CLAUDE.md "Where a change goes": one row for serving a business by address. Mark B35 in the
plan's B35 section with what was built and any difference from this handoff.

## Acceptance criteria

- [ ] `business-host.test.ts`: every kind of host in decision 2 maps as written; unknown and nested hosts are unknown.
- [ ] `business-worker.test.ts`: on a business host the editor page carries the studio's title, icons, accent and
      `#fd-business`, and the business manifest; a marketing page and `/api/credits` are 404; robots disallows; the
      suspended `closed` gets 503 naming it; an unknown host gets 404; a business's assets are served only on its host.
- [ ] On a platform host the Worker's answers are unchanged: same status, body and headers for `/`, `/editor/`, a
      marketing page, `/manifest.json`, `/robots.txt` and an `/api/*` path as before this task.
- [ ] `cloudflare-production.test.ts` passes; a `main` build has an empty business index.
- [ ] A bad profile, a missing asset or a platform-only agreement key fails the build.
- [ ] `check-businesses.cjs`, for each fixture business: the first screenshot already shows its name in the menu title,
      its accent and its favicon (no frame with FurniDraw's); the studio opens with its first-visit unit and language
      (joinery: mm and French) and its libraries; `closed` shows the unavailable page; `unknown.localhost` gets 404.
- [ ] Under joinery: the Finish panel shows Atelier Oiled Oak with its texture (screenshot, moved from B19); Doors &
      handles shows `oak-bar` by its picture. Drawings are off there in the pilot (they need credits), so a unit test of
      `pdf-writer.ts` checks that the producer is the name it is given.
- [ ] Under joinery: no Supabase request and no `/api/analytics` request is made (Playwright request log); the Price tab
      and Make's estimate card are absent; a design survives a reload from the browser draft.
- [ ] `localhost:5173/editor/` is the public app, unchanged: `scripts/check-editor-entry.mjs` and `npm run check:seo` pass.

**Verify.** The new tests, `features.test.ts`, `business-profile.test.ts`, `resolve-catalog.test.ts`,
`cloudflare-production.test.ts`, `scripts/check-editor-entry.mjs`, `npm run check:seo`, `scripts/check-businesses.cjs`,
then `npm run check`.

**Human steps** (list them in the pull request; nothing in this task needs them to pass CI): set `BUSINESS_BASE_DOMAIN`
for the Worker; add a wildcard DNS record and certificate for `*.<base domain>`; add the Worker route
`*.<base domain>/*`; for the pilot, deploy a non-`main` build there so the fixture businesses are present.

## Report

In the pull request: what was built per commit, every difference from this handoff with the reason, the list from
decision 7 of what still says FurniDraw and why, and anything left undone. Do not mark B35 done in the overview table;
the reviewer does that when merging.
