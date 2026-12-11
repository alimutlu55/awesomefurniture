-- Disposable integration fixtures for each design's business (B37, B38), rolled back at the end. Run on development.
begin;
insert into public.businesses (id) values ('b-one'), ('b-two');
insert into public.businesses (id, status) values ('b-closed', 'suspended');
insert into auth.users (id, email, is_anonymous) values
  ('88888888-8888-4888-8888-888888888888', 'maker@wardrobe-test.invalid', false),
  ('99999999-9999-4999-8999-999999999999', 'visitor@wardrobe-test.invalid', false),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, true);

-- The maker saves a design as the public app does (no business named) and one for b-one and b-two.
select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888888', true);
set local role authenticated;
insert into public.design_sessions (id, owner_id, document) values
  ('business-public', '88888888-8888-4888-8888-888888888888',
   '{"schemaVersion":1,"id":"business-public","name":"Public app design","units":"cm","wardrobes":[]}'),
  ('business-private', '88888888-8888-4888-8888-888888888888',
   '{"schemaVersion":1,"id":"business-private","name":"Private design","units":"cm","wardrobes":[]}'),
  ('business-deleted', '88888888-8888-4888-8888-888888888888',
   '{"schemaVersion":1,"id":"business-deleted","name":"Deleted design","units":"cm","wardrobes":[]}');
insert into public.design_sessions (id, owner_id, business_id, document) values
  ('business-one', '88888888-8888-4888-8888-888888888888', 'b-one',
   '{"schemaVersion":1,"id":"business-one","name":"b-one design","units":"cm","wardrobes":[]}'),
  ('business-two', '88888888-8888-4888-8888-888888888888', 'b-two',
   '{"schemaVersion":1,"id":"business-two","name":"b-two design","units":"cm","wardrobes":[]}');
update public.design_sessions set visibility = 'public' where id in ('business-public', 'business-one', 'business-deleted');
update public.design_sessions set deleted_at = now() where id = 'business-deleted';
do $$ begin
  if (select business_id from public.design_sessions where id = 'business-public') <> 'furnidraw' then
    raise exception 'A design saved with no business is not furnidraw''s';
  end if;
  if (select business_id from public.design_sessions where id = 'business-one') <> 'b-one' then
    raise exception 'A design did not keep the business it was saved with';
  end if;
  begin
    insert into public.design_sessions (id, owner_id, business_id, document) values
      ('business-nowhere', '88888888-8888-4888-8888-888888888888', 'nowhere',
       '{"schemaVersion":1,"id":"business-nowhere","name":"Nowhere","units":"cm","wardrobes":[]}');
    raise exception 'A design was saved for an unknown business';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.design_sessions (id, owner_id, business_id, document) values
      ('business-closed', '88888888-8888-4888-8888-888888888888', 'b-closed',
       '{"schemaVersion":1,"id":"business-closed","name":"Closed","units":"cm","wardrobes":[]}');
    raise exception 'A design was saved for a suspended business';
  exception when insufficient_privilege then null; end;
  -- The update grant has no business_id: the client cannot name the column.
  begin
    update public.design_sessions set business_id = 'b-one' where id = 'business-public';
    raise exception 'A client changed a design''s business';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.businesses;
    raise exception 'A client can read businesses';
  exception when insufficient_privilege then null; end;
  -- The owner still reads their own designs directly.
  if (select count(*) from public.design_sessions where id like 'business-%') <> 5 then
    raise exception 'The owner does not see their own designs';
  end if;
  -- B38: the library lists the owner's designs under one business, as the repository asks.
  if (select array_agg(id order by id) from public.design_sessions where owner_id = '88888888-8888-4888-8888-888888888888'
      and business_id = 'b-one' and deleted_at is null) <> array['business-one'] then
    raise exception 'b-one''s library lists another business''s designs';
  end if;
  if (select array_agg(id order by id) from public.design_sessions where owner_id = '88888888-8888-4888-8888-888888888888'
      and business_id = 'furnidraw' and deleted_at is null) <> array['business-private', 'business-public'] then
    raise exception 'furnidraw''s library does not list exactly its own designs';
  end if;
end $$;
reset role;

-- As the table's owner, past the grants, the trigger refuses a changed business, inside a transfer too.
do $$ begin
  begin
    update public.design_sessions set business_id = 'b-one' where id = 'business-public';
    raise exception 'The table owner moved a design to another business';
  exception when insufficient_privilege then null; end;
  perform set_config('app.session_transfer', 'on', true);
  begin
    update public.design_sessions set business_id = 'b-one' where id = 'business-public';
    raise exception 'A transfer moved a design to another business';
  exception when insufficient_privilege then null; end;
  perform set_config('app.session_transfer', 'off', true);
end $$;

