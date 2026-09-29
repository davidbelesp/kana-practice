-- Run before releasing /useful-links. Mutations are serialized per authenticated owner.
create table if not exists public.user_links (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  url text not null check (char_length(url) <= 2048 and url ~ '^https?://[^/[:space:]\\]+'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null check (char_length(btrim(description)) between 1 and 240),
  color text not null check (color in ('lime','orange','blue','teal','pink','purple','red','neutral')),
  icon text not null check (icon in ('link','globe','bookOpen','languages','graduationCap','pencil','notebookPen','layers','headphones','play','target','lightbulb')),
  tag text check (tag in ('grammar','vocabulary','kanji','kana','practice','tutorial','test','other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

alter table public.user_links enable row level security;
drop policy if exists "Users read their own links" on public.user_links;
create policy "Users read their own links" on public.user_links for select to authenticated using ((select auth.uid()) = user_id);
-- Deny direct writes so callers cannot bypass the transactional capacity check.
revoke all on public.user_links from anon, authenticated;
grant select on public.user_links to authenticated;

create or replace function public.mutate_user_links(p_user_id uuid, p_action text, p_links jsonb default '[]'::jsonb)
returns setof public.user_links
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  item jsonb;
  link_id uuid;
begin
  if owner_id is null or p_user_id is distinct from owner_id then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('create','update','delete','import','clear') then
    raise exception 'invalid_action';
  end if;
  if p_links is null or jsonb_typeof(p_links) <> 'array' then raise exception 'invalid_links'; end if;
  if jsonb_array_length(p_links) > 15 then raise exception 'links_limit'; end if;
  if p_action in ('create','update','delete') and jsonb_array_length(p_links) <> 1 then raise exception 'invalid_links'; end if;

  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  if p_action = 'clear' then
    delete from public.user_links where user_id = owner_id;
  else
    for item in select value from jsonb_array_elements(p_links) loop
      link_id := (item->>'id')::uuid;
      if link_id is null then raise exception 'invalid_link_id'; end if;
      if p_action = 'delete' then
        update public.user_links set deleted_at = clock_timestamp(), updated_at = clock_timestamp()
          where user_id = owner_id and id = link_id and deleted_at is null;
      elsif p_action = 'update' then
        update public.user_links set url = item->>'url', name = btrim(item->>'name'), description = btrim(item->>'description'),
          color = item->>'color', icon = item->>'icon', tag = item->>'tag', updated_at = clock_timestamp()
          where user_id = owner_id and id = link_id and deleted_at is null;
        if not found then raise exception 'link_missing'; end if;
      else
        -- Keep tombstones: retrying a previously imported/deleted ID must never resurrect it.
        if not exists (select 1 from public.user_links where user_id = owner_id and id = link_id) then
          if (select count(*) from public.user_links where user_id = owner_id and deleted_at is null) >= 15 then
            raise exception 'links_limit';
          end if;
          insert into public.user_links(user_id,id,url,name,description,color,icon,tag,created_at)
            values(owner_id,link_id,item->>'url',btrim(item->>'name'),btrim(item->>'description'),item->>'color',item->>'icon',item->>'tag',
              case when p_action = 'import' then coalesce((item->>'createdAt')::timestamptz, clock_timestamp()) else clock_timestamp() end);
        end if;
      end if;
    end loop;
  end if;
  return query select * from public.user_links where user_id = owner_id and deleted_at is null order by created_at, id;
end;
$$;

revoke all on function public.mutate_user_links(uuid,text,jsonb) from public, anon;
grant execute on function public.mutate_user_links(uuid,text,jsonb) to authenticated;
