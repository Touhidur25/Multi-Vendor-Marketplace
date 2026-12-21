-- Public bucket: anyone can view an image by its URL. Only admins can write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'category-images',
  'category-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The admin check is the same is_admin() as everywhere else, so it needs the MFA session (aal2) too.
create policy "category-images: admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'category-images' and private.is_admin());

create policy "category-images: admin upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'category-images' and private.is_admin());

create policy "category-images: admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'category-images' and private.is_admin())
  with check (bucket_id = 'category-images' and private.is_admin());

create policy "category-images: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'category-images' and private.is_admin());