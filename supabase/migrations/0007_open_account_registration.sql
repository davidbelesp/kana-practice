create or replace function public.register_account_profile(p_user_id uuid, p_username text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_user_id is null or p_username is null or p_username !~ '^[a-z0-9_-]{3,24}$' then
    raise exception 'Invalid account profile' using errcode = '22023';
  end if;

  insert into public.profiles (user_id, username) values (p_user_id, p_username);
end
$$;

revoke all on function public.register_account_profile(uuid, text) from public, anon, authenticated;
grant execute on function public.register_account_profile(uuid, text) to service_role;
