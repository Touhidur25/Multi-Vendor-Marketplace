create table public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label text,
  recipient_name text not null,
  phone text not null,
  country_code char(2) not null default 'BD',
  region text,
  city text not null,
  address_line1 text not null,
  address_line2 text,
  postal_code text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_addresses_user_id_idx on public.user_addresses (user_id);

-- at most one default address per user
create unique index user_addresses_one_default_per_user
  on public.user_addresses (user_id) where is_default;

create or replace function private.user_addresses_single_default()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_default then
    update public.user_addresses
       set is_default = false
     where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end;
$$;

create trigger user_addresses_single_default
before insert or update of is_default on public.user_addresses
for each row execute function private.user_addresses_single_default();

create trigger user_addresses_set_updated_at
before update on public.user_addresses
for each row execute function public.set_updated_at();

alter table public.user_addresses enable row level security;
revoke all on table public.user_addresses from anon, authenticated;

grant select, delete on table public.user_addresses to authenticated;
grant insert (label, recipient_name, phone, country_code, region, city,
              address_line1, address_line2, postal_code, is_default)
  on table public.user_addresses to authenticated;
grant update (label, recipient_name, phone, country_code, region, city,
              address_line1, address_line2, postal_code, is_default)
  on table public.user_addresses to authenticated;

create policy "addresses: read own" on public.user_addresses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "addresses: insert own" on public.user_addresses
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "addresses: update own" on public.user_addresses
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "addresses: delete own" on public.user_addresses
  for delete to authenticated using (user_id = (select auth.uid()));