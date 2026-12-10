-- A design saved before B37 (scripts/check-supabase-sql.cjs runs this just before 20261210120000_businesses.sql).
insert into auth.users (id, email) values ('b37b37b3-0000-4000-8000-000000000001', 'before-b37@wardrobe-test.invalid');
select set_config('request.jwt.claim.sub', 'b37b37b3-0000-4000-8000-000000000001', false);
insert into public.design_sessions (id, owner_id, document) values ('before-b37', 'b37b37b3-0000-4000-8000-000000000001',
  '{"schemaVersion":1,"id":"before-b37","name":"Saved before B37","units":"cm","wardrobes":[]}');