-- A suspended business's designs cannot be changed.
update public.businesses set status = 'suspended' where id = 'b-two';
select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888888', true);
set local role authenticated;
do $$ begin
  begin
    update public.design_sessions set document = document || '{"name":"Changed while suspended"}' where id = 'business-two';
    raise exception 'A suspended business''s design was changed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- A shared design opens only under its own business, for a visitor and for anon; nobody reads it directly.
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999999', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.open_shared_session('business-public', 'furnidraw')) <> 1 then
    raise exception 'Another account cannot open a shared furnidraw design';
  end if;
  if (select owner_id from public.open_shared_session('business-public', 'furnidraw')) <> '88888888-8888-4888-8888-888888888888' then
    raise exception 'The shared read does not name the owner';
  end if;
  if exists (select 1 from public.open_shared_session('business-public', 'b-one')) then
    raise exception 'A furnidraw design opened under b-one';
  end if;
  if exists (select 1 from public.open_shared_session('business-one', 'furnidraw')) then
    raise exception 'A b-one design opened under furnidraw';
  end if;
  if (select count(*) from public.open_shared_session('business-one', 'b-one')) <> 1 then
    raise exception 'A shared b-one design does not open under b-one';
  end if;
  if exists (select 1 from public.open_shared_session('business-private', 'furnidraw'))
    or exists (select 1 from public.open_shared_session('business-deleted', 'furnidraw'))
    or exists (select 1 from public.open_shared_session('business-nowhere', 'furnidraw')) then
    raise exception 'A private, deleted or unknown design opened';
  end if;
  if exists (select 1 from public.design_sessions) then
    raise exception 'Another account reads designs directly';
  end if;
  -- B38: a link that does not open says whether it is another studio's public design, and nothing more.
  if not public.shared_session_elsewhere('business-one', 'furnidraw') then
    raise exception 'A shared b-one design is not reported as another studio''s under furnidraw';
  end if;
  if not public.shared_session_elsewhere('business-public', 'b-one') then
    raise exception 'A shared furnidraw design is not reported as another studio''s under b-one';
  end if;
  if public.shared_session_elsewhere('business-one', 'b-one') or public.shared_session_elsewhere('business-public', 'furnidraw') then
    raise exception 'A design is reported as another studio''s under its own business';
  end if;
  if public.shared_session_elsewhere('business-two', 'furnidraw') or public.shared_session_elsewhere('business-private', 'b-one')
    or public.shared_session_elsewhere('business-deleted', 'b-one') or public.shared_session_elsewhere('business-nowhere', 'b-one') then
    raise exception 'A private, deleted or unknown design is reported as another studio''s';
  end if;
end $$;
-- Following a public design and its creator still works; following a private one does not.
insert into public.session_follows (follower_id, session_id) values ('99999999-9999-4999-8999-999999999999', 'business-public');
insert into public.creator_follows (follower_id, creator_id) values
  ('99999999-9999-4999-8999-999999999999', '88888888-8888-4888-8888-888888888888');
do $$ begin
  begin
    insert into public.session_follows (follower_id, session_id) values ('99999999-9999-4999-8999-999999999999', 'business-private');
    raise exception 'A private design was followable';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.session_follows (follower_id, session_id) values ('99999999-9999-4999-8999-999999999999', 'business-deleted');
    raise exception 'A deleted design was followable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$ begin
  if (select count(*) from public.open_shared_session('business-public', 'furnidraw')) <> 1 then
    raise exception 'anon cannot open a shared furnidraw design';
  end if;
  if exists (select 1 from public.open_shared_session('business-one', 'furnidraw')) then
    raise exception 'anon opened a b-one design under furnidraw';
  end if;
  if exists (select 1 from public.design_sessions) then raise exception 'anon reads designs directly'; end if;
  if not public.shared_session_elsewhere('business-one', 'furnidraw') then
    raise exception 'anon is not told a b-one link is another studio''s';
  end if;
end $$;
reset role;

-- account_merge moves a guest's b-one design to the account, and it stays b-one's.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
set local role authenticated;
insert into public.design_sessions (id, owner_id, business_id, document) values
  ('business-guest', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'b-one',
   '{"schemaVersion":1,"id":"business-guest","name":"Guest b-one design","units":"cm","wardrobes":[]}');
reset role;
do $$ begin
  perform public.account_merge('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '99999999-9999-4999-8999-999999999999');
  if (select owner_id from public.design_sessions where id = 'business-guest') <> '99999999-9999-4999-8999-999999999999' then
    raise exception 'The guest''s design did not move';
  end if;
  if (select business_id from public.design_sessions where id = 'business-guest') <> 'b-one' then
    raise exception 'account_merge changed a design''s business';
  end if;
end $$;
rollback;
select 'PASS: businesses, each design''s business, the shared read by business, another studio''s link, following and account merge' as result;
