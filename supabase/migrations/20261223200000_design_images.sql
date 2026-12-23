-- The AI images people order (src/pictures/application/images/image-jobs.ts): who ordered each one, against which held
-- credits, and what became of it. The pictures themselves are files in Cloudflare R2 (src/app/design-images.ts). A row and
-- its picture are kept until `expires_at`, 7 days after the image is ready; the Worker's schedule then removes both.
create table public.design_images (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  business_id text not null references public.businesses(id),
  -- One image for each payment: its credits are kept or given back by this id.
  spend_id uuid not null unique references public.credit_spends(id) on delete cascade,
  style text not null check (style ~ '^[a-z][a-z0-9-]{1,47}$'),
  status text not null check (status in ('making', 'ready', 'failed')),
  -- Why there is no image: the server's own code, never a provider's words.
  failure text check (failure ~ '^[A-Z][A-Z_]{1,47}$'),
  mime_type text check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  created_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > created_at),
  check ((status = 'failed') = (failure is not null)),
  check ((status = 'ready') = (mime_type is not null))
);
-- A person's images, newest first; and what the schedule looks for: what never ended, and what has been kept long enough.
create index design_images_owner on public.design_images(user_id, business_id, created_at desc);
create index design_images_making on public.design_images(created_at) where status = 'making';
create index design_images_expiry on public.design_images(expires_at);

-- Only the server reads and writes it: a page asks the server, which answers with the person's own images.
alter table public.design_images enable row level security;
revoke all on public.design_images from public, anon, authenticated;
grant select, insert, update, delete on public.design_images to service_role;

-- Ends an image that is still being made and settles the credits held for it, both or neither: ready and paid for, or
-- failed (`p_failure` says why) and given back. The first ending stands: said again, this changes nothing. Credits the
-- ledger gave back in the meantime (credits_release_stale) end a late image as failed, so nobody has it for free.
-- Returns the image as it now is; no row when there is none.
create function public.design_image_end(p_image uuid, p_failure text, p_mime_type text, p_expires_at timestamptz, p_usage jsonb)
returns setof public.design_images
language plpgsql security definer set search_path = '' as $$
declare image public.design_images;
begin
  select * into image from public.design_images where id = p_image for update;
  if not found then return; end if;
  if image.status = 'making' then
    if p_failure is null then
      if public.credits_settle(image.spend_id, 'captured', p_usage)->>'status' <> 'captured' then p_failure := 'TIMEOUT'; end if;
    else
      perform public.credits_settle(image.spend_id, 'released', jsonb_build_object('reason', p_failure));
    end if;
    update public.design_images set status = case when p_failure is null then 'ready' else 'failed' end, failure = p_failure,
      mime_type = case when p_failure is null then p_mime_type end,
      expires_at = case when p_failure is null then p_expires_at else expires_at end
      where id = p_image returning * into image;
  end if;
  return next image;
end;
$$;
revoke all on function public.design_image_end(uuid, text, text, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.design_image_end(uuid, text, text, timestamptz, jsonb) to service_role;
