-- Commands sent to the block assistant. One row a page, which starts again on a new day.
create table public.draft_usage (
  page_id uuid primary key references public.pages (id) on delete cascade,
  day date not null,
  commands int not null
);
alter table public.draft_usage enable row level security;
revoke all on public.draft_usage from public, anon, authenticated;

-- Counts one command of the owner; false when today's are used up
create function public.take_draft_command(p_page_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if not exists (select from public.pages where id = p_page_id and owner_id = auth.uid()) then
    raise exception 'page_not_found';
  end if;
  insert into public.draft_usage as used (page_id, day, commands) values (p_page_id, today, 1)
  on conflict (page_id) do update set
    day = today,
    commands = case when used.day = today then used.commands + 1 else 1 end
  where used.day <> today or used.commands < 30;
  return found;
end $$;
revoke execute on function public.take_draft_command from public, anon, authenticated;
grant execute on function public.take_draft_command to authenticated;
