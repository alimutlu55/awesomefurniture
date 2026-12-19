-- The steps of a visit (analytics.visit_steps): only agreed sessions, in order. Rolled back at the end. Run on development.
begin;
set local role service_role;
insert into public.analytics_events (id, event, anonymous_id, client_session_id, occurred_at, properties) values
  ('a5e50000-0000-4000-8000-000000000001', 'usage_consent_changed', 'not-recorded', 'session-agreed', now() - interval '9 min', '{"choice":"yes","from":"banner","worked":true}'),
  ('a5e50000-0000-4000-8000-000000000002', 'furniture_piece_added', 'not-recorded', 'session-agreed', now() - interval '8 min', '{}'),
  ('a5e50000-0000-4000-8000-000000000003', 'furniture_piece_added', 'not-recorded', 'session-agreed', now() - interval '7 min', '{}'),
  ('a5e50000-0000-4000-8000-000000000004', 'make_opened', 'not-recorded', 'session-agreed', now() - interval '6 min', '{}'),
  ('a5e50000-0000-4000-8000-000000000005', 'make_opened', 'not-recorded', null, now(), '{}'),
  ('a5e50000-0000-4000-8000-000000000006', 'make_opened', 'an-older-browser', 'an-older-tab', now(), '{}');
do $$ declare v record; begin
  if (select count(*) from analytics.visit_steps where visit in ('session-agreed', 'an-older-tab') or visit is null) <> 1 then
    raise exception 'Only the agreed session is a visit';
  end if;
  select * into v from analytics.visit_steps where visit = 'session-agreed';
  if v.steps <> array['usage_consent_changed', 'furniture_piece_added', 'make_opened'] or v.last_step <> 'make_opened' then
    raise exception 'The steps are not in order: %', v.steps;
  end if;
  if not v.started_work or not v.opened_make or v.reached_result or v.duration_s <> 180 then raise exception 'What the visit reached is wrong: %', v; end if;
end $$;
reset role;
do $$ begin
  if has_table_privilege('anon', 'analytics.visit_steps', 'select') or has_table_privilege('authenticated', 'analytics.visit_steps', 'select') then
    raise exception 'A browser can read the visits';
  end if;
end $$;
select 'PASS: a visit is its agreed events in order, and nothing else is one' as result;
rollback;
