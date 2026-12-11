-- B38: a shared link opened under another business says so (docs/multi-tenant-tasks.md, D13: businesses are isolated).
-- open_shared_session(id, business) returns nothing for another business's design, the same as for a private, removed or
-- unknown one. When it does, the app asks this: true when a public, not deleted design with that id exists under
-- another business. It returns no business id and no document, so the caller learns only that the link is another
-- studio's, and opens nothing.
create function public.shared_session_elsewhere(p_id text, p_business text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.design_sessions s
    where s.id = p_id and s.business_id <> p_business and s.visibility = 'public' and s.deleted_at is null)
$$;
revoke all on function public.shared_session_elsewhere(text, text) from public, anon, authenticated;
grant execute on function public.shared_session_elsewhere(text, text) to anon, authenticated;
