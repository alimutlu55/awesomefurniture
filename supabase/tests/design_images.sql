-- Disposable integration fixtures for the AI images people order, rolled back at the end.
begin;
insert into auth.users (id, email, is_anonymous) values
  ('88888888-8888-4888-8888-888888888888', 'images@wardrobe-test.invalid', false),
  ('99999999-9999-4999-8999-999999999999', 'leaving@wardrobe-test.invalid', false);
select public.credits_grant('88888888-8888-4888-8888-888888888888', 100, 'images-test', 'Test credits');
select public.credits_grant('99999999-9999-4999-8999-999999999999', 100, 'images-test-2', 'Test credits');

-- The server keeps the images: it orders one against held credits, ends it and removes it.
set local role service_role;
do $$
declare hold uuid; image uuid := gen_random_uuid(); changed integer;
begin
  hold := (public.credits_spend('88888888-8888-4888-8888-888888888888', 'ai-image', 'ai-image:images-0001', 10, 0, 0, null, false)->>'spend_id')::uuid;
  insert into public.design_images (id, user_id, business_id, spend_id, style, status, created_at, expires_at)
    values (image, '88888888-8888-4888-8888-888888888888', 'furnidraw', hold, 'realistic', 'making', now(), now() + interval '7 days');
  update public.design_images set status = 'ready', mime_type = 'image/jpeg', expires_at = now() + interval '7 days' where id = image and status = 'making';
  get diagnostics changed = row_count;
  if changed <> 1 then raise exception 'An image being made could not be ended'; end if;
  update public.design_images set status = 'failed', failure = 'TIMEOUT' where id = image and status = 'making';
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'An image was ended twice'; end if;

  begin
    insert into public.design_images (id, user_id, business_id, spend_id, style, status, created_at, expires_at)
      values (gen_random_uuid(), '88888888-8888-4888-8888-888888888888', 'furnidraw', hold, 'realistic', 'making', now(), now() + interval '7 days');
    raise exception 'Two images were made for one payment';
  exception when unique_violation then null; end;
  begin
    update public.design_images set status = 'failed' where id = image;
    raise exception 'A failed image does not say why, and still has a kind of picture';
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
reset role;
set local role anon;
do $$ begin
  perform 1 from public.design_images;
  raise exception 'A visitor could read the images';
exception when insufficient_privilege then null; end $$;
reset role;

-- The records go with the person.
do $$
declare hold uuid;
begin
  hold := (public.credits_spend('99999999-9999-4999-8999-999999999999', 'ai-image', 'ai-image:images-0002', 10, 0, 0, null, false)->>'spend_id')::uuid;
  insert into public.design_images (id, user_id, business_id, spend_id, style, status, created_at, expires_at)
    values (gen_random_uuid(), '99999999-9999-4999-8999-999999999999', 'furnidraw', hold, 'studio', 'making', now(), now() + interval '7 days');
  delete from auth.users where id = '99999999-9999-4999-8999-999999999999';
  if exists (select 1 from public.design_images where user_id = '99999999-9999-4999-8999-999999999999') then
    raise exception 'An image outlived its owner';
  end if;
end $$;
rollback;
