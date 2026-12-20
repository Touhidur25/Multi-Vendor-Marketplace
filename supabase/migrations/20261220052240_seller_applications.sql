create type public.seller_application_status
  as enum ('draft', 'submitted', 'under_review', 'approved', 'rejected');

create table public.seller_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references public.profiles (id) on delete cascade,
  business_name text not null,
  business_type text not null check (business_type in ('individual', 'company')),
  contact_phone text not null,
  business_address text not null,
  trade_license_no text,
  about text,
  status public.seller_application_status not null default 'draft',
  rejection_reason text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seller_profiles_rejection_reason_chk
    check (status <> 'rejected' or rejection_reason is not null)
);

create trigger seller_profiles_set_updated_at
before update on public.seller_profiles
for each row execute function public.set_updated_at();

alter table public.seller_profiles enable row level security;
revoke all on table public.seller_profiles from anon, authenticated;

grant select on table public.seller_profiles to authenticated;
grant insert (business_name, business_type, contact_phone, business_address, trade_license_no, about)
  on table public.seller_profiles to authenticated;
grant update (business_name, business_type, contact_phone, business_address, trade_license_no, about)
  on table public.seller_profiles to authenticated;

create policy "seller_profiles: read own" on public.seller_profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "seller_profiles: admin read all" on public.seller_profiles
  for select to authenticated using (private.is_admin());
create policy "seller_profiles: insert own draft" on public.seller_profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'draft');
create policy "seller_profiles: update own while draft or rejected" on public.seller_profiles
  for update to authenticated
  using (user_id = (select auth.uid()) and status in ('draft', 'rejected'))
  with check (user_id = (select auth.uid()) and status in ('draft', 'rejected'));

-- ───────── submit (applicant) ─────────
create or replace function public.submit_seller_application()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  update public.seller_profiles
     set status = 'submitted', submitted_at = now(), rejection_reason = null
   where user_id = auth.uid() and status in ('draft', 'rejected');

  if not found then
    raise exception 'no draft or rejected application to submit';
  end if;
end;
$$;

-- ───────── review (admin only) ─────────
create or replace function public.admin_review_seller_application(
  p_application_id uuid,
  p_decision text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app public.seller_profiles%rowtype;
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_decision not in ('under_review', 'approved', 'rejected') then
    raise exception 'invalid decision';
  end if;

  select * into v_app from public.seller_profiles where id = p_application_id for update;
  if not found then
    raise exception 'application not found';
  end if;

  if v_app.user_id = auth.uid() then
    raise exception 'admins cannot review their own application' using errcode = '42501';
  end if;

  if v_app.status not in ('submitted', 'under_review') then
    raise exception 'application is not awaiting review';
  end if;

  if p_decision = 'rejected' and coalesce(trim(p_reason), '') = '' then
    raise exception 'a rejection reason is required';
  end if;

  update public.seller_profiles
     set status = p_decision::public.seller_application_status,
         rejection_reason = case when p_decision = 'rejected' then trim(p_reason) else null end,
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_application_id;

  if p_decision = 'approved' then
    insert into public.user_roles (user_id, role, granted_by)
    values (v_app.user_id, 'seller', auth.uid())
    on conflict (user_id, role) do nothing;
  end if;
end;
$$;

revoke execute on function public.submit_seller_application() from public, anon;
grant execute on function public.submit_seller_application() to authenticated;

revoke execute on function public.admin_review_seller_application(uuid, text, text) from public, anon;
grant execute on function public.admin_review_seller_application(uuid, text, text) to authenticated;