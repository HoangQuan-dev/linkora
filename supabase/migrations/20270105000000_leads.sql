alter table public.messages drop constraint messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('answer', 'unsure', 'contact', 'lead'));
alter table public.events drop constraint events_type_check;
alter table public.events add constraint events_type_check check (type in ('view', 'click', 'chat', 'lead'));

-- Requests --------------------------------------------------------------------

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages (id) on delete cascade,
  -- Empty once the conversation is deleted after 90 days
  conversation_id uuid references public.conversations (id) on delete set null,
  -- Agreeing twice to the same summary creates one request
  confirmation_id uuid not null unique,
  answers jsonb not null check (jsonb_typeof(answers) = 'array'),
  name text check (char_length(name) <= 200),
  contact text not null check (char_length(contact) between 1 and 200),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  consented_at timestamptz not null default now(),
  email_attempts smallint not null default 0,
  email_tried_at timestamptz,
  emailed_at timestamptz
);
create index leads_page_idx on public.leads (page_id, consented_at desc);
create index leads_conversation_idx on public.leads (conversation_id);

alter table public.leads enable row level security;
revoke all on public.leads from public, anon, authenticated;
grant select, update (status) on public.leads to authenticated;
create policy "own leads" on public.leads for select to authenticated
  using (page_id in (select id from public.pages where owner_id = (select auth.uid())));
create policy "own lead status" on public.leads for update to authenticated
  using (page_id in (select id from public.pages where owner_id = (select auth.uid())));

-- The visitor agreed to share the conversation so far, not what follows
grant select (id, conversation_id, role, content, created_at) on public.messages to authenticated;
create policy "messages behind own leads" on public.messages for select to authenticated
  using (exists (select from public.leads where leads.conversation_id = messages.conversation_id and messages.created_at <= leads.consented_at));

grant select, insert, update (emailed_at) on public.leads to linkora_ai;
create policy "ai saves leads" on public.leads for all to linkora_ai using (true) with check (true);
drop policy "ai counts chats" on public.events;
create policy "ai counts chats and leads" on public.events for insert to linkora_ai with check (type in ('chat', 'lead'));

-- The conversation holds the same personal details, so it goes too
create function public.delete_lead(p_lead_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  conversation uuid;
begin
  delete from public.leads
  where id = p_lead_id and page_id in (select id from public.pages where owner_id = auth.uid())
  returning conversation_id into conversation;
  if not found then raise exception 'lead_not_found'; end if;
  delete from public.conversations where id = conversation;
end $$;
revoke execute on function public.delete_lead from public, anon;
grant execute on function public.delete_lead to authenticated;

-- One row for each page with requests its owner was not told about
create function public.claim_lead_emails() returns table (page_id uuid, email text, title text, new_leads int, lead_ids uuid[])
language sql security definer set search_path = '' as $$
  with due as (
    select id from public.leads
    where emailed_at is null and email_attempts < 5
      -- Another run may be sending these right now
      and (email_tried_at is null or email_tried_at < now() - interval '1 minute')
    for update skip locked
  ), claimed as (
    update public.leads set email_attempts = email_attempts + 1, email_tried_at = now()
    where id in (select id from due)
    returning leads.id, leads.page_id
  )
  select pages.id, users.email::text, pages.title, count(*)::int, array_agg(claimed.id)
  from claimed join public.pages on pages.id = claimed.page_id join auth.users on users.id = pages.owner_id
  where users.email is not null
  group by pages.id, users.email
$$;
revoke execute on function public.claim_lead_emails from public, anon, authenticated;
grant execute on function public.claim_lead_emails to linkora_ai;

-- Paused conversations --------------------------------------------------------

-- LangGraph creates and upgrades its own tables in here
create schema ai_state authorization linkora_ai;

create or replace function public.delete_old_chats() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.conversations where updated_at < now() - interval '90 days';
  delete from public.chat_usage where day < current_date - 2;
  if to_regclass('ai_state.checkpoints') is not null then
    delete from ai_state.checkpoints where thread_id not in (select id::text from public.conversations);
    delete from ai_state.checkpoint_blobs where thread_id not in (select id::text from public.conversations);
    delete from ai_state.checkpoint_writes where thread_id not in (select id::text from public.conversations);
  end if;
end $$;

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
    'leads', (select count(*) from recent where type = 'lead'),
    'daily', (select jsonb_agg(jsonb_build_object('date', day, 'views', views, 'clicks', clicks) order by day) from daily),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('blockId', block_id, 'clicks', clicks) order by clicks desc), '[]') from links)
  ) into result;
  return result;
end $$;
