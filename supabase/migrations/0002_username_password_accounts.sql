create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.access_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table public.access_invites enable row level security;
revoke all on public.access_invites from public, anon, authenticated;
grant all on public.access_invites to service_role;

create or replace function public.create_access_invite(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invite_id uuid;
begin
  if p_code is null or length(p_code) not between 20 and 72 or octet_length(p_code) > 72 then
    raise exception 'Invite codes must be 20–72 bytes';
  end if;
  insert into public.access_invites(code_hash) values (extensions.crypt(p_code, extensions.gen_salt('bf'))) returning id into invite_id;
  return invite_id;
end
$$;

create or replace function public.activate_account_for_user(p_user_id uuid, p_code text, p_username text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare invite_id uuid;
begin
  if p_username !~ '^[a-z0-9_-]{3,24}$' then return false; end if;
  select id into invite_id from public.access_invites
    where used_at is null and extensions.crypt(p_code, code_hash) = code_hash
    limit 1 for update;
  if invite_id is null then return false; end if;
  insert into public.profiles(user_id, username) values (p_user_id, p_username);
  update public.access_invites set used_at = now() where id = invite_id;
  return true;
end
$$;

create or replace function public.resolve_username_email(p_username text)
returns text language sql stable security definer set search_path = '' as $$
  select u.email::text from public.profiles p join auth.users u on u.id = p.user_id
  where p.username = lower(trim(p_username));
$$;

create or replace function public.delete_my_account_data()
returns void language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid();
begin
  if owner is null then raise exception 'Authentication required'; end if;
  delete from public.progress_items where user_id = owner;
  delete from public.learning_sessions where user_id = owner;
  delete from public.user_settings where user_id = owner;
  delete from public.profiles where user_id = owner;
end
$$;

revoke all on function public.create_access_invite(text), public.activate_account_for_user(uuid,text,text),
  public.resolve_username_email(text), public.delete_my_account_data() from public, anon, authenticated;
grant execute on function public.create_access_invite(text), public.activate_account_for_user(uuid,text,text),
  public.resolve_username_email(text) to service_role;
grant execute on function public.delete_my_account_data() to authenticated;
