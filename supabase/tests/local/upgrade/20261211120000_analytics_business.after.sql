-- The event recorded before B90 is furnidraw's; then the fixture goes (scripts/check-supabase-sql.cjs).
do $$ begin
  if (select business_id from public.analytics_events where id = 'b90b90b9-0000-4000-8000-000000000001') is distinct from 'furnidraw' then
    raise exception 'An event recorded before B90 is not furnidraw''s';
  end if;
end $$;
delete from public.analytics_events where id = 'b90b90b9-0000-4000-8000-000000000001';
select 'PASS: an analytics event recorded before B90 belongs to furnidraw' as result;
