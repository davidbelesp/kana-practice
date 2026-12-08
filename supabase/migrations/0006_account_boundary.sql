-- Deploy the sign-in Edge Function and frontend before restricting the lookup for an existing installation.
revoke execute on function public.resolve_username_email(text) from public, anon, authenticated;
grant execute on function public.resolve_username_email(text) to service_role;

-- Read-only preflight. The activation RPC still checks and consumes the invite atomically.
create or replace function public.account_invite_available(p_code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.access_invites
    where used_at is null and extensions.crypt(p_code, code_hash) = code_hash
  );
$$;

create table if not exists public.account_request_limits (
  bucket text primary key,
  window_start timestamptz not null,
  attempts integer not null
);
alter table public.account_request_limits enable row level security;
revoke all on public.account_request_limits from public, anon, authenticated;
create index if not exists account_request_limits_window_idx on public.account_request_limits(window_start);

create or replace function public.consume_account_request(p_bucket text, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare cutoff timestamptz := date_trunc('minute', statement_timestamp());
        used integer;
begin
  if p_limit is null or p_limit < 1 or p_limit > 120 or p_bucket is null
    or length(p_bucket) not between 1 and 100 then return false; end if;
  delete from public.account_request_limits where window_start < cutoff - interval '24 hours';
  insert into public.account_request_limits as limits (bucket, window_start, attempts)
  values (p_bucket, cutoff, 1)
  on conflict (bucket) do update
    set window_start = cutoff,
        attempts = case when limits.window_start = cutoff then least(limits.attempts + 1, 121) else 1 end
  returning attempts into used;
  return used <= p_limit;
end
$$;

revoke all on function public.account_invite_available(text), public.consume_account_request(text,integer)
  from public, anon, authenticated;
grant execute on function public.account_invite_available(text), public.consume_account_request(text,integer) to service_role;
grant select, insert, update, delete on public.grammar_completions to authenticated;
