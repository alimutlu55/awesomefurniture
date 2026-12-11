-- Each analytics event carries the business of the request it came from (B90, docs/analytics.md). The Worker writes it
-- from the request host's entry; the browser never sends it. Events recorded before, and a server event no request
-- business is known for (a payment settled by a webhook: orders record no business), are furnidraw's.
alter table public.analytics_events
  add column business_id text not null default 'furnidraw' references public.businesses(id);
