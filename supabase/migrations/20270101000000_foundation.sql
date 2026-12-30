-- Tables ---------------------------------------------------------------------

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  username text,
  full_name text,
  avatar_url text,
  subscription_tier text not null default 'free' check (subscription_tier in ('free', 'pro', 'business')),
  subscription_status text not null default 'active' check (subscription_status in ('active', 'inactive', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.users (id) on delete cascade,
  username text check (username ~* '^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$'),
  title text not null check (char_length(title) between 1 and 80),
  bio text not null default '' check (char_length(bio) <= 500),
  avatar_url text not null default '' check (char_length(avatar_url) <= 2048),
  theme jsonb not null,
  revision int not null default 0,
  published_version_id uuid,
  published_revision int,
  legacy_profile_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index pages_username_key on public.pages (lower(username));

create table public.blocks (
  page_id uuid not null references public.pages (id) on delete cascade,
  id uuid not null,
  type text not null check (type in ('link')),
  content jsonb not null,
  position int not null check (position between 1 and 50),
  is_visible boolean not null,
  primary key (page_id, id),
  check (type <> 'link' or content ->> 'url' ~* '^(https?|mailto|tel):')
);

create table public.page_versions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages (id) on delete cascade,
  version_number int not null,
  snapshot jsonb not null,
  published_at timestamptz not null default now(),
  unique (page_id, version_number),
  unique (page_id, id)
);

-- Composite, so a page can only point to its own version
alter table public.pages add foreign key (id, published_version_id) references public.page_versions (page_id, id);

create table public.events (
  id bigint generated always as identity primary key,
  page_id uuid not null references public.pages (id) on delete cascade,
  block_id uuid,
  type text not null check (type in ('view', 'click')),
  created_at timestamptz not null default now()
);
create index events_page_created_idx on public.events (page_id, created_at);

-- Accounts -------------------------------------------------------------------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email) values (new.id, coalesce(new.email, '')) on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.users (id, email) select id, coalesce(email, '') from auth.users on conflict (id) do nothing;

-- Access ---------------------------------------------------------------------

alter table public.users enable row level security;
alter table public.pages enable row level security;
alter table public.blocks enable row level security;
alter table public.page_versions enable row level security;
alter table public.events enable row level security;

-- Supabase grants everything by default; start from nothing
revoke all on public.users, public.pages, public.blocks, public.page_versions, public.events from public, anon, authenticated;

grant select on public.users, public.pages, public.blocks, public.page_versions, public.events to authenticated;
grant insert (owner_id, title, theme) on public.pages to authenticated;
grant update (username, title, bio, avatar_url, theme, revision, published_version_id, published_revision, legacy_profile_id, updated_at)
  on public.pages to authenticated;
grant insert, delete on public.blocks to authenticated;
grant insert on public.page_versions to authenticated;

create policy "own account" on public.users for select to authenticated using (id = (select auth.uid()));
create policy "own page" on public.pages for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own blocks" on public.blocks for all to authenticated
  using (page_id in (select id from public.pages where owner_id = (select auth.uid())))
  with check (page_id in (select id from public.pages where owner_id = (select auth.uid())));
create policy "own versions" on public.page_versions for all to authenticated
  using (page_id in (select id from public.pages where owner_id = (select auth.uid())))
  with check (page_id in (select id from public.pages where owner_id = (select auth.uid())));
create policy "own events" on public.events for select to authenticated
  using (page_id in (select id from public.pages where owner_id = (select auth.uid())));

-- Owner functions: run as the caller, so the policies above apply ------------

create function public.save_draft(p_page_id uuid, p_expected_revision int, p_draft jsonb) returns int
language plpgsql set search_path = '' as $$
declare
  new_revision int;
begin
  update public.pages set
    title = p_draft ->> 'title',
    bio = p_draft ->> 'bio',
    avatar_url = p_draft ->> 'avatarUrl',
    theme = p_draft -> 'theme',
    revision = revision + 1,
    updated_at = now()
  where id = p_page_id and revision = p_expected_revision
  returning revision into new_revision;

  if new_revision is null then
    if exists (select from public.pages where id = p_page_id) then
      raise exception 'revision_conflict';
    end if;
    raise exception 'page_not_found';
  end if;

  delete from public.blocks where page_id = p_page_id;
  insert into public.blocks (page_id, id, type, content, position, is_visible)
  select p_page_id, (block ->> 'id')::uuid, block ->> 'type', block -> 'content', index, (block ->> 'isVisible')::boolean
  from jsonb_array_elements(p_draft -> 'blocks') with ordinality as item (block, index);

  return new_revision;
