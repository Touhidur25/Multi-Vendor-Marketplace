-- Public bucket (spec: product-images, public read). Sellers write only inside their own store's folder.
-- File path: <store-id>/<random>.jpg  (the same folder rule as store assets)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "product-images: owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and private.owns_store_folder(name));

create policy "product-images: owner upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and private.owns_store_folder(name));

create policy "product-images: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and private.owns_store_folder(name));

create policy "product-images: admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and private.is_admin());

create policy "product-images: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and private.is_admin());