-- Every autosave (every 2.5 s while someone edits) adds a full copy of the design to session_revisions, so the history
-- grew without end: by 2026-12-05 production held 2,931 copies for 101 designs, one design 328 of them. Nothing in the
-- app reads them back; they are a safety net. Each design now keeps its latest 20 revisions and, before those, the last
-- revision of each day (UTC) it was edited. Older copies are removed as each new one is saved.

-- Same as 20261025200000_account_merge.sql, plus the pruning after the insert.
create or replace function private.capture_session_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.revision = old.revision then return new; end if;
  if auth.uid() is null or auth.uid() <> new.owner_id then
    raise exception 'An authenticated owner is required' using errcode = '42501';
  end if;
  insert into public.session_revisions (session_id, revision, document, created_at)
    values (new.id, new.revision, new.document, new.updated_at);
  delete from public.session_revisions r
    where r.session_id = new.id and r.revision <= new.revision - 20
      and exists (select 1 from public.session_revisions later
        where later.session_id = r.session_id and later.revision > r.revision
          and (later.created_at at time zone 'UTC')::date = (r.created_at at time zone 'UTC')::date);
  return new;
end;
$$;
revoke all on function private.capture_session_revision() from public, anon, authenticated;

-- The history kept so far, trimmed the same way once.
delete from public.session_revisions r
  using (select session_id, revision, row_number() over (partition by session_id order by revision desc) as age
         from public.session_revisions) ranked
  where r.session_id = ranked.session_id and r.revision = ranked.revision and ranked.age > 20
    and exists (select 1 from public.session_revisions later
      where later.session_id = r.session_id and later.revision > r.revision
        and (later.created_at at time zone 'UTC')::date = (r.created_at at time zone 'UTC')::date);