end $$;

create function public.publish_page(p_page_id uuid) returns int
language plpgsql set search_path = '' as $$
declare
  page public.pages;
  live public.page_versions;
  new_snapshot jsonb;
begin
  select * into page from public.pages where id = p_page_id for update;
  if not found then raise exception 'page_not_found'; end if;
  if page.username is null then raise exception 'username_required'; end if;

  select jsonb_build_object(
    'title', page.title, 'bio', page.bio, 'avatarUrl', page.avatar_url, 'theme', page.theme,
    'blocks', coalesce(jsonb_agg(
      jsonb_build_object('id', id, 'type', type, 'isVisible', true, 'content', content) order by position
    ), '[]'))
  into new_snapshot
  from public.blocks where page_id = p_page_id and is_visible;

  select * into live from public.page_versions where id = page.published_version_id;
  if live.snapshot is distinct from new_snapshot then
    insert into public.page_versions (page_id, version_number, snapshot)
    values (p_page_id, coalesce(live.version_number, 0) + 1, new_snapshot)
    returning * into live;
  end if;

  update public.pages set published_version_id = live.id, published_revision = revision where id = p_page_id;
  return live.version_number;
end $$;

create function public.get_page_stats(p_page_id uuid, p_days int, p_timezone text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  today date := (now() at time zone p_timezone)::date;
  first_day date := today - p_days + 1;
  result jsonb;
begin
  if p_days not in (7, 30, 90) then raise exception 'invalid_days'; end if;
  if not exists (select from public.pages where id = p_page_id) then raise exception 'page_not_found'; end if;

  with recent as (
    select type, block_id, (created_at at time zone p_timezone)::date as day
    from public.events
    where page_id = p_page_id and created_at >= first_day::timestamp at time zone p_timezone
  ), daily as (
    select first_day + n as day,
      (select count(*) from recent where recent.day = first_day + n and type = 'view') as views,
      (select count(*) from recent where recent.day = first_day + n and type = 'click') as clicks
    from generate_series(0, p_days - 1) as n
  ), links as (
    select block_id, count(*) as clicks from recent where type = 'click' group by block_id
  )
  select jsonb_build_object(
    'views', (select count(*) from recent where type = 'view'),
    'clicks', (select count(*) from recent where type = 'click'),
    'daily', (select jsonb_agg(jsonb_build_object('date', day, 'views', views, 'clicks', clicks) order by day) from daily),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('blockId', block_id, 'clicks', clicks) order by clicks desc), '[]') from links)
  ) into result;
  return result;
end $$;

-- Visitor functions: the only way in without an account ----------------------

create function public.get_published_page(p_username text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pageId', p.id, 'username', lower(p.username), 'version', v.version_number, 'page', v.snapshot)
  from public.pages p
  join public.page_versions v on v.id = p.published_version_id
  where lower(p.username) = lower(p_username)
$$;

create function public.get_username_by_legacy_id(p_legacy_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select lower(username) from public.pages where legacy_profile_id = p_legacy_id and published_version_id is not null
$$;

create function public.record_event(p_username text, p_type text, p_block_id uuid default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  published jsonb := public.get_published_page(p_username);
begin
  if published is null then return false; end if;
  if p_type = 'view' then
    p_block_id := null;
  elsif p_type is distinct from 'click' or p_block_id is null
    or not published #> '{page,blocks}' @> jsonb_build_array(jsonb_build_object('id', p_block_id)) then
    return false;
  end if;

  insert into public.events (page_id, block_id, type) values ((published ->> 'pageId')::uuid, p_block_id, p_type);
  return true;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.save_draft, public.publish_page, public.get_page_stats to authenticated;
grant execute on function public.get_published_page, public.get_username_by_legacy_id, public.record_event to anon, authenticated;
