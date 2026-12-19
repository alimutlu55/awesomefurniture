-- Events no longer name a visitor, a tab, an account or a design (src/domain/analytics/analytics-events.ts): from this
-- version on they can be counted, not joined. This view is the owner's daily totals; a visit to the editor is one
-- `editor_session_started`, a marketing page seen is one `landing_viewed`.
-- The views that count browsers, follow a visit or count designs (daily_events.browsers, weekly_activation_funnel,
-- weekly_realized_designs, retention_cohorts, visits and those read from it, the make_* and return_card views) stay for
-- the events stored before this version and say nothing about newer ones.
create view analytics.daily_totals with (security_invoker = true) as
select date_trunc('day', occurred_at) as day, business_id, event, country, viewport, count(*) as times
from public.analytics_events group by 1, 2, 3, 4, 5;

grant select on analytics.daily_totals to service_role;
