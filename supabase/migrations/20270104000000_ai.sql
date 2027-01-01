create extension if not exists vector with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_cron;

-- The block -------------------------------------------------------------------

alter table public.blocks drop constraint blocks_type_check;
alter table public.blocks add constraint blocks_type_check
  check (type in ('link', 'social', 'text', 'image', 'service', 'faq', 'custom', 'ai'));
create unique index blocks_one_ai_key on public.blocks (page_id) where type = 'ai';

alter table public.events drop constraint events_type_check;
alter table public.events add constraint events_type_check check (type in ('view', 'click', 'chat'));

-- Knowledge -------------------------------------------------------------------

create table public.knowledge_files (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages (id) on delete cascade,
  -- At most three files a page
  slot smallint not null check (slot between 1 and 3),
  name text not null check (char_length(name) between 1 and 200),
  path text not null unique,
  status text not null default 'waiting' check (status in ('waiting', 'ready', 'failed')),
  error text,
  created_at timestamptz not null default now(),
  unique (page_id, slot)
);

create table public.knowledge_indexes (
  page_id uuid primary key references public.pages (id) on delete cascade,
  version_id uuid not null references public.page_versions (id) on delete cascade,
  -- The newest run wins; a slower, older one may not replace its result
  run_id uuid not null,
  status text not null check (status in ('indexing', 'ready', 'failed')),
  updated_at timestamptz not null default now()
);

create table public.knowledge_chunks (
  id bigint generated always as identity primary key,
  page_id uuid not null references public.pages (id) on delete cascade,
  block_id uuid,
  file_id uuid references public.knowledge_files (id) on delete cascade,
  source_title text not null,
  page_number int,
  content text not null,
  -- Null when the whole page is short enough for the prompt
  embedding extensions.vector(768),
  words tsvector not null
);
create index knowledge_chunks_page_idx on public.knowledge_chunks (page_id);

-- Conversations ---------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages (id) on delete cascade,
  visitor_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_visitor_idx on public.conversations (page_id, visitor_id, updated_at desc);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('visitor', 'ai')),
  content text not null,
  kind text check (kind in ('answer', 'unsure', 'contact')),
  sources jsonb not null default '[]',
  model text,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, id);

create table public.chat_usage (
  page_id uuid not null references public.pages (id) on delete cascade,
  day date not null,
  visitor_id uuid not null,
  turns int not null,
  primary key (page_id, day, visitor_id)
);

create function public.delete_old_chats() returns void
language sql security definer set search_path = '' as $$
  delete from public.conversations where updated_at < now() - interval '90 days';
  delete from public.chat_usage where day < current_date - 2;
$$;
revoke execute on function public.delete_old_chats from public, anon, authenticated;
select cron.schedule('delete-old-chats', '0 19 * * *', 'select public.delete_old_chats()');

-- Access ----------------------------------------------------------------------

alter table public.knowledge_files enable row level security;
alter table public.knowledge_indexes enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.chat_usage enable row level security;
revoke all on public.knowledge_files, public.knowledge_indexes, public.knowledge_chunks, public.conversations, public.messages,
  public.chat_usage from public, anon, authenticated;

grant select, delete on public.knowledge_files to authenticated;
grant insert (page_id, slot, name, path) on public.knowledge_files to authenticated;
grant select on public.knowledge_indexes to authenticated;
create policy "own files" on public.knowledge_files for all to authenticated
  using (page_id in (select id from public.pages where owner_id = (select auth.uid())))
  with check (
    page_id in (select id from public.pages where owner_id = (select auth.uid()))
    and path like (select auth.uid())::text || '/%'
  );
create policy "own index" on public.knowledge_indexes for select to authenticated
  using (page_id in (select id from public.pages where owner_id = (select auth.uid())));

-- The AI service: reads what is published, writes only its own tables
do $$ begin
  if not exists (select from pg_roles where rolname = 'linkora_ai') then create role linkora_ai nologin; end if;
end $$;
grant linkora_ai to postgres;
grant usage on schema public, extensions to linkora_ai;
grant select (id, username, published_version_id) on public.pages to linkora_ai;
grant select on public.page_versions to linkora_ai;
grant select, update (status, error) on public.knowledge_files to linkora_ai;
grant select, insert, update, delete on public.knowledge_indexes, public.knowledge_chunks, public.conversations, public.messages,
  public.chat_usage to linkora_ai;
grant insert (page_id, type) on public.events to linkora_ai;

create policy "ai reads pages" on public.pages for select to linkora_ai using (true);
create policy "ai reads versions" on public.page_versions for select to linkora_ai using (true);
create policy "ai reads files" on public.knowledge_files for select to linkora_ai using (true);
create policy "ai reports on files" on public.knowledge_files for update to linkora_ai using (true);
create policy "ai indexes" on public.knowledge_indexes for all to linkora_ai using (true) with check (true);
create policy "ai chunks" on public.knowledge_chunks for all to linkora_ai using (true) with check (true);
create policy "ai conversations" on public.conversations for all to linkora_ai using (true) with check (true);
create policy "ai messages" on public.messages for all to linkora_ai using (true) with check (true);
create policy "ai usage" on public.chat_usage for all to linkora_ai using (true) with check (true);
create policy "ai counts chats" on public.events for insert to linkora_ai with check (type = 'chat');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('knowledge-files', 'knowledge-files', false, 10 * 1024 * 1024, array['application/pdf']);
create policy "own knowledge files" on storage.objects for all to authenticated
  using (bucket_id = 'knowledge-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'knowledge-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Statistics ------------------------------------------------------------------

create or replace function public.get_page_stats(p_page_id uuid, p_days int, p_timezone text) returns jsonb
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
    'chats', (select count(*) from recent where type = 'chat'),
    'daily', (select jsonb_agg(jsonb_build_object('date', day, 'views', views, 'clicks', clicks) order by day) from daily),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('blockId', block_id, 'clicks', clicks) order by clicks desc), '[]') from links)
  ) into result;
  return result;
end $$;
