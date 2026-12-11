-- Each analytics event's business (B90): its default and its foreign key. Rolled back at the end. Run on development.
begin;
insert into public.businesses (id) values ('b-analytics');
set local role service_role;
-- The Worker writes a server event with no request business (a webhook's payment) without the column, and a request's
-- event with its entry's id.
insert into public.analytics_events (id, event, anonymous_id, source) values
  ('b90b90b9-0000-4000-8000-0000000000a1', 'payment_settled', 'server-side', 'server');
insert into public.analytics_events (id, event, anonymous_id, source, business_id) values
  ('b90b90b9-0000-4000-8000-0000000000a2', 'editor_opened', 'visitor-of-a-business', 'browser', 'b-analytics');
do $$ begin
  if (select business_id from public.analytics_events where id = 'b90b90b9-0000-4000-8000-0000000000a1') <> 'furnidraw' then
    raise exception 'An event written without a business is not furnidraw''s';
  end if;
  if (select business_id from public.analytics_events where id = 'b90b90b9-0000-4000-8000-0000000000a2') <> 'b-analytics' then
    raise exception 'An event did not keep the business it was written with';
  end if;
  begin
    insert into public.analytics_events (id, event, anonymous_id, source, business_id) values
      ('b90b90b9-0000-4000-8000-0000000000a3', 'editor_opened', 'visitor-of-nowhere', 'browser', 'nowhere');
    raise exception 'An event was written for an unknown business';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.analytics_events (id, event, anonymous_id, source, business_id) values
      ('b90b90b9-0000-4000-8000-0000000000a4', 'editor_opened', 'visitor-of-null', 'browser', null);
    raise exception 'An event was written with no business';
  exception when not_null_violation then null; end;
end $$;
select 'PASS: analytics events default to furnidraw and name only a known business' as result;
rollback;
