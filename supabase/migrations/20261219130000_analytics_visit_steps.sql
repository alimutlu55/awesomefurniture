-- The steps of a visit, for the people who agreed to it (src/application/analytics/usage-consent.ts): their events share
-- a random session id in client_session_id. Events that name a browser in anonymous_id are older and left out: their tab
-- ids were kept without asking.

-- One row a visit: what it reached, its steps in order (a step repeated at once is named once) and where it stopped. A
-- session begins when the person accepts; `worked` on that event says they had already changed the design.
create view analytics.visit_steps with (security_invoker = true) as
with events as (
  select *, lag(event) over (partition by business_id, client_session_id order by occurred_at, received_at, id) as previous
  from public.analytics_events
  where source = 'browser' and anonymous_id = 'not-recorded' and client_session_id is not null
)
select client_session_id as visit, business_id, min(occurred_at) as started_at, max(occurred_at) as last_seen_at,
  extract(epoch from max(occurred_at) - min(occurred_at))::int as duration_s,
  min(country) as country, min(viewport) as viewport, min(entry_source) as entry_source,
  bool_or(event = 'design_first_work_committed'
    or (event = 'usage_consent_changed' and properties->>'worked' = 'true')) as started_work,
  bool_or(event = 'make_opened') as opened_make,
  bool_or(event in ('make_export_saved', 'drawings_pdf_exported', 'ai_image_generation_completed', 'design_shared')
    or (event = 'drawings_opened' and properties->>'ready_for_manufacture' = 'true')) as reached_result,
  array_agg(event order by occurred_at, received_at, id) filter (where event is distinct from previous) as steps,
  (array_agg(event order by occurred_at desc, received_at desc, id desc))[1] as last_step
from events group by client_session_id, business_id;

-- How the banner is answered, a day; shown and neither accepted nor rejected was left unanswered.
create view analytics.usage_consent with (security_invoker = true) as
select date_trunc('day', occurred_at) as day, business_id,
  count(*) filter (where event = 'usage_consent_shown') as shown,
  count(*) filter (where event = 'usage_consent_changed' and properties->>'choice' = 'yes') as accepted,
  count(*) filter (where event = 'usage_consent_changed' and properties->>'choice' = 'no' and properties->>'from' = 'banner') as rejected,
  count(*) filter (where event = 'usage_consent_changed' and properties->>'choice' = 'no' and properties->>'from' = 'menu') as turned_off
from public.analytics_events where event in ('usage_consent_shown', 'usage_consent_changed') group by 1, 2;

grant select on analytics.visit_steps, analytics.usage_consent to service_role;
