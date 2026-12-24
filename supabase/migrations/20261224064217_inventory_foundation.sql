-- ───────── types ─────────
create type public.inventory_movement_kind as enum ('adjustment', 'reserve', 'release', 'sale', 'restock');
create type public.reservation_status as enum ('active', 'committed', 'released', 'expired');

-- ───────── inventory: one row per variant ─────────
create table public.inventory (
  variant_id uuid primary key references public.product_variants (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete restrict,
  on_hand integer not null default 0 check (on_hand >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  available integer generated always as (on_hand - reserved) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- the last line of defence against overselling, whatever code runs
  constraint inventory_reserved_within_on_hand check (reserved <= on_hand)
);

create index inventory_store_id_idx on public.inventory (store_id);

create trigger inventory_set_updated_at
before update on public.inventory
for each row execute function public.set_updated_at();

-- ───────── inventory_movements: append-only history ─────────
-- No foreign keys on purpose: history must outlive variants, stores and accounts.
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null,
  store_id uuid not null,
  sku text not null,
  kind public.inventory_movement_kind not null,
  on_hand_delta integer not null default 0,
  reserved_delta integer not null default 0,
  on_hand_after integer not null,
  reserved_after integer not null,
  reservation_id uuid,
  reason text check (reason is null or char_length(reason) <= 300),
  actor_id uuid,
  created_at timestamptz not null default now(),
  constraint inventory_movements_changes_something check (on_hand_delta <> 0 or reserved_delta <> 0)
);

create index inventory_movements_variant_idx on public.inventory_movements (variant_id, created_at desc);
create index inventory_movements_store_idx on public.inventory_movements (store_id, created_at desc);

create or replace function private.inventory_movements_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'inventory movements are append-only';
end;
$$;

create trigger inventory_movements_no_change
before update or delete on public.inventory_movements
for each row execute function private.inventory_movements_append_only();

create trigger inventory_movements_no_truncate
before truncate on public.inventory_movements
for each statement execute function private.inventory_movements_append_only();

-- ───────── inventory_reservations: stock held for a checkout ─────────
-- Schema decision: a supporting table (not one of the 42 core tables) so holds can expire and be settled safely.
-- group_id ties together the lines of one checkout. Phase 5 links it to the order.
create table public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  quantity integer not null check (quantity > 0 and quantity <= 100),
  status public.reservation_status not null default 'active',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (group_id, variant_id)
);

create index inventory_reservations_group_idx on public.inventory_reservations (group_id);
create index inventory_reservations_expiry_idx on public.inventory_reservations (expires_at) where status = 'active';
create index inventory_reservations_user_idx on public.inventory_reservations (user_id);

-- ───────── every variant gets an inventory row ─────────
insert into public.inventory (variant_id, store_id)
select id, store_id from public.product_variants
on conflict do nothing;

create or replace function private.create_inventory_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.inventory (variant_id, store_id)
  values (new.id, new.store_id)
  on conflict do nothing;
  return new;
end;
$$;

create trigger product_variants_create_inventory
after insert on public.product_variants
for each row execute function private.create_inventory_row();

-- ───────── admin setting: how long a checkout holds stock ─────────
insert into public.platform_settings (key, value, description)
values ('reservation_minutes', '15'::jsonb, 'How long a checkout holds stock before it is released (minutes)')
on conflict (key) do nothing;

