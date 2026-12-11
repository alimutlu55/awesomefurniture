# B66 handoff: FurniDraw's studio is its profile

## Context

The public app (furnidraw.com) must be one configured studio among the others, with no platform-or-business branch.
Its construction values, libraries and features already go through `resolveCatalog`. Its identity does not: the name,
support email, page title and menu title come from a constant, `PLATFORM_STUDIO`, and from an `isPlatform` flag. That
flag is set whenever the installed catalog has no studio. The editor also installs a profile written in code.

B66 is the first of three parts (split by the orchestrator, 2026-12-11):
- **B66 (this task):** FurniDraw's identity becomes data in its own profile file, which the public app installs and
  which every reader takes the studio from. `PLATFORM_STUDIO`, `isPlatform` and the fallback in `studioOf` go.
- **B86:** hosts and serving come from the directory.
- **B87:** no catalog fallback.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: D11, D12 and D13, then the B66, B86 and B87 sections, then B35's "Built and reviewed".
3. `docs/business-studios.md` ("The profile", "The studio by address").
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B66-furnidraw-studio-profile`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Write B66 handoff"` prints
  one line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B66 runs beside B32 (Parallel pairs). When `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **furnidraw.com looks and behaves exactly as today.** The checks that must pass unchanged:
  - the menu title reads `FurniDraw 4.16.7`;
  - the page title is the localized "FurniDraw Studio — Furniture Designer";
  - the support menu offers `support@furnidraw.com`;
  - drawings and Make say `FurniDraw` as producer;
  - refusal messages start "FurniDraw: ";
  - no accent is set on the editor root;
  - `public-surfaces.json`, goldens and `editor-baseline.json` are not re-recorded, and `cloudflare-production.test.ts`
    and the SEO check pass.
- **New public designs save the same file as before (D3).** furnidraw's profile has a `studio` section and nothing else:
  no parameters, collections, methods or features, so nothing new is stamped.
- **A business's page does not change.** Its studio is read as today (`#fd-business`). It still has no `/llms.txt` line
  and no cloud saving: those `!businessSource` and `hasBusinessScript` signals are B86's (see Decision 6).
- **`platformCatalog()`** stays the registries' catalog resolved from an empty profile, for tests and build scripts.
  It has no studio.

## What exists today (traced by the orchestrator at `18e42535`, "Start B32")

- **`domain/catalog/platform-catalog.ts`.**
  - `PUBLIC_BUSINESS = 'furnidraw'`.
  - `StudioIdentity extends StudioSettings { isPlatform }`.
  - `PLATFORM_STUDIO = { name: 'FurniDraw', supportEmail: 'support@furnidraw.com', isPlatform: true }`.
  - `studioOf(catalog)` returns `PLATFORM_STUDIO` when the catalog has no studio.
  - `platformCatalog()` resolves `{ schemaVersion }`.
- **`app/editor.ts:56–63`.**
  - `installCatalog(businessSource ?? { business: PUBLIC_BUSINESS, profile: { schemaVersion: CURRENT_PROFILE_VERSION } })`:
    a profile written in code.
  - `setDocumentTitle(studio.isPlatform ? null : studio.name)`.
  - A console line that branches on `isPlatform`.
- **`app/audience.ts:28`.** `appStudio()` is `studioOf(activeCatalog())`. It is read by `return-visit.ts`,
  `session-bootstrap.ts` and `design-workspace.ts` (the `StudioIdentity` type).
- **`presentation/editor/mount-editor.ts:101`.** `if (!studio.isPlatform)` replaces `#menu .dd-title` with the studio's
  name, keeping the version. The markup (`presentation/editor/editor.html:53`) is `FurniDraw <small>4.16.7</small>`.
  Line 90 sets `--acc` only when `studio.accent` is set.
- **Other readers.**
  - `mount-editor-bindings.js:119`: the support menu reads `studio.supportEmail` and `studio.name`.
  - `editor-runtime.ts:260,281`: `producer: studio.name`.
  - `mount-editor-bindings.ports.d.ts:39`: the `StudioIdentity` type.
- **`presentation/i18n/language.ts:14,29`.** `setDocumentTitle(title)`, then
  `document.title = fixedDocumentTitle ?? translate('FurniDraw Studio — Furniture Designer')`. The locales translate
  that string.
