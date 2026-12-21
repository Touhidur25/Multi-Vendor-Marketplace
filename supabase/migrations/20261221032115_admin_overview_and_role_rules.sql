-- Stop if any account already holds both roles
do $$
begin
  if exists (
    select 1
    from public.user_roles a
    join public.user_roles s on s.user_id = a.user_id
    where a.role = 'admin' and s.role = 'seller'
  ) then
    raise exception 'Some accounts hold both admin and seller roles. Remove one first.';
  end if;
end;
$$;

-- 1. Admin and seller are mutually exclusive (enforced for every writer, including service role)
create or replace function private.enforce_admin_seller_exclusive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'seller' and exists (
    select 1 from public.user_roles where user_id = new.user_id and role = 'admin'
  ) then
    raise exception 'an admin account cannot also be a seller' using errcode = '23514';
  end if;

  if new.role = 'admin' and exists (
    select 1 from public.user_roles where user_id = new.user_id and role = 'seller'
  ) then
    raise exception 'a seller account cannot also be an admin' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger user_roles_admin_seller_exclusive
before insert or update of role, user_id on public.user_roles
for each row execute function private.enforce_admin_seller_exclusive();

-- 2. Admins cannot even start a seller application
drop policy "seller_profiles: insert own draft" on public.seller_profiles;

create policy "seller_profiles: insert own draft" on public.seller_profiles
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'draft'
    and not exists (
      select 1 from public.user_roles ur
      where ur.user_id = (select auth.uid()) and ur.role = 'admin'
    )
  );

-- 3. submit_seller_application: reject admins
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

  if exists (
    select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'
  ) then
    raise exception 'admin accounts cannot apply to sell' using errcode = '42501';
  end if;

  update public.seller_profiles
     set status = 'submitted', submitted_at = now(), rejection_reason = null
   where user_id = auth.uid() and status in ('draft', 'rejected');

  if not found then
    raise exception 'no draft or rejected application to submit';
  end if;
end;
$$;

-- 4. admin_review_seller_application: refuse applicants who hold the admin role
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

  if exists (
    select 1 from public.user_roles where user_id = v_app.user_id and role = 'admin'
  ) then
    raise exception 'the applicant holds an admin role' using errcode = '42501';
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

-- 5. Admin overview numbers
create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users', (
      select jsonb_build_object(
        'total', count(*),
        'suspended', count(*) filter (where status = 'suspended'),
        'new_last_7_days', count(*) filter (where created_at > now() - interval '7 days')
      ) from public.profiles
    ),
    'roles', (
      select jsonb_build_object(
        'buyers', count(*) filter (where role = 'buyer'),
        'sellers', count(*) filter (where role = 'seller'),
        'admins', count(*) filter (where role = 'admin')
      ) from public.user_roles
    ),
    'applications', (
      select jsonb_build_object(
        'draft', count(*) filter (where status = 'draft'),
        'submitted', count(*) filter (where status = 'submitted'),
        'under_review', count(*) filter (where status = 'under_review'),
        'approved', count(*) filter (where status = 'approved'),
        'rejected', count(*) filter (where status = 'rejected')
      ) from public.seller_profiles
    )
  );
end;
$$;

-- 6. Admin user list (email lives in auth.users, so it needs a trusted function)
create or replace function public.admin_list_users(p_limit int default 100, p_offset int default 0)
returns table (
  id uuid,
  email text,
  full_name text,
  status text,
  created_at timestamptz,
  roles public.app_role[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select p.id,
         u.email::text,
         p.full_name,
         p.status,
         p.created_at,
         coalesce(
           array_agg(ur.role order by ur.role) filter (where ur.role is not null),
           '{}'::public.app_role[]
         )
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_roles ur on ur.user_id = p.id
   group by p.id, u.email, p.full_name, p.status, p.created_at
   order by p.created_at desc
   limit least(p_limit, 200)
  offset greatest(p_offset, 0);
end;
$$;

revoke execute on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;

revoke execute on function public.admin_list_users(int, int) from public, anon;
grant execute on function public.admin_list_users(int, int) to authenticated;