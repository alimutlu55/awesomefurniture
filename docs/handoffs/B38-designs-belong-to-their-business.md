# B38 handoff: Designs belong to their business

## Context

B37 gave every saved design a `business_id`:
- it defaults to `furnidraw`;
- a trigger refuses an unknown or suspended business, or a change of business;
- `open_shared_session(id, business)` opens a public design only under its own business.

The editor does not use any of it yet:
- a save never writes `business_id`;
- the library lists all of the owner's designs;
- a shared link that fails says nothing;
- a business in the file directory is still held to B35's pilot limits, so it has no cloud saving, sharing or
  analytics.

B38 is split in two (by the orchestrator, 2026-12-11):
- **B38 (this task):** the designs belong to their business, and the pilot limits on `sharing`, `account` and
  `analytics` are lifted.
- **B90:** the server's feature checks, the request's catalog in server code, and analytics rows tagged with their
  business.

B38 runs beside B90 and **merges after B90**. Lifting the limits gives a business `/api/*` (B89 serves it with
`account`), so the server's checks must be in first. Do the lifting last, in its own commit.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: the B38, B90, B37, B89 and B61 sections, and D3 and D13.
3. `docs/business-studios.md`: "Why a design is never opened under another business", "Off until B38".
4. `docs/accounts.md` (guest handover and drafts) and `docs/retention.md` (the restore on return).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B38-designs-belong-to-their-business`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B89 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B90 runs at the same time on `claude/biz-B90-server-enforces-features`. You share
  `src/domain/features/feature-registry.ts`, `docs/business-studios.md` and the plan: only add your own lines there.
- Open your PR when your work is done, even before B90 merges. The orchestrator tells you when B90 has merged. Then merge
  `origin/feature/business-studios` (never rebase), rerun the tests for the files both touched, and post
  `Merged base <SHA>`. The PR does not merge before that.

## What must not change

- **D3: furnidraw's saved documents are byte for byte as before.** `business_id` is a column, not part of the document.
- **furnidraw.com's library, drafts, restore and sharing behave as today**, for a guest and for a signed-in person.
  `scripts/check-design-workspace.cjs` passes.
- **Existing rows stay `furnidraw`'s** (B37's default). furnidraw's library lists exactly the designs it lists today.
- **`credits` stays out of the pilot directory** until B61. So do `drawings` and `ai-images`, which require it, and the
  operator grants (`price-estimates`, `marketing-site`).

## What exists today (traced by the orchestrator at `db408cd3`, "Start B89")

- **Saving** (`src/infrastructure/supabase/project-repository.ts`).
  - The constructor is `(client, ownerId, known)` (:19-23).
  - `list()` (:28-30) filters `owner_id` and `deleted_at is null`, and orders by `updated_at desc, id`.
  - `load(id)` (:39-40) filters `id`, `owner_id` and `deleted_at`.
  - `save()` (:45-48) inserts `{ id, owner_id, document }`. It writes no `business_id`, so the default `furnidraw`
    applies. An update writes `{ document }` with a revision check.
  - `delete()` (:56-57) and `visibility()` (:62-63) use the same filters.
  - `loadPublicSession(client, id, business, known)` (:74-81) calls `open_shared_session` and, when no row comes back,
    throws "This shared session is private, removed, or unavailable." (:79).
  - The only place a repository is created is `src/app/session-bootstrap.ts:49`.
  - The generated types (`database.types.ts`) have `business_id` in `Row` (:55) and `Insert` (:68), and not in `Update`.
- **B37's database** (`supabase/migrations/20261210120000_businesses.sql`).
  - The column (:23-24) is `not null default 'furnidraw'`.
  - Indexes (:25-29): `design_sessions_owner_updated (owner_id, business_id, updated_at desc, id)` and
    `design_sessions_public_updated (business_id, id) where visibility='public' and deleted_at is null`.
  - `grant insert (business_id)` (:31).
  - The trigger `private.version_session()` (:46-87) refuses an unknown or suspended business on insert, and a change of
    business, or any change while the business is not active, on update.
  - `session_read` is owner-only (:91-93).
  - `open_shared_session` (:97-104) filters `business_id = p_business`.
  - The follow helpers `session_is_public` and `creator_has_public_session` (:108-128) do not filter by business.
- **The library.**
  - `createDesignCollection(repository, drafts, newId)` (`design-collection.ts:22`): `list()` (:37-52) merges
    `repository.list()` with the drafts.
  - `design-workspace.ts:45,90,196` wires it; `design-library.ts:26` draws it.
  - `session-bootstrap.ts:72` restores `repository.list()[0]`.
- **Browser drafts** (`browser-drafts.ts`).
  - Keys are `wardrobe:draft|active|deleted|preview:${scope}…` (:66-69, :88), with scope = the user id or `'guest'`
    (`session-bootstrap.ts:50,78`).
  - No key holds the business. Each business has its own host (B35, B89), and so its own browser origin and storage.
- **Shared links.**
  - `session-bootstrap.ts:82-109`: `?session=` calls `loadPublicSession(client, id, activeCatalog().business, known)`
    (:98).
  - On failure (:104-107) it sets `sharedSession = 'invalid'` and restores the person's own work. No message is shown:
    only `warning` reaches `mounted.notify` (`design-workspace.ts:273`).
  - Creating a link: `session-platform.ts:104-117`.
- **The pilot limits.**
  - `checkPilotAgreement` (`features-section.ts:33-66`) refuses `requiresBusinessId` features, directly or through
    `requires`, and operator grants.
  - `requiresBusinessId` is set on `credits` (:211), `sharing` (:282), `account` (:289) and `analytics` (:296).
  - `drawings` and `ai-images` require `credits`.
  - `pilot` (`scripts/business-directory.ts:97-99,143-148`) says "B38 removes this field". It stays (decision 5).
- **The page signals** (B88): `prepareSession(url, starter, link, appAgrees('account'))` (`editor.ts:70`), and
  `appAgrees('analytics')` for analytics (`editor.ts:44`, `main.ts:18`).
- **Tests:**
  - `supabase/tests/session_access.sql` (inserts with no business) and `supabase/tests/business_sessions.sql` (B37's
    isolation);
  - `automatic-session.test.ts`, `design-collection.test.ts`, `browser-drafts.test.ts`, `accounts.test.ts`,
    `design-link.test.ts`;
  - `scripts/check-design-workspace.cjs`.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **A design is saved with the installed business.**
   - The repository takes the business (`installedCatalogSource().business`, passed from `session-bootstrap.ts`, never
     read inside infrastructure).
   - The insert writes `business_id`.
   - `list()`, `load()`, `delete()` and `visibility()` also filter `business_id`, using B37's index.
   - The generated types stay as Supabase writes them.
   - A refused insert (suspended or unknown business, 42501) surfaces as the save error people see today. Add a message
     for it: "This studio is not taking new designs right now."
2. **The library and the restore list only this business's designs.** This follows from decision 1's filter.
   `session-bootstrap.ts:72` restores the newest of this business's designs.
3. **Browser drafts stay per origin.** Every business has its own host (B89), so its own storage. Keys keep their names,
   so furnidraw's existing drafts stay where they are. Write the reason in `docs/business-studios.md` in place of "browser
   drafts are kept per business".
4. **A shared link from another studio says so.**
   - A new `security definer` function, `shared_session_elsewhere(p_id text, p_business text) returns boolean`, returns
     true when a public, not deleted design with that id exists under another business. Grant it to `anon` and
     `authenticated`. It returns no business id and no document.
   - When `open_shared_session` returns nothing, the bootstrap asks it, and warns (through the existing `warning`):
     - "This design belongs to another studio. Open it from the link that studio gave you." when it is true;
     - "This shared design is private, removed, or unavailable." otherwise.
   - `sharedSession` stays `'invalid'` in both cases, so analytics and the Welcome card are unchanged.
5. **The pilot limits are lifted for `sharing`, `account` and `analytics`** (the last commit).
   - They lose `requiresBusinessId`. `credits` keeps it, and the operator grants stay refused.
   - `pilot` stays, holding only those, until B61. Change the field's comment, the refusal message ("requires
     per-business credits (B61)") and the docs accordingly.
   - The fixtures `joinery` and `kitchen-studio` agree `sharing` and `account`. `minimal` and `closed` do not, so both
     cases stay covered.
   - `check-businesses.cjs` expects cloud saving on `joinery` (a Supabase project requested, as on furnidraw) and not on
     `minimal`.
   - Analytics on a business host: its events are tagged by B90's server. After B90 merges, `joinery` agrees
     `analytics`.
6. **The follow helpers** (`session_is_public`, `creator_has_public_session`) filter by the business they are asked
   about, if their callers can pass it. If a caller cannot, say so in the PR and leave them.
7. **Docs.**
   - `docs/business-studios.md`: "Why a design is never opened under another business", "Off until B38" (what is still
     off: credits), and "Folder format" (`pilot`'s meaning).
   - `docs/accounts.md`, if the guest handover's description changes.
   - The plan's B38 "As built".

## Ordered commits

1. **Saving and listing with the business.** The repository, the bootstrap, and `automatic-session.test.ts` /
   `design-collection.test.ts` cases for two businesses.
2. **Shared links from another studio.** The migration with `shared_session_elsewhere`, the bootstrap message, and
   `supabase/tests/business_sessions.sql` extended.
3. **Follow helpers by business** (if decision 6 applies).
4. **Docs.**
5. **Lift the pilot limits on `sharing`, `account` and `analytics`.** The registry, the pilot check's message, the
   fixtures, `business-directory-build.test.ts`, `features.test.ts`, `check-businesses.cjs`, and the docs' pilot lines.
   This is last, and goes in after B90 merges.

## Acceptance criteria

- [ ] **Saved with its business.** A design saved with joinery installed carries `business_id = 'joinery'`
  (`supabase/tests/business_sessions.sql`, and a repository test that the insert sends it).
- [ ] **Its library and restore list only that business's designs.** A test with designs under two businesses.
- [ ] **Its share link opens only on its host.** Under another business, the person sees "This design belongs to
  another studio…". A missing or private one shows the other message (`supabase/tests/`, plus a bootstrap test).
- [ ] **furnidraw is unchanged.** `check-design-workspace.cjs` passes. D3: a new public design saves the same document.
  furnidraw's library lists the same designs.
- [ ] **The pilot limits.**
  - The directory build accepts `sharing`, `account` and `analytics` on a pilot record.
  - It still refuses `credits`, `drawings`, `ai-images` and the operator grants, with the new message.
  - `BUSINESSES=joinery,kitchen-studio,minimal,closed,unknown node scripts/check-businesses.cjs` passes, with
    `joinery`'s cloud saving on.

## Tests to run

`node --import tsx --test` on:
- `automatic-session.test.ts`, `design-collection.test.ts`, `browser-drafts.test.ts`, `accounts.test.ts`,
  `design-link.test.ts`, `retention.test.ts`;
- `features.test.ts`, `business-directory-build.test.ts`, `app-agrees.test.ts`, `configurability.test.ts`.

Then:
- `supabase/tests/session_access.sql` and `business_sessions.sql`, if a local database is available (say if it is
  not);
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:architecture`;
- `node scripts/check-design-workspace.cjs` and `check-businesses.cjs`.

Then run the whole `npm test` once before you open the PR, and say in the PR what it printed.