-- ───────── internal helpers (never exposed through the API) ─────────
create or replace function private.log_inventory_movement(
  _variant_id uuid,
  _store_id uuid,
  _kind public.inventory_movement_kind,
  _on_hand_delta integer,
  _reserved_delta integer,
  _on_hand_after integer,
  _reserved_after integer,
  _reservation_id uuid,
  _reason text,
  _actor uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.inventory_movements (
    variant_id, store_id, sku, kind, on_hand_delta, reserved_delta,
    on_hand_after, reserved_after, reservation_id, reason, actor_id
  )
  values (
    _variant_id,
    _store_id,
    coalesce((select sku from public.product_variants where id = _variant_id), ''),
    _kind, _on_hand_delta, _reserved_delta,
    _on_hand_after, _reserved_after, _reservation_id, _reason, _actor
  );
end;
$$;

-- Closes one active hold. Does nothing (returns false) if it is already settled, so repeats are safe.
-- _outcome: 'committed' (paid: stock leaves the shelf), 'released' or 'expired' (stock goes back).
create or replace function private.settle_reservation(_id uuid, _outcome text, _reason text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.inventory_reservations%rowtype;
  v_on_hand integer;
  v_reserved integer;
begin
  select * into r from public.inventory_reservations where id = _id for update;
  if not found or r.status <> 'active' then
    return false;
  end if;

  if _outcome = 'committed' then
    update public.inventory
       set on_hand = on_hand - r.quantity, reserved = reserved - r.quantity
     where variant_id = r.variant_id
    returning on_hand, reserved into v_on_hand, v_reserved;
  else
    update public.inventory
       set reserved = reserved - r.quantity
     where variant_id = r.variant_id
    returning on_hand, reserved into v_on_hand, v_reserved;
  end if;

  if v_on_hand is null then
    return false;
  end if;

  update public.inventory_reservations
     set status = _outcome::public.reservation_status, resolved_at = now()
   where id = r.id;

  perform private.log_inventory_movement(
    r.variant_id,
    r.store_id,
    (case when _outcome = 'committed' then 'sale' else 'release' end)::public.inventory_movement_kind,
    case when _outcome = 'committed' then -r.quantity else 0 end,
    -r.quantity,
    v_on_hand,
    v_reserved,
    r.id,
    coalesce(
      _reason,
      case _outcome
        when 'committed' then 'payment confirmed'
        when 'expired' then 'reservation expired'
        else 'reservation released'
      end
    ),
    r.user_id
  );

  return true;
end;
$$;

-- What the storefront may know about a variant: only yes/no, never the numbers
create or replace function private.variant_in_stock(_variant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select i.on_hand > i.reserved from public.inventory i where i.variant_id = _variant_id),
    false
  );
$$;

create or replace function private.variant_low_stock(_variant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (i.on_hand - i.reserved) between 1 and i.low_stock_threshold
       from public.inventory i where i.variant_id = _variant_id),
    false
  );
$$;

revoke all on function private.log_inventory_movement(uuid, uuid, public.inventory_movement_kind, integer, integer, integer, integer, uuid, text, uuid) from public;
revoke all on function private.settle_reservation(uuid, text, text) from public;
revoke all on function private.variant_in_stock(uuid) from public;
revoke all on function private.variant_low_stock(uuid) from public;

-- Logged-out visitors run the storefront views, so they need to call these two (and only these two)
grant usage on schema private to anon;
grant execute on function private.variant_in_stock(uuid) to anon, authenticated;
grant execute on function private.variant_low_stock(uuid) to anon, authenticated;

-- ───────── RLS + grants ─────────
alter table public.inventory enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.inventory_reservations enable row level security;

revoke all on table public.inventory from anon, authenticated;
revoke all on table public.inventory_movements from anon, authenticated;
revoke all on table public.inventory_reservations from anon, authenticated;

grant select on table public.inventory, public.inventory_movements, public.inventory_reservations
  to authenticated;
-- The only number a seller may edit directly. Stock counts change through functions that keep the history.
grant update (low_stock_threshold) on table public.inventory to authenticated;

create policy "inventory: owner read" on public.inventory
  for select to authenticated using (private.owns_store(store_id));
create policy "inventory: admin read" on public.inventory
  for select to authenticated using (private.is_admin());
create policy "inventory: owner sets threshold" on public.inventory
  for update to authenticated
  using (private.owns_active_store(store_id))
  with check (private.owns_active_store(store_id));

create policy "movements: owner read" on public.inventory_movements
  for select to authenticated using (private.owns_store(store_id));
create policy "movements: admin read" on public.inventory_movements
  for select to authenticated using (private.is_admin());

create policy "reservations: buyer reads own" on public.inventory_reservations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "reservations: admin read" on public.inventory_reservations
  for select to authenticated using (private.is_admin());

