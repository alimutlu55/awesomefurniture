-- Disposable integration fixtures for the AI images people order, rolled back at the end.
begin;
insert into auth.users (id, email, is_anonymous) values
  ('88888888-8888-4888-8888-888888888888', 'images@wardrobe-test.invalid', false),
  ('99999999-9999-4999-8999-999999999999', 'leaving@wardrobe-test.invalid', false);
select public.credits_grant('88888888-8888-4888-8888-888888888888', 100, 'images-test', 'Test credits');
select public.credits_grant('99999999-9999-4999-8999-999999999999', 100, 'images-test-2', 'Test credits');

-- An image with its held credits, as the server orders one.
create function pg_temp.order_image(p_user uuid, p_key text) returns uuid language plpgsql as $$
declare image uuid := gen_random_uuid(); hold uuid;
begin
  hold := (public.credits_spend(p_user, 'ai-image', 'ai-image:' || p_key, 10, 0, 0, null, false)->>'spend_id')::uuid;
  insert into public.design_images (id, user_id, business_id, spend_id, style, status, created_at, expires_at)
    values (image, p_user, 'furnidraw', hold, 'realistic', 'making', now(), now() + interval '7 days');
  return image;
end $$;
-- How an image and its credits are: the two words that must always go together.
create function pg_temp.how(p_image uuid) returns text language sql security definer as $$
  select i.status || ' ' || s.status || coalesce(' ' || i.failure, '') from public.design_images i join public.credit_spends s on s.id = i.spend_id where i.id = p_image
$$;
create function pg_temp.balance(p_user uuid) returns integer language sql security definer as $$ select balance from public.credit_accounts where user_id = p_user $$;
create function pg_temp.noted(p_image uuid) returns jsonb language sql security definer as $$
  select s.metadata from public.design_images i join public.credit_spends s on s.id = i.spend_id where i.id = p_image
$$;

-- The server ends an image and settles its credits in one step: ready and paid for, or failed and given back, once.
set local role service_role;
do $$
declare buyer constant uuid := '88888888-8888-4888-8888-888888888888'; image uuid; hold uuid; ended public.design_images; until timestamptz := now() + interval '7 days 1 minute';
begin
  image := pg_temp.order_image(buyer, 'images-0001');
  if pg_temp.balance(buyer) <> 90 then raise exception 'The credits were not held'; end if;
  select * into ended from public.design_image_end(image, null, 'image/jpeg', until, '{"total_input_tokens":7}');
  if ended.status <> 'ready' or ended.mime_type <> 'image/jpeg' or ended.expires_at <> until or pg_temp.how(image) <> 'ready captured' then raise exception 'Ready is %', pg_temp.how(image); end if;
  if pg_temp.noted(image)->>'total_input_tokens' is distinct from '7' then raise exception 'What the image took was not noted'; end if;
  -- What was noted first stands, however often it is said again.
  select * into ended from public.design_image_end(image, 'TIMEOUT', null, null, '{}');
  if ended.status <> 'ready' or pg_temp.how(image) <> 'ready captured' or pg_temp.balance(buyer) <> 90 then raise exception 'A ready image was ended again: %', pg_temp.how(image); end if;

  -- Whoever ends an image has its row to themselves, so of two at the same moment the second sees what the first did.
  if (select xmax::text from public.design_images where id = image) = '0' then raise exception 'An image is ended without locking its row'; end if;

  image := pg_temp.order_image(buyer, 'images-0002');
  perform public.design_image_end(image, 'PROVIDER_ERROR', null, null, '{}');
  perform public.design_image_end(image, 'TIMEOUT', null, null, '{}');
  perform public.design_image_end(image, null, 'image/jpeg', until, '{}');
  if pg_temp.how(image) <> 'failed released PROVIDER_ERROR' or pg_temp.balance(buyer) <> 90 then raise exception 'Failed is %, balance %', pg_temp.how(image), pg_temp.balance(buyer); end if;

  -- Credits the ledger gave back in the meantime: nobody has that image for free.
  image := pg_temp.order_image(buyer, 'images-0003');
  perform public.credits_settle((select spend_id from public.design_images where id = image), 'released', '{"reason":"stale"}');
  select * into ended from public.design_image_end(image, null, 'image/jpeg', until, '{}');
  if ended.status <> 'failed' or ended.mime_type is not null or pg_temp.how(image) <> 'failed released TIMEOUT' or pg_temp.balance(buyer) <> 90 then raise exception 'Late is %', pg_temp.how(image); end if;

  if exists (select 1 from public.design_image_end(gen_random_uuid(), 'TIMEOUT', null, null, '{}')) then raise exception 'An image nobody ordered was ended'; end if;

  hold := ended.spend_id;
  begin
    insert into public.design_images (id, user_id, business_id, spend_id, style, status, created_at, expires_at)
      values (gen_random_uuid(), '88888888-8888-4888-8888-888888888888', 'furnidraw', hold, 'realistic', 'making', now(), now() + interval '7 days');
    raise exception 'Two images were made for one payment';
  exception when unique_violation then null; end;
  begin
    update public.design_images set failure = null where id = image;
    raise exception 'A failed image does not say why';
  exception when check_violation then null; end;
  begin
    update public.design_images set business_id = 'nobodys' where id = image;
    raise exception 'An image belongs to a business that does not exist';
  exception when foreign_key_violation then null; end;
end $$;
reset role;

-- No page reads or writes the table, not even a person's own images: they ask the server.
select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888888', true);
set local role authenticated;
do $$ begin
  perform 1 from public.design_images;
  raise exception 'A browser could read the images';
exception when insufficient_privilege then null; end $$;
do $$ begin
  delete from public.design_images;
  raise exception 'A browser could remove images';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.design_image_end(gen_random_uuid(), 'TIMEOUT', null, null, '{}');
  raise exception 'A browser could end an image and settle its credits';
exception when insufficient_privilege then null; end $$;
reset role;
set local role anon;
do $$ begin
  perform 1 from public.design_images;
  raise exception 'A visitor could read the images';
exception when insufficient_privilege then null; end $$;
reset role;

-- The records go with the person.
do $$
begin
  perform pg_temp.order_image('99999999-9999-4999-8999-999999999999', 'images-0004');
  delete from auth.users where id = '99999999-9999-4999-8999-999999999999';
  if exists (select 1 from public.design_images where user_id = '99999999-9999-4999-8999-999999999999') then
    raise exception 'An image outlived its owner';
  end if;
end $$;
rollback;
