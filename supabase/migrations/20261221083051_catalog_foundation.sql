create type public.store_status as enum ('active', 'suspended', 'closed');

-- ───────── categories (admin controlled, parent/child) ─────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  image_path text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_not_own_parent check (parent_id is null or parent_id <> id)
);

create index categories_parent_id_idx on public.categories (parent_id);

create trigger categories_set_updated_at
before update on public.categories
for each row execute function public.set_updated_at();

-- ───────── brands (admin controlled) ─────────
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  logo_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger brands_set_updated_at
before update on public.brands
for each row execute function public.set_updated_at();

-- ───────── stores ─────────
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  logo_path text,
  banner_path text,
  contact_email text,
  contact_phone text,
  return_policy text,
  shipping_policy text,
  status public.store_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index stores_owner_id_idx on public.stores (owner_id);

-- One open (not closed) store per seller for now. The schema still allows more later.
create unique index stores_one_open_store_per_owner
  on public.stores (owner_id) where status <> 'closed';

create trigger stores_set_updated_at
before update on public.stores
for each row execute function public.set_updated_at();

-- ───────── helper: does the caller own this store? ─────────
create or replace function private.owns_store(_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.stores s
    where s.id = _store_id and s.owner_id = (select auth.uid())
  );
$$;

revoke all on function private.owns_store(uuid) from public;
grant execute on function private.owns_store(uuid) to authenticated;

-- ───────── RLS: categories ─────────
alter table public.categories enable row level security;
revoke all on table public.categories from anon, authenticated;
grant select on table public.categories to anon, authenticated;
grant insert, update, delete on table public.categories to authenticated;

create policy "categories: public read active" on public.categories
  for select to anon, authenticated using (is_active);
create policy "categories: admin read all" on public.categories
  for select to authenticated using (private.is_admin());
create policy "categories: admin insert" on public.categories
  for insert to authenticated with check (private.is_admin());
create policy "categories: admin update" on public.categories
  for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "categories: admin delete" on public.categories
  for delete to authenticated using (private.is_admin());

-- ───────── RLS: brands ─────────
alter table public.brands enable row level security;
revoke all on table public.brands from anon, authenticated;
grant select on table public.brands to anon, authenticated;
grant insert, update, delete on table public.brands to authenticated;

create policy "brands: public read active" on public.brands
  for select to anon, authenticated using (is_active);
create policy "brands: admin read all" on public.brands
  for select to authenticated using (private.is_admin());
create policy "brands: admin insert" on public.brands
  for insert to authenticated with check (private.is_admin());
create policy "brands: admin update" on public.brands
  for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "brands: admin delete" on public.brands
  for delete to authenticated using (private.is_admin());

-- ───────── RLS: stores ─────────
alter table public.stores enable row level security;
revoke all on table public.stores from anon, authenticated;
grant select on table public.stores to anon, authenticated;

-- owner can set up the store but never its status, slug or owner
grant insert (name, slug, description, logo_path, banner_path, contact_email,
              contact_phone, return_policy, shipping_policy)
  on table public.stores to authenticated;
grant update (name, description, logo_path, banner_path, contact_email,
              contact_phone, return_policy, shipping_policy)
  on table public.stores to authenticated;

create policy "stores: public read active" on public.stores
  for select to anon, authenticated using (status = 'active');
create policy "stores: owner read own" on public.stores
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "stores: admin read all" on public.stores
  for select to authenticated using (private.is_admin());
create policy "stores: seller insert own" on public.stores
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.is_seller());
create policy "stores: owner update own" on public.stores
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- ───────── admin: suspend, reopen or close a store ─────────
create or replace function public.admin_set_store_status(
  p_store_id uuid,
  p_status public.store_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.stores set status = p_status where id = p_store_id;
  if not found then
    raise exception 'store not found';
  end if;
end;
$$;

revoke execute on function public.admin_set_store_status(uuid, public.store_status) from public, anon;
grant execute on function public.admin_set_store_status(uuid, public.store_status) to authenticated;