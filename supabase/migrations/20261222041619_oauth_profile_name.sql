-- Email sign-up sends "full_name"; Google sends "name". Accept both.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    nullif(
      trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')),
      ''
    )
  );

  insert into public.user_roles (user_id, role)
  values (new.id, 'buyer');

  return new;
end;
$$;