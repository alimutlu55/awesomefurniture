-- What Supabase provides and the migrations expect, for a plain local Postgres (scripts/check-supabase-sql.cjs).
-- Only the parts the migrations and tests use: the API roles, auth.users and auth.uid(). The hosted project stays the
-- real test (docs/supabase-setup.md).
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant anon, authenticated, service_role to postgres;
create schema auth;
create table auth.users (id uuid primary key, email text, is_anonymous boolean not null default false, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
