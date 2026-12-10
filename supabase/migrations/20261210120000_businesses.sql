-- B37: the database knows each design's business (docs/multi-tenant-tasks.md, D13: businesses are isolated).
-- A business is a row in `businesses`; every design carries the `business_id` it was made under, fixed at insert. A
-- shared design is read only through open_shared_session(id, business), which returns nothing for another business's
-- design. The public app's designs are `furnidraw`'s, and its shared links ask as `furnidraw`.
-- Not yet here (B60): names, addresses, members and profiles. Following a design or a creator is not limited to one
-- business: a policy has no business to compare with yet.

-- 1. Businesses. Clients never read or write this table (no grants to anon or authenticated).
-- The id pattern must equal BUSINESS_ID_PATTERN (src/domain/business/business-host.ts); business-database.test.ts
-- reads it out of this file and compares the two.
create table public.businesses (
  id text primary key check (id ~ '^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,39}$'),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);
insert into public.businesses (id) values ('furnidraw');
alter table public.businesses enable row level security;
revoke all on public.businesses from anon, authenticated;

-- 2. Every design belongs to a business. Existing rows take `furnidraw`. The owner's list leads with the owner, so
-- today's owner-only list keeps its index and B38's owner-and-business list uses it fully; the shared read by id
-- leads with the business.
alter table public.design_sessions
  add column business_id text not null default 'furnidraw' references public.businesses(id);
drop index public.design_sessions_owner_updated;
drop index public.design_sessions_public_updated;
create index design_sessions_owner_updated on public.design_sessions(owner_id, business_id, updated_at desc, id);
create index design_sessions_public_updated on public.design_sessions(business_id, id)
  where visibility = 'public' and deleted_at is null;
-- A client may name the business on insert (B38 sends it); the update grants stay as they were, so never after.
grant insert (business_id) on public.design_sessions to authenticated;

-- 3. The trigger guards the business. It runs as the caller, who cannot read `businesses`, so it asks this helper.
-- A plpgsql body resolves names when it runs, as the caller, and anon and authenticated have no usage on `private`:
-- the helper lives in `public`, callable by the roles that write designs only. Unknown business: null.
create function public.business_status(p_business text) returns text
language sql stable security definer set search_path = '' as $$
  select b.status from public.businesses b where b.id = p_business
$$;
revoke all on function public.business_status(text) from public, anon, authenticated;
grant execute on function public.business_status(text) to authenticated, service_role;

-- Same as 20261025200000_account_merge.sql, plus the business: a design's business never changes, also inside a
-- transfer; an insert names an active business; a suspended business's designs cannot be changed (a transfer still
-- moves them, unchanged, to the account).
create or replace function private.version_session() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  business_status text;
begin
  if tg_op = 'UPDATE' and current_setting('app.session_transfer', true) = 'on'
    and current_user not in ('anon', 'authenticated') then
    if new.id is distinct from old.id or new.document is distinct from old.document
      or new.business_id is distinct from old.business_id then
      raise exception 'A transfer changes only the owner' using errcode = '42501';
    end if;
    new.revision := old.revision;
    new.created_at := old.created_at;
    new.updated_at := old.updated_at;
    return new;
  end if;
  if tg_op = 'INSERT' then
    business_status := public.business_status(new.business_id);
    if business_status is null then
      raise exception 'Unknown business %', new.business_id using errcode = '42501';
    end if;
    if business_status <> 'active' then
      raise exception 'Business % is suspended', new.business_id using errcode = '42501';
    end if;
    new.revision := 1;
    new.created_at := now();
  else
    if new.id is distinct from old.id or new.owner_id is distinct from old.owner_id
      or new.business_id is distinct from old.business_id then
      raise exception 'Session ownership, business and ID are immutable (session %, owner %)', old.id, old.owner_id
        using errcode = '42501';
    end if;
    if public.business_status(old.business_id) is distinct from 'active' then
      raise exception 'Business % is suspended: its designs cannot be changed', old.business_id using errcode = '42501';
    end if;
    new.revision := old.revision + 1;
    new.created_at := old.created_at;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function private.version_session() from public, anon, authenticated;

-- 4. A shared design is read only through its business. The table's select is owner-only.
drop policy session_read on public.design_sessions;
create policy session_read on public.design_sessions for select to anon, authenticated
  using (owner_id = (select auth.uid()));

-- The only way to read someone else's design. Another business's design, a private or a deleted one returns no row,
-- the same as an unknown id: the caller learns nothing about designs it may not open.
create function public.open_shared_session(p_id text, p_business text)
returns table (document jsonb, revision integer, updated_at timestamptz, owner_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.document, s.revision, s.updated_at, s.owner_id from public.design_sessions s
  where s.id = p_id and s.business_id = p_business and s.visibility = 'public' and s.deleted_at is null
$$;
revoke all on function public.open_shared_session(text, text) from public, anon, authenticated;
grant execute on function public.open_shared_session(text, text) to anon, authenticated;

-- Following checks for a public design without the open read. A policy resolves these names when it is created, so
-- authenticated needs execute on them but no usage on `private`, and cannot call them through the API.
create function private.session_is_public(p_id text, p_viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.design_sessions s where s.id = p_id
    and s.visibility = 'public' and s.deleted_at is null and s.owner_id <> p_viewer)
$$;
create function private.creator_has_public_session(p_creator uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.design_sessions s where s.owner_id = p_creator
    and s.visibility = 'public' and s.deleted_at is null)
$$;
revoke all on function private.session_is_public(text, uuid) from public, anon, authenticated;
revoke all on function private.creator_has_public_session(uuid) from public, anon, authenticated;
grant execute on function private.session_is_public(text, uuid) to authenticated;
grant execute on function private.creator_has_public_session(uuid) to authenticated;

drop policy follow_create on public.session_follows;
create policy follow_create on public.session_follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and private.session_is_public(session_id, (select auth.uid())));
drop policy creator_follow_create on public.creator_follows;
create policy creator_follow_create on public.creator_follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and private.creator_has_public_session(creator_id));
