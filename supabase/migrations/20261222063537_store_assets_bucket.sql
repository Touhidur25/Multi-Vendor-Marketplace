-- Public bucket: anyone can view a logo or banner by its URL.
-- Sellers can write only inside a folder named after their own store's id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'store-public-assets',
  'store-public-assets',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- First folder of the file path must be a uuid, and that store must belong to the caller.
-- CASE guarantees the uuid cast only runs on a real uuid.
create or replace function private.owns_store_folder(_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (storage.foldername(_name))[1]
         ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then private.owns_store(((storage.foldername(_name))[1])::uuid)
    else false
  end;
$$;

revoke all on function private.owns_store_folder(text) from public;
grant execute on function private.owns_store_folder(text) to authenticated;

create policy "store-public-assets: owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'store-public-assets' and private.owns_store_folder(name));

create policy "store-public-assets: owner upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'store-public-assets' and private.owns_store_folder(name));

create policy "store-public-assets: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'store-public-assets' and private.owns_store_folder(name));

-- Admins can read and remove any store asset (moderation)
create policy "store-public-assets: admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'store-public-assets' and private.is_admin());

create policy "store-public-assets: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'store-public-assets' and private.is_admin());