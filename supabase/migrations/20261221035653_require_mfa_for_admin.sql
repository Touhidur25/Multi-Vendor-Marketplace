create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('admin'::public.app_role)
     and coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2';
$$;