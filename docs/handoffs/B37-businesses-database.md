# B37 handoff: the database knows each design's business

## Context in three sentences

Saved designs live in `public.design_sessions` (Supabase), and nothing there says which business a design belongs to:
any public design can be read by anyone, on any studio's address. B37 adds a `businesses` table and a `business_id` on
every design, fixed when the design is made, and makes a shared design readable only through one function that names
the business asking. The public app keeps working as today: its designs are `furnidraw`'s, and its shared links ask as
`furnidraw`.

### Background reading

1. `CLAUDE.md`, then `docs/supabase-architecture.md` and `docs/accounts.md` (account merge).
2. `docs/multi-tenant-tasks.md`: decision D13 (every business is isolated), rule 2 (the public app stays the same), the
   B37 and B38 sections.
3. `supabase/migrations/20261014233253_design_sessions.sql` (table, policies, grants, triggers) and
   `20261025200000_account_merge.sql` (the current `private.version_session()` and `account_merge`).
4. `supabase/tests/session_access.sql`, `account_merge.sql`.
5. `src/infrastructure/supabase/project-repository.ts`, `database.types.ts`, `src/app/session-bootstrap.ts:90–105`.

## Branch

`claude/biz-B37-businesses-db`, from `feature/business-studios` (base check: `git merge-base --is-ancestor b8bab30c HEAD`).

B37 runs **beside B23** (the plan's "Parallel pairs": B37 with any task). B23 touches no file under `supabase/` and none
of the files below except possibly `CLAUDE.md` and `docs/business-studios.md`: there, only add your own lines.

## Scope and compatibility

- **Database only, plus the one client read that must follow it.** Saving a business's id from the installed catalog,
  the library per business, browser drafts per business and the "belongs to another studio" message are **B38**.
- **Rule 2:** the public app behaves exactly as today. Its saves send no `business_id` and get `furnidraw`; its shared
  links open as before (through the new function, asking as `furnidraw`).
- No change to `wardrobe-planner.js`, `editor.html`, `editor.css`, goldens or baseline hashes.
- Applying the migration to development and production is the owner's human step; you do not touch any remote
  database. You prove it on a local Postgres (decision 6).

## What exists today (verified at `b8bab30c`)

- `design_sessions` (`20261014233253_design_sessions.sql:5–30`): `id`, `owner_id`, `document`, generated `name` and
  `schema_version`, `visibility` (`private`/`public`), `revision`, dates, `deleted_at`. Indexes
  `design_sessions_owner_updated` and `design_sessions_public_updated` (lines 28–30).
- Policies (lines 60–82): `session_read` lets `anon` and `authenticated` select a row they own **or any public,
  undeleted row**. `follow_create` and `creator_follow_create` check, in an `exists (select … from design_sessions …
  visibility = 'public')` subquery, that the followed design or creator has a public design. That subquery runs under
  the caller's RLS, so it relies on `session_read`'s public branch.
- Grants (lines 84–93): `insert (id, owner_id, document)`, `update (document, visibility, deleted_at)` to
  `authenticated`.
- `private.version_session()` was replaced by `account_merge.sql:13–40`: owner change only inside `account_merge`
  (`app.session_transfer`), otherwise id and owner are immutable. `account_merge` (lines 75–79) moves a guest's designs
  by `update … set owner_id`.
- `analytics.design_portfolio_stats` (`20261108120000_analytics.sql:119`) selects `s.*`; a view expands `*` when it is
  created, so a new column does not change it.
- Client reads: `SupabaseProjectRepository` (`project-repository.ts`) selects by `owner_id` (list, load, save, delete,
  visibility); `loadPublicSession(client, id, known)` (line 70) selects `.eq('visibility', 'public')` directly, called
  once, by `src/app/session-bootstrap.ts:95`, which has `activeCatalog()` in reach (line 38).
- The installed catalog's business: `CatalogSource.business` (`domain/catalog/active-catalog.ts:10`); on the public app
  `app/editor.ts:56` installs `PUBLIC_BUSINESS` (`'furnidraw'`, `domain/catalog/platform-catalog.ts:4`). The resolved
  catalog carries it too (`resolve-catalog.ts:24`).
- Business ids: `BUSINESS_ID_PATTERN` = `^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,39}$`
  (`domain/business/business-host.ts:19`); `furnidraw` is reserved there as a host label, not as an id.
- SQL tests are not run by CI; `docs/supabase-setup.md:26` runs them against the linked development project.

### Baseline run by the orchestrator at `b8bab30c`

On a local Postgres 16 (`/usr/lib/postgresql/16/bin`, `initdb` run as `nobody` because it refuses root), with this stub
for what Supabase provides, every migration in `supabase/migrations/` applies in file order and `session_access.sql`,
`account_merge.sql` and `credits_ledger.sql` all pass:

```sql
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant anon, authenticated, service_role to postgres;
create schema auth;
create table auth.users (id uuid primary key, email text, is_anonymous boolean not null default false, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
```

## Decisions

### 1. `businesses`

```sql
create table public.businesses (
  id text primary key check (id ~ '^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,39}$'),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);
insert into public.businesses (id) values ('furnidraw');
```

Row-level security on, no grants to `anon` or `authenticated`: clients never read or write it (B60 adds names,
addresses, members and profiles). The pattern is the domain's `BUSINESS_ID_PATTERN`; say in a comment that the two
must match, and add a test that reads the pattern out of the migration and compares it with the domain's (one rule,
checked, not two silent copies).

