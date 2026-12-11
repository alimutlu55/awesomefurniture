-- An event recorded before B90 (scripts/check-supabase-sql.cjs runs this just before 20261211120000_analytics_business.sql).
insert into public.analytics_events (id, event, anonymous_id, source)
values ('b90b90b9-0000-4000-8000-000000000001', 'editor_opened', 'before-b90-visitor', 'browser');
