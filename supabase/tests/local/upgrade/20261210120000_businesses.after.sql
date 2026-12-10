-- The design saved before B37 is furnidraw's; then the fixture goes (scripts/check-supabase-sql.cjs).
do $$ begin
  if (select business_id from public.design_sessions where id = 'before-b37') is distinct from 'furnidraw' then
    raise exception 'A design saved before B37 is not furnidraw''s';
  end if;
end $$;
delete from auth.users where id = 'b37b37b3-0000-4000-8000-000000000001';
do $$ begin
  if exists (select 1 from public.design_sessions where id = 'before-b37') then raise exception 'Upgrade fixture left behind'; end if;
end $$;
select 'PASS: a design saved before B37 belongs to furnidraw' as result;