-- ───────── seller: add or remove stock ─────────
create or replace function public.seller_adjust_stock(p_variant_id uuid, p_delta integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.inventory%rowtype;
  v_new_on_hand integer;
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'enter a quantity to add or remove';
  end if;
  if abs(p_delta) > 100000 then
    raise exception 'that quantity is too large';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required';
  end if;

  select * into v_inv from public.inventory where variant_id = p_variant_id for update;
  if not found or not private.owns_active_store(v_inv.store_id) then
    raise exception 'variant not found' using errcode = '42501';
  end if;

  v_new_on_hand := v_inv.on_hand + p_delta;
  if v_new_on_hand < v_inv.reserved then
    raise exception 'cannot go below the % unit(s) currently held for buyers', v_inv.reserved;
  end if;

  update public.inventory set on_hand = v_new_on_hand where variant_id = p_variant_id;

  perform private.log_inventory_movement(
    p_variant_id, v_inv.store_id, 'adjustment',
    p_delta, 0, v_new_on_hand, v_inv.reserved,
    null, trim(p_reason), auth.uid()
  );

  return jsonb_build_object(
    'on_hand', v_new_on_hand,
    'reserved', v_inv.reserved,
    'available', v_new_on_hand - v_inv.reserved
  );
end;
$$;

-- ───────── server only: reserve, commit, release, expire ─────────

-- All-or-nothing: either every line is reserved, or the whole call fails and nothing changes.
-- p_items looks like [{"variant_id": "...", "quantity": 2}, ...]
create or replace function public.reserve_stock(
  p_user_id uuid,
  p_items jsonb,
  p_group_id uuid default gen_random_uuid()
)
returns table (
  reservation_id uuid,
  reserved_variant_id uuid,
  reserved_quantity integer,
  reserved_until timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_minutes integer;
  v_expires timestamptz;
  v_item record;
  v_inv public.inventory%rowtype;
  v_res_id uuid;
begin
  if p_user_id is null then
    raise exception 'a user is required';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'there is nothing to reserve';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'too many items';
  end if;

  select coalesce(
           nullif((select value #>> '{}' from public.platform_settings where key = 'reservation_minutes'), '')::integer,
           15
         )
    into v_minutes;
  v_minutes := least(greatest(v_minutes, 1), 180);
  v_expires := now() + make_interval(mins => v_minutes);

  -- Lock rows in a fixed order (by variant id) so two checkouts can never deadlock each other
  for v_item in
    select (i ->> 'variant_id')::uuid as variant_id, (i ->> 'quantity')::integer as quantity
    from jsonb_array_elements(p_items) as i
    order by 1
  loop
    if v_item.variant_id is null or v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 100 then
      raise exception 'invalid_item';
    end if;

    select * into v_inv from public.inventory where variant_id = v_item.variant_id for update;

    if not found or not exists (
      select 1
      from public.product_variants v
      join public.products p on p.id = v.product_id
      join public.stores s on s.id = p.store_id
      where v.id = v_item.variant_id
        and v.is_active
        and p.status = 'published'
        and s.status = 'active'
    ) then
      raise exception 'variant_unavailable:%', v_item.variant_id;
    end if;

    if v_inv.on_hand - v_inv.reserved < v_item.quantity then
      raise exception 'insufficient_stock:%', v_item.variant_id;
    end if;

    update public.inventory
       set reserved = reserved + v_item.quantity
     where variant_id = v_item.variant_id;

    insert into public.inventory_reservations (group_id, variant_id, store_id, user_id, quantity, expires_at)
    values (p_group_id, v_item.variant_id, v_inv.store_id, p_user_id, v_item.quantity, v_expires)
    returning id into v_res_id;

    perform private.log_inventory_movement(
      v_item.variant_id, v_inv.store_id, 'reserve',
      0, v_item.quantity, v_inv.on_hand, v_inv.reserved + v_item.quantity,
      v_res_id, 'checkout hold', p_user_id
    );

    reservation_id := v_res_id;
    reserved_variant_id := v_item.variant_id;
    reserved_quantity := v_item.quantity;
    reserved_until := v_expires;
    return next;
  end loop;
end;
$$;

-- Payment confirmed: the held stock leaves the shelf. Safe to call twice.
create or replace function public.commit_reservations(p_group_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_done integer := 0;
  v_skipped integer := 0;
begin
  for r in
    select id from public.inventory_reservations where group_id = p_group_id order by variant_id
  loop
    if private.settle_reservation(r.id, 'committed') then
      v_done := v_done + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  return jsonb_build_object('committed', v_done, 'not_active', v_skipped);
end;
$$;

-- Payment failed or cancelled: the held stock goes back. Safe to call twice.
create or replace function public.release_reservations(p_group_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_done integer := 0;
  v_skipped integer := 0;
begin
  for r in
    select id from public.inventory_reservations where group_id = p_group_id order by variant_id
  loop
    if private.settle_reservation(r.id, 'released', p_reason) then
      v_done := v_done + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  return jsonb_build_object('released', v_done, 'not_active', v_skipped);
end;
$$;

-- Scheduled job: holds that ran out of time go back on the shelf. Idempotent.
create or replace function public.release_expired_reservations(p_limit integer default 500)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select id
    from public.inventory_reservations
    where status = 'active' and expires_at <= now()
    order by expires_at
    limit least(coalesce(p_limit, 500), 5000)
    for update skip locked
  loop
    if private.settle_reservation(r.id, 'expired') then
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

-- Sellers can call the first one. The rest are for the server only.
revoke execute on function public.seller_adjust_stock(uuid, integer, text) from public, anon;
grant execute on function public.seller_adjust_stock(uuid, integer, text) to authenticated;

revoke execute on function public.reserve_stock(uuid, jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.commit_reservations(uuid) from public, anon, authenticated;
revoke execute on function public.release_reservations(uuid, text) from public, anon, authenticated;
revoke execute on function public.release_expired_reservations(integer) from public, anon, authenticated;
grant execute on function public.reserve_stock(uuid, jsonb, uuid) to service_role;
grant execute on function public.commit_reservations(uuid) to service_role;
grant execute on function public.release_reservations(uuid, text) to service_role;
grant execute on function public.release_expired_reservations(integer) to service_role;

-- ───────── storefront: stock status without numbers ─────────
-- Same columns as before, same order, plus in_stock at the end.
create or replace view public.storefront_products
with (security_invoker = true) as
select
  p.id,
  p.slug,
  p.title,
  p.description,
  p.category_id,
  p.brand_id,
  p.store_id,
  p.published_at,
  s.slug as store_slug,
  s.name as store_name,
  cheapest.effective_minor as min_price_minor,
  cheapest.price_minor as compare_at_minor,
  (cheapest.sale_price_minor is not null) as on_sale,
  (
    select count(*) from public.product_variants v
    where v.product_id = p.id and v.is_active
  ) as variant_count,
  cover.path as cover_path,
  exists (
    select 1 from public.product_variants v
    where v.product_id = p.id and v.is_active and private.variant_in_stock(v.id)
  ) as in_stock
from public.products p
join public.stores s on s.id = p.store_id and s.status = 'active'
join lateral (
  select
    v.price_minor,
    v.sale_price_minor,
    coalesce(v.sale_price_minor, v.price_minor) as effective_minor
  from public.product_variants v
  where v.product_id = p.id and v.is_active
  order by coalesce(v.sale_price_minor, v.price_minor), v.sort_order
  limit 1
) cheapest on true
left join lateral (
  select i.path
  from public.product_images i
  where i.product_id = p.id
  order by i.sort_order, i.created_at
  limit 1
) cover on true
where p.status = 'published';

-- One row per buyable variant with its stock status (used by the product page)
create view public.storefront_variants
with (security_invoker = true) as
select
  v.id,
  v.product_id,
  v.title,
  v.attributes,
  v.price_minor,
  v.sale_price_minor,
  v.sort_order,
  private.variant_in_stock(v.id) as in_stock,
  private.variant_low_stock(v.id) as low_stock
from public.product_variants v
where v.is_active;

revoke all on public.storefront_variants from anon, authenticated;
grant select on public.storefront_variants to anon, authenticated;

-- ───────── seller alert: variants that are low or out of stock ─────────
create view public.low_stock_items
with (security_invoker = true) as
select
  i.variant_id,
  i.store_id,
  v.product_id,
  p.title as product_title,
  v.title as variant_title,
  v.sku,
  i.on_hand,
  i.reserved,
  i.available,
  i.low_stock_threshold
from public.inventory i
join public.product_variants v on v.id = i.variant_id
join public.products p on p.id = v.product_id
where v.is_active
  and p.status <> 'archived'
  and i.available <= i.low_stock_threshold;

revoke all on public.low_stock_items from anon, authenticated;
grant select on public.low_stock_items to authenticated;