### 2. `business_id` on every design

- `alter table public.design_sessions add column business_id text not null default 'furnidraw' references
  public.businesses(id)`. Existing rows take `furnidraw`.
- Indexes: replace `design_sessions_owner_updated` with `(owner_id, business_id, updated_at desc, id)` (corrected in
  review: business first left today's owner-only list without an index) and `design_sessions_public_updated` with `(business_id, id) where visibility = 'public' and deleted_at is
  null` (the shared read is by id within a business).
- Grant `insert (id, owner_id, business_id, document)` to `authenticated`, so B38 can send the business. `update`
  grants stay as they are: a client can never set `business_id` after insert.

### 3. One trigger guards the business

Extend `private.version_session()` (`create or replace`, keeping every line of the `account_merge.sql` version):
- on insert, refuse a `business_id` that is not in `businesses`, or whose status is `suspended`
  (`errcode = '42501'`, message names the business);
- on update, refuse a changed `business_id` (with the id and owner, "Session ownership, business and ID are
  immutable"), **also inside a transfer** (the transfer branch refuses a changed `business_id` as it refuses a changed
  document);
- on update outside a transfer, refuse when the design's business is suspended: a suspended business's designs cannot
  be changed.

The foreign key already refuses an unknown id; the trigger gives the readable message and the status check. Keep it
in one function: no second trigger on the same table for the same rule.

### 4. A shared design is read only through its business

- `session_read` becomes owner-only: `using (owner_id = (select auth.uid()))`. The public branch goes.
- A new function, the only way to read someone else's design:

  ```sql
  create function public.open_shared_session(p_id text, p_business text)
  returns table (document jsonb, revision integer, updated_at timestamptz, owner_id uuid)
  language sql stable security definer set search_path = '' as $$
    select s.document, s.revision, s.updated_at, s.owner_id from public.design_sessions s
    where s.id = p_id and s.business_id = p_business and s.visibility = 'public' and s.deleted_at is null
  $$;
  revoke all on function public.open_shared_session(text, text) from public;
  grant execute on function public.open_shared_session(text, text) to anon, authenticated;
  ```

  A design of another business, a private one or a deleted one returns no row, the same as an unknown id: the caller
  learns nothing about designs it may not open.
- The two follow policies keep working without the public read: replace their `exists (… design_sessions …)` subqueries
  with `security definer` helpers (for example `private.session_is_public(p_id)` and
  `private.creator_has_public_session(p_creator)`, `stable`, `set search_path = ''`). Check that a policy may call them
  under `authenticated` with `private` revoked from that role; if it cannot, put them in `public`, revoke them from
  `public` and `anon`, and grant `execute` to `authenticated` only. Following stays within the business is **not** in
  scope (no business context in a policy yet): say so in the migration's comment and in the PR.

### 5. The client's shared read

- `loadPublicSession(client, id, business, known)` in `project-repository.ts` calls
  `client.rpc('open_shared_session', { p_id: id, p_business: business })` and keeps its error text and return shape
  (`{ ...record, ownerId }`).
- `session-bootstrap.ts:95` passes the installed catalog's business (`activeCatalog().business` or the source's;
  `src/app` may read the installed catalog). On the public app that is `furnidraw`: shared links open as before.
- `database.types.ts`: add `businesses`, `design_sessions.business_id` (Row, Insert optional, no Update), and the
  function under `Functions`. Write them by hand in the file's existing shape (no generator runs here), and say so in
  the PR.
- Nothing else in `src/` changes. `SupabaseProjectRepository` still saves without `business_id` (B38).

### 6. SQL tests run locally

- Commit the stub above as `supabase/tests/local/supabase-stub.sql` and a runner `scripts/check-supabase-sql.cjs`:
  it makes a throwaway cluster in a temporary directory (`initdb -A trust`; as root, run the Postgres binaries through
  `runuser -u nobody`, and make the directory reachable), starts it on a Unix socket with no TCP listener, applies the
  stub and every migration in file order, runs each `supabase/tests/*.sql` with `ON_ERROR_STOP`, prints one line per
  file, stops the server and removes the directory, also on failure. It finds the binaries with `pg_config --bindir`
  or `/usr/lib/postgresql/*/bin`, and exits with a clear message (code 2) when there are none. Add
  `"check:supabase-sql"` to `package.json`; it is **not** part of `npm run check` (CI has no Postgres server).
- `docs/supabase-setup.md`: one paragraph on running it, and that the development project stays the real test.

### 7. Tests

`supabase/tests/business_sessions.sql` (new, same style as `session_access.sql`: one transaction, rolled back):
- a design inserted with no `business_id` is `furnidraw`'s;
- inserting with `business_id = 'nowhere'` fails; with a suspended business fails;
- an owner cannot change `business_id` (update grant refuses the column; as the table owner, the trigger refuses it);
- `account_merge` moves a design of business `b-one` to the account and it stays `b-one`;
- `open_shared_session(id, 'furnidraw')` returns a public `furnidraw` design to `anon` and to another user;
  `open_shared_session(id, 'b-one')` returns nothing for it; a private or deleted design returns nothing;
- `anon` and a non-owner selecting `design_sessions` directly see no row of a public design (the open read is gone);
  the owner still sees their own;
- following another person's public design and its creator still works; following a private design fails.

`session_access.sql` and `account_merge.sql` stay green unchanged (neither reads another person's public design
directly today), or say why a line had to change.

## Work, in ordered commits

1. `Local SQL test runner`: the stub, `scripts/check-supabase-sql.cjs`, the npm script, the docs paragraph. Run it on
   the unchanged migrations: three files pass (the orchestrator's baseline).
2. `B37: businesses and each design's business`: the migration (`supabase/migrations/20261210<hhmmss>_businesses.sql`),
   decisions 1–4, `business_sessions.sql`, the `session_access.sql` change, the pattern test.
3. `B37: a shared design opens through its business`: decision 5 (repository, bootstrap, types) and its unit test (a
   fake client records the `rpc` call and its arguments; `design-link.test.ts` / `automatic-session.test.ts` stay
   green).
4. `B37: docs`: `docs/supabase-architecture.md` (the table, the column, the function, the owner-only read),
   `docs/business-studios.md` (what the database knows now; B38 next), `CLAUDE.md` only if a row of "Where a change
   goes" changes.

## Acceptance criteria

- [ ] `npm run check:supabase-sql` applies every migration on a fresh local cluster and passes `session_access.sql`,
      `account_merge.sql`, `credits_ledger.sql` and `business_sessions.sql` (paste its output).
- [ ] Existing designs get `furnidraw`: in the local run, a design inserted before the B37 migration is applied
      (apply the earlier migrations, insert, then apply B37) reads `business_id = 'furnidraw'`.
- [ ] A design of one business is not returned for another through `open_shared_session`, shared or not; `anon`
      reads no public design directly.
- [ ] A design cannot move between businesses, inside or outside `account_merge`; `account_merge` keeps each design's
      business.
- [ ] Unknown and suspended businesses are refused on insert; a suspended business's design cannot be updated.
- [ ] The public app: a shared link (`#session=<id>` flow in `session-bootstrap.ts`) calls `open_shared_session` with
      `furnidraw`; `design-link.test.ts`, `automatic-session.test.ts`, `supabase-design-list.test.ts`,
      `supabase-config.test.ts` pass; no golden or hash changes.
- [ ] The business id pattern in the migration equals `BUSINESS_ID_PATTERN` (test).

## Tests to run and what to report

- `npm run check:supabase-sql` (output in the PR).
- `node --import tsx --test tests/architecture/design-link.test.ts tests/architecture/automatic-session.test.ts
  tests/architecture/supabase-design-list.test.ts tests/architecture/supabase-config.test.ts` and the new test files.
- `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Report as not verified: the migration on the real development and production projects (the owner's human step:
  apply to development, run the SQL tests there with `npx supabase db query --linked --file …`, then production), and
  anything the local stub cannot show (Supabase's real `auth` schema, PostgREST's handling of the `rpc` call).
