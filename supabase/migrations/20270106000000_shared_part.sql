-- A visitor sees the conversation since the page was last published, so that is all they agree to share
alter table public.leads add column shared_from timestamptz not null default '-infinity';

drop policy "messages behind own leads" on public.messages;
create policy "messages behind own leads" on public.messages for select to authenticated
  using (exists (
    select from public.leads
    where leads.conversation_id = messages.conversation_id
      and messages.created_at > leads.shared_from and messages.created_at <= leads.consented_at
  ));
