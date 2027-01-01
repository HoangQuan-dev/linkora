-- What the AI used, for each page and day in Vietnam
create table public.ai_usage (
  day date not null,
  page_id uuid not null references public.pages (id) on delete cascade,
  kind text not null check (kind in ('chat', 'draft')),
  requests int not null,
  input_tokens bigint not null,
  output_tokens bigint not null,
  primary key (day, page_id, kind)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public, anon, authenticated;
grant select, insert, update on public.ai_usage to linkora_ai;
create policy "ai counts its use" on public.ai_usage for all to linkora_ai using (true) with check (true);

create or replace function public.delete_old_chats() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.conversations where updated_at < now() - interval '90 days';
  delete from public.chat_usage where day < current_date - 2;
  delete from public.ai_usage where day < current_date - 90;
  if to_regclass('ai_state.checkpoints') is not null then
    delete from ai_state.checkpoints where thread_id not in (select id::text from public.conversations);
    delete from ai_state.checkpoint_blobs where thread_id not in (select id::text from public.conversations);
    delete from ai_state.checkpoint_writes where thread_id not in (select id::text from public.conversations);
  end if;
end $$;
