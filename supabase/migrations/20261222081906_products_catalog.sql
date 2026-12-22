-- ───────── product status ─────────
create type public.product_status as enum (
  'draft', 'pending_review', 'published', 'rejected', 'archived'
);

-- ───────── products ─────────
create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete restrict,
  category_id uuid references public.categories (id) on delete restrict,
  brand_id uuid references public.brands (id) on delete restrict,
  title text not null check (char_length(title) between 3 and 150),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  description text check (description is null or char_length(description) <= 5000),
  seo_title text check (seo_title is null or char_length(seo_title) <= 70),
  seo_description text check (seo_description is null or char_length(seo_description) <= 160),
  status public.product_status not null default 'draft',
  rejection_reason text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, slug),
  constraint products_rejection_reason_chk
    check (status <> 'rejected' or rejection_reason is not null)
);

create index products_store_id_idx on public.products (store_id);
create index products_category_id_idx on public.products (category_id);
create index products_brand_id_idx on public.products (brand_id);
create index products_published_idx on public.products (published_at desc) where status = 'published';

create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

-- ───────── product_variants (money in integer minor units, BDT) ─────────
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete restrict,
  sku text not null check (char_length(sku) between 1 and 64),
  title text not null default 'Default' check (char_length(title) between 1 and 100),
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  price_minor bigint not null check (price_minor >= 0),
  sale_price_minor bigint,
  currency char(3) not null default 'BDT' check (currency = 'BDT'),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_variants_sale_price_chk
    check (sale_price_minor is null or (sale_price_minor >= 0 and sale_price_minor < price_minor))
);

create index product_variants_product_id_idx on public.product_variants (product_id);
-- SKU is unique inside one store, ignoring upper/lower case
create unique index product_variants_sku_per_store
  on public.product_variants (store_id, lower(sku));

create trigger product_variants_set_updated_at
before update on public.product_variants
for each row execute function public.set_updated_at();

-- ───────── product_images ─────────
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  path text not null check (char_length(path) between 3 and 300),
  alt_text text check (alt_text is null or char_length(alt_text) <= 200),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index product_images_product_id_idx on public.product_images (product_id);

-- ───────── helper functions (never exposed through the API) ─────────
create or replace function private.owns_product(_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.products p
    join public.stores s on s.id = p.store_id
    where p.id = _product_id and s.owner_id = (select auth.uid())
  );
$$;