- **`domain/catalog/parameter-limits-port.ts`.**
  - `ParameterLimits.studio: string`, read only inside the file for the "<studio>: …" prefix. There is no reader
    elsewhere (`grep -rn "limits\.studio" src` is empty).
  - `NOTHING_ALLOWED.studio = PLATFORM_STUDIO.name`.
  - `parameterLimits(catalog)` uses `studioOf(catalog).name`.
- **`domain/catalog/business-profile.ts:42`.** `STUDIO_FIELDS`: name, logo, accent, lengthUnit, language, supportEmail,
  startingRoom. There is no page title.
- **The marketing site.** `app/main.ts:20` and `scripts/marketing-site.ts:18` build their offer from `platformCatalog()`.
- **`scripts/lib/platform-mount.mjs:11`.** It passes `studio: PLATFORM_STUDIO`.
- **Guards.**
  - `scripts/architecture/business-code.mjs` flags `=== PUBLIC_BUSINESS` and `'furnidraw'` comparisons.
  - `scripts/architecture/platform-defaults.mjs:22` lists `PLATFORM_STUDIO` among the platform defaults that may not be
    a fallback.
  - `tests/architecture/configurability.test.ts:106,157` uses `PLATFORM_STUDIO` in its examples for that rule.
- **The layer rule.** `scripts/check-boundaries.mjs` lets no layer import outside `src/`, so `businesses/` cannot be
  imported from `src/`. A JSON import inside a layer is fine (`presentation/marketing/home-copy.ts` imports locale JSON).

## Decisions (decided by the orchestrator, 2026-12-11)

1. **furnidraw's profile is a file: `src/app/furnidraw-profile.json`.**

   ```json
   { "schemaVersion": 1,
     "studio": { "name": "FurniDraw", "title": "FurniDraw Studio — Furniture Designer", "supportEmail": "support@furnidraw.com" } }
   ```

   - **Why `src/app`.** The app layer may import it, the layer rule forbids `businesses/`, and B86 moves it into the
     directory when furnidraw becomes an entry.
   - **The entry module.** One app module, `src/app/furnidraw.ts`, exports `furnidrawSource(): CatalogSource`, which is
     `{ business: PUBLIC_BUSINESS, profile: parseBusinessProfile(json) }`. There is no agreement, which today means
     every feature (B86 gives furnidraw its agreement).
   - **Who reads it.** `app/editor.ts` installs `businessSource ?? furnidrawSource()`. The marketing site
     (`app/main.ts`) and `scripts/marketing-site.ts` resolve the same file instead of calling `platformCatalog()`. The
     script reads it with `readFileSync`.
   - **No profile is written in code.** Use `CURRENT_PROFILE_VERSION` only where the codec needs it.

2. **A studio may name its page title: `STUDIO_FIELDS` gains `title`.** It is `{ key: 'title', kind: 'text', label:
   'Page title', maxLength: 80, optional: true }`, and without it the title is the studio's name. Then:
   - `app/editor.ts` calls `setDocumentTitle(studio.title ?? studio.name)` for every studio;
   - `language.ts` translates it: `document.title = fixedDocumentTitle === null ? document.title : translate(fixedDocumentTitle)`;
   - the default literal leaves `language.ts`, and the locales keep the message, so furnidraw's title stays translated;
   - a business's name is not a message key, so it shows as written.

   Check `languages.test.ts`. If it requires every locale key to appear as a literal in the source, add the title to
   whatever list it reads, rather than leaving a literal in code.

3. **`PLATFORM_STUDIO`, `StudioIdentity`, `isPlatform` and `studioOf` go.**
   - Readers take `StudioSettings`.
   - `appStudio()` returns `activeCatalog().studio`, and throws `Error('The installed profile has no studio section.')`
     when there is none. It fails closed: every installed profile in production has one (furnidraw's file, and
     `scripts/business-directory.ts:137` requires `studio.name` for every business).
   - `mount-editor.ts` always writes `studio.name` into the menu title, keeping the version. FurniDraw gives the same
     `FurniDraw 4.16.7`.
   - The console line is `${studio.name}: AI agents can design here. Call window.furnidraw.help() for the guide.`, with
     `' or read /llms.txt.'` while `!businessSource`. That signal is B86's: write it as it is and leave it.
   - `platform-mount.mjs` resolves `src/app/furnidraw-profile.json` and passes its studio.

