-- Baseline schema for new Supabase environments.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.progress_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null,
  item_id text not null,
  correct integer not null default 0,
  incorrect integer not null default 0,
  streak integer not null default 0,
  mastery_score integer not null default 0,
  last_trained_at timestamptz,
  mastered_at timestamptz,
  primary key (user_id, domain, item_id)
);
create table if not exists public.learning_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null,
  mode text not null,
  source text,
  started_at timestamptz not null,
  completed_at timestamptz not null,
  total integer not null,
  correct integer not null,
  incorrect integer not null,
  accuracy integer not null
);
create index if not exists learning_sessions_owner_idx on public.learning_sessions(user_id);
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);

do $$
declare table_name text;
begin
  foreach table_name in array array['progress_items', 'learning_sessions', 'user_settings'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
    execute format('grant all on public.%I to service_role', table_name);
    execute format('drop policy if exists "Own learning rows" on public.%I', table_name);
    execute format('create policy "Own learning rows" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', table_name);
  end loop;
end
$$;