-- Caller is a (non-suspended) seller who owns this store, and the store is active
create or replace function private.owns_active_store(_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_seller() and exists (
    select 1 from public.stores s
    where s.id = _store_id
      and s.owner_id = (select auth.uid())
      and s.status = 'active'
  );
$$;

-- The product's status, but only if the caller owns it and its store is active (otherwise null)
create or replace function private.owner_product_status(_product_id uuid)
returns public.product_status
language sql
stable
security definer
set search_path = ''
as $$
  select p.status
  from public.products p
  join public.stores s on s.id = p.store_id
  where p.id = _product_id
    and s.owner_id = (select auth.uid())
    and s.status = 'active'
    and private.is_seller();
$$;

revoke all on function private.owns_product(uuid) from public;
revoke all on function private.owns_active_store(uuid) from public;
revoke all on function private.owner_product_status(uuid) from public;
grant execute on function private.owns_product(uuid) to authenticated;
grant execute on function private.owns_active_store(uuid) to authenticated;
grant execute on function private.owner_product_status(uuid) to authenticated;

-- ───────── triggers that protect the data ─────────
-- A variant always belongs to the same store as its product (the client never sends store_id)
create or replace function private.product_variants_set_store()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select store_id into new.store_id from public.products where id = new.product_id;
  if new.store_id is null then
    raise exception 'product not found';
  end if;
  return new;
end;
$$;

create trigger product_variants_set_store
before insert or update of product_id on public.product_variants
for each row execute function private.product_variants_set_store();

-- An image file must live in the product's own store folder, and a product has at most 8
create or replace function private.product_images_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store uuid;
begin
  select store_id into v_store from public.products where id = new.product_id;

  if v_store is null or split_part(new.path, '/', 1) <> v_store::text then
    raise exception 'the image must be stored in the product''s own store folder';
  end if;

  if (select count(*) from public.product_images where product_id = new.product_id) >= 8 then
    raise exception 'a product can have at most 8 images';
  end if;

  return new;
end;
$$;

create trigger product_images_guard
before insert on public.product_images
for each row execute function private.product_images_guard();

-- ───────── RLS + grants ─────────
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;

revoke all on table public.products from anon, authenticated;
revoke all on table public.product_variants from anon, authenticated;
revoke all on table public.product_images from anon, authenticated;

grant select on table public.products, public.product_variants, public.product_images
  to anon, authenticated;

-- Sellers never write status, review fields, store_id of a variant, or currency
grant insert (store_id, category_id, brand_id, title, slug, description, seo_title, seo_description)
  on table public.products to authenticated;
grant update (category_id, brand_id, title, slug, description, seo_title, seo_description)
  on table public.products to authenticated;
grant delete on table public.products to authenticated;

grant insert (product_id, sku, title, attributes, price_minor, sale_price_minor, is_active, sort_order)
  on table public.product_variants to authenticated;
grant update (sku, title, attributes, price_minor, sale_price_minor, is_active, sort_order)
  on table public.product_variants to authenticated;
grant delete on table public.product_variants to authenticated;

grant insert (product_id, path, alt_text, sort_order)
  on table public.product_images to authenticated;
grant update (alt_text, sort_order) on table public.product_images to authenticated;
grant delete on table public.product_images to authenticated;

-- products
create policy "products: public read published" on public.products
  for select to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1 from public.stores s where s.id = products.store_id and s.status = 'active'
    )
  );
create policy "products: owner read" on public.products
  for select to authenticated using (private.owns_product(id));
create policy "products: admin read all" on public.products
  for select to authenticated using (private.is_admin());
create policy "products: seller insert" on public.products
  for insert to authenticated
  with check (private.owns_active_store(store_id) and status = 'draft');
create policy "products: seller update while draft or rejected" on public.products
  for update to authenticated
  using (private.owner_product_status(id) in ('draft', 'rejected'))
  with check (private.owns_active_store(store_id));
create policy "products: seller delete drafts" on public.products
  for delete to authenticated
  using (private.owner_product_status(id) = 'draft');

-- variants: public sees active variants of products it can already see
create policy "variants: public read" on public.product_variants
  for select to anon, authenticated
  using (
    is_active
    and exists (select 1 from public.products p where p.id = product_variants.product_id)
  );
create policy "variants: owner read" on public.product_variants
  for select to authenticated using (private.owns_product(product_id));
create policy "variants: admin read all" on public.product_variants
  for select to authenticated using (private.is_admin());
create policy "variants: owner insert" on public.product_variants
  for insert to authenticated
  with check (private.owner_product_status(product_id) in ('draft', 'rejected', 'published'));
create policy "variants: owner update" on public.product_variants
  for update to authenticated
  using (private.owner_product_status(product_id) in ('draft', 'rejected', 'published'))
  with check (private.owner_product_status(product_id) in ('draft', 'rejected', 'published'));
create policy "variants: owner delete" on public.product_variants
  for delete to authenticated
  using (private.owner_product_status(product_id) in ('draft', 'rejected'));

-- images
create policy "images: public read" on public.product_images
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_images.product_id));
create policy "images: owner read" on public.product_images
  for select to authenticated using (private.owns_product(product_id));
create policy "images: admin read all" on public.product_images
  for select to authenticated using (private.is_admin());
create policy "images: owner insert" on public.product_images
  for insert to authenticated
  with check (private.owner_product_status(product_id) in ('draft', 'rejected'));