4. **The limits' prefix is the catalog's studio, when it has one.**
   - `ParameterLimits.studio` goes from the interface (no reader outside the file), and so does
     `NOTHING_ALLOWED.studio`.
   - `parameterLimits(catalog)` writes `${catalog.studio.name}: …` when the catalog has a studio, and the message alone
     when it has none (a test's or a script's registry catalog). In the editor every catalog has one, so furnidraw's
     messages still start "FurniDraw: ".
   - Tests that assert "FurniDraw: " on `platformCatalog()` change to the installed furnidraw source, or to the plain
     message. List them in the PR.

5. **The guard.**
   - `business-code.mjs` also flags any identifier or property named exactly `isPlatform`, `PLATFORM_STUDIO` or
     `StudioIdentity`, with the fix "Read the studio from the installed profile (B66)".
   - Exact names only: `isPlatformFamily`, `isPlatformUnit` and `isPlatformFrontDecor` are about platform items, not the
     platform studio, and stay.
   - `platform-defaults.mjs` drops `PLATFORM_STUDIO`, and the configurability test's examples use another default that
     still exists.
   - Add a test case to the guard's test for each name.

6. **Left for B86, written down so nobody moves it here.** These are the signals that tell furnidraw's page from a
   business's by the page itself, not by data. B86 replaces them when furnidraw's page carries its own entry:
   - `!businessSource` in `prepareSession` (cloud saving) and in the console line;
   - `hasBusinessScript` in analytics (`editor.ts:46`) and in the error page (`editor.ts:129`);
   - `PLATFORM_HOSTS`, `kind === 'platform'` and `platformOnly`.

## Ordered commits

1. **The `title` field.** `business-profile.ts` (`STUDIO_FIELDS`), the codec if it lists studio fields, and a profile
   test for `title`.
2. **furnidraw's profile file and its source.** `src/app/furnidraw-profile.json` and `src/app/furnidraw.ts`;
   `app/editor.ts` installs it. Add a test: the file parses with the codec and resolves with a studio, no parameters,
   collections or methods, and `knownItems` equal to `platformCatalog()`'s.
3. **Readers take the installed studio.** `audience.ts`, `editor.ts`, `language.ts`, `mount-editor.ts`, the ports,
   `design-workspace.ts`, `editor-runtime.ts`, `parameter-limits-port.ts`, `platform-mount.mjs`, `app/main.ts`,
   `scripts/marketing-site.ts`. Remove `PLATFORM_STUDIO`, `StudioIdentity`, `isPlatform` and `studioOf`.
4. **The guard.** `business-code.mjs`, `platform-defaults.mjs` and their tests.
5. **Docs.**
   - `docs/business-studios.md`: furnidraw's studio is its profile, and the `title` field.
   - The `CLAUDE.md` row "A studio profile field": add page title.
   - The plan's B66 "As built".

## Acceptance criteria

- [ ] **No identity in code.** `grep -rnw "PLATFORM_STUDIO\|isPlatform\|StudioIdentity\|studioOf" src scripts` finds
  nothing, and the guard fails on a file that adds any of them.
- [ ] **furnidraw is unchanged.**
  - With `furnidrawSource()` installed: `appStudio()` is `{ name: 'FurniDraw', title: 'FurniDraw Studio — Furniture
    Designer', supportEmail: 'support@furnidraw.com' }`.
  - `parameterLimits(activeCatalog())` refusals start "FurniDraw: ".
  - The menu title is `FurniDraw 4.16.7`; check the mounted shadow root in a node test or in the mobile Playwright script
    that covers the menu.
  - `public-surfaces.json`, golden and `editor-baseline.json` are not re-recorded.
- [ ] **A business is unchanged.** Joinery's menu title, document title ("Atelier du Bois") and support email are as
  today (`business-*` tests and `check-business-build`).
- [ ] **Fails closed.** `appStudio()` throws when the installed profile has no studio.
- [ ] **D3.** A new public wardrobe and kitchen unit save the same document as at `18e42535`: compare
  `createEditorState(catalogPort(activeCatalog()))` with furnidraw installed against `platformCatalog()`.

## Tests to run

`node --import tsx --test` on:
- `studio-settings.test.ts`, `configurability.test.ts`, `features.test.ts`, `languages.test.ts`;
- `business-*.test.ts` (the joinery, kitchen-studio and minimal ones), `business-parameter-limits*.test.ts`,
  `active-catalog.test.ts`;
- your new tests.

Then:
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`;
- `npm run build && node --import tsx scripts/check-business-build.mjs && npm run check:seo`.

Do not run the whole suite: CI does.

In the PR: each criterion with its evidence, the differences from this handoff with reasons, and what you did not
verify.
