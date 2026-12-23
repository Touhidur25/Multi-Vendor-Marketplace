-- 1. Take a published product down. The seller sees it as rejected, with the reason.
create or replace function public.admin_unpublish_product(p_product_id uuid, p_reason text)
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

  if coalesce(trim(p_reason), '') = '' then
    raise exception 'a reason is required';
  end if;

  select * into v_product from public.products where id = p_product_id for update;
  if not found then
    raise exception 'product not found';
  end if;

  if v_product.status <> 'published' then
    raise exception 'only published products can be taken down';
  end if;

  update public.products
     set status = 'rejected',
         rejection_reason = trim(p_reason),
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_product_id;
end;
$$;

revoke execute on function public.admin_unpublish_product(uuid, text) from public, anon;
grant execute on function public.admin_unpublish_product(uuid, text) to authenticated;

-- 2. Overview numbers: add stores and products to the existing stats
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
    ),
    'stores', (
      select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where status = 'active'),
        'suspended', count(*) filter (where status = 'suspended')
      ) from public.stores
    ),
    'products', (
      select jsonb_build_object(
        'draft', count(*) filter (where status = 'draft'),
        'pending_review', count(*) filter (where status = 'pending_review'),
        'published', count(*) filter (where status = 'published'),
        'rejected', count(*) filter (where status = 'rejected'),
        'archived', count(*) filter (where status = 'archived')
      ) from public.products
    )
  );
end;
$$;