drop policy "products: owner read" on public.products;

create policy "products: owner read" on public.products
  for select to authenticated using (private.owns_store(store_id));