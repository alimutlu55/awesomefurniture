-- The return card (docs/retention.md): what people coming back do with it. Read-only, owner-only, like the other
-- analytics views. One row per week, next step offered and whether the card offered an account: how often it was shown,
-- what the first answer was, and whether the visit then went deep (Make, Auto design, an AI image, drawings, or
-- something made) or started an account.
create view analytics.return_card with (security_invoker = true) as
with shown as (
  select id, anonymous_id, client_session_id, occurred_at, properties->>'next_step' as next_step,
    (properties->'keep_safe' = 'true'::jsonb) as keep_safe
  from public.analytics_events where event = 'return_card_shown'
), answers as (
  -- "Not now" only hides the account offer, so the card's answer is the first other one.
  select distinct on (anonymous_id, client_session_id) anonymous_id, client_session_id, properties->>'action' as action
  from public.analytics_events
  where event = 'return_card_action' and properties->>'action' is distinct from 'not_now'
  order by anonymous_id, client_session_id, occurred_at
)
select date_trunc('week', s.occurred_at) as week, s.next_step, s.keep_safe,
  count(*) as shown,
  count(*) filter (where a.action = 'next_step') as took_next_step,
  count(*) filter (where a.action = 'keep_safe') as chose_keep_safe,
  count(*) filter (where a.action = 'replaced') as started_working,
  count(*) filter (where a.action = 'dismissed') as closed,
  count(*) filter (where a.action is null) as no_answer,
  -- A tab's stage only grows, so any of its summaries that went deep counts. Read from the events, not analytics.visits:
  -- on 2026-11-29 production had none of the views of 20261125120000_retention_analytics.sql.
  count(*) filter (where exists (select 1 from public.analytics_events v
    where v.event = 'editor_session_summary' and v.client_session_id = s.client_session_id
      and v.properties->>'stage' in ('explored', 'realized'))) as went_deep,
  count(*) filter (where exists (select 1 from public.analytics_events e
    where e.event = 'account_auth_submitted' and e.client_session_id = s.client_session_id
      and e.occurred_at >= s.occurred_at and e.properties->>'outcome' in ('success', 'otp_sent'))) as started_account,
  round(100.0 * count(*) filter (where a.action = 'next_step') / nullif(count(*), 0), 1) as next_step_pct
from shown s
left join answers a on a.anonymous_id = s.anonymous_id and a.client_session_id is not distinct from s.client_session_id
group by 1, 2, 3;

-- A guest's first offer to keep their work in an account (keep_work_offer_*): by week, how often it was shown, the answer,
-- and whether the tab then started an account.
create view analytics.keep_work_offer with (security_invoker = true) as
with shown as (
  select anonymous_id, client_session_id, occurred_at from public.analytics_events where event = 'keep_work_offer_shown'
), answers as (
  select distinct on (anonymous_id, client_session_id) anonymous_id, client_session_id, properties->>'action' as action
  from public.analytics_events where event = 'keep_work_offer_action'
  order by anonymous_id, client_session_id, occurred_at
)
select date_trunc('week', s.occurred_at) as week, count(*) as shown,
  count(*) filter (where a.action = 'keep_safe') as chose_keep_safe,
  count(*) filter (where a.action = 'not_now') as not_now,
  count(*) filter (where a.action = 'dismissed') as closed,
  count(*) filter (where a.action = 'replaced') as kept_working,
  count(*) filter (where exists (select 1 from public.analytics_events e
    where e.event = 'account_auth_submitted' and e.client_session_id = s.client_session_id
      and e.occurred_at >= s.occurred_at and e.properties->>'outcome' in ('success', 'otp_sent'))) as started_account
from shown s
left join answers a on a.anonymous_id = s.anonymous_id and a.client_session_id is not distinct from s.client_session_id
group by 1;

grant select on analytics.return_card, analytics.keep_work_offer to service_role;
