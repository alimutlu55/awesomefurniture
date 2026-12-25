-- Which design an image was made of, so that "Your images" can show its name. Empty for older images, and not a reference:
-- the image stays when its design is deleted. The server works without this column too (supabase-image-records.ts).
alter table public.design_images add column if not exists design_id uuid;
notify pgrst, 'reload schema';