create policy "images: owner update" on public.product_images
  for update to authenticated
  using (private.owner_product_status(product_id) in ('draft', 'rejected'))
  with check (private.owner_product_status(product_id) in ('draft', 'rejected'));
create policy "images: owner delete" on public.product_images
  for delete to authenticated
  using (private.owner_product_status(product_id) in ('draft', 'rejected'));

-- ───────── status changes: the only way to move a product between states ─────────

-- Seller: send a draft or rejected product for review
create or replace function public.submit_product_for_review(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
begin
  select * into v_product from public.products where id = p_product_id for update;
  if not found or not private.owns_active_store(v_product.store_id) then
    raise exception 'product not found' using errcode = '42501';
  end if;

  if v_product.status not in ('draft', 'rejected') then
    raise exception 'only draft or rejected products can be submitted';
  end if;
  if v_product.category_id is null then
    raise exception 'choose a category before submitting';
  end if;
  if not exists (select 1 from public.product_images where product_id = p_product_id) then
    raise exception 'add at least one image before submitting';
  end if;
  if not exists (
    select 1 from public.product_variants
    where product_id = p_product_id and is_active and price_minor > 0
  ) then
    raise exception 'add at least one active variant with a price before submitting';
  end if;

  update public.products
     set status = 'pending_review', submitted_at = now(), rejection_reason = null
   where id = p_product_id;
end;
$$;

-- Seller: take a product back to draft (from review or from the shelf) so it can be edited
create or replace function public.withdraw_product(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
begin
  select * into v_product from public.products where id = p_product_id for update;
  if not found or not private.owns_active_store(v_product.store_id) then
    raise exception 'product not found' using errcode = '42501';
  end if;

  if v_product.status not in ('pending_review', 'published') then
    raise exception 'only products in review or published can be withdrawn';
  end if;

  update public.products set status = 'draft' where id = p_product_id;
end;
$$;

-- Seller: archive a product, or bring an archived one back as a draft
create or replace function public.set_product_archived(p_product_id uuid, p_archived boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
begin
  select * into v_product from public.products where id = p_product_id for update;
  if not found or not private.owns_active_store(v_product.store_id) then
    raise exception 'product not found' using errcode = '42501';
  end if;

  if p_archived then
    if v_product.status not in ('draft', 'rejected', 'published') then
      raise exception 'this product cannot be archived right now';
    end if;
    update public.products set status = 'archived' where id = p_product_id;
  else
    if v_product.status <> 'archived' then
      raise exception 'product is not archived';
    end if;
    update public.products set status = 'draft', rejection_reason = null where id = p_product_id;
  end if;
end;
$$;

-- Admin: publish or reject a product that is waiting for review
create or replace function public.admin_review_product(
  p_product_id uuid,
  p_decision text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_decision not in ('published', 'rejected') then
    raise exception 'invalid decision';
  end if;

  select * into v_product from public.products where id = p_product_id for update;
  if not found then
    raise exception 'product not found';
  end if;

  if v_product.status <> 'pending_review' then
    raise exception 'product is not awaiting review';
  end if;

  if p_decision = 'rejected' and coalesce(trim(p_reason), '') = '' then
    raise exception 'a rejection reason is required';
  end if;

  update public.products
     set status = p_decision::public.product_status,
         rejection_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         published_at = case when p_decision = 'published' then now() else published_at end
   where id = p_product_id;
end;
$$;

revoke execute on function public.submit_product_for_review(uuid) from public, anon;
revoke execute on function public.withdraw_product(uuid) from public, anon;
revoke execute on function public.set_product_archived(uuid, boolean) from public, anon;
revoke execute on function public.admin_review_product(uuid, text, text) from public, anon;
grant execute on function public.submit_product_for_review(uuid) to authenticated;
grant execute on function public.withdraw_product(uuid) to authenticated;
grant execute on function public.set_product_archived(uuid, boolean) to authenticated;
grant execute on function public.admin_review_product(uuid, text, text) to authenticated;