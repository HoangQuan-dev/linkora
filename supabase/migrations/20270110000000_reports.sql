-- What visitors say is wrong with a page. Nothing is kept about who says it.
create table public.page_reports (
  id bigint generated always as identity primary key,
  page_id uuid not null references public.pages (id) on delete cascade,
  version_id uuid not null references public.page_versions (id) on delete cascade,
  reason text not null check (reason in ('scam', 'impersonation', 'inappropriate', 'other')),
  details text not null check (char_length(details) <= 500),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index page_reports_open_idx on public.page_reports (page_id) where resolved_at is null;
alter table public.page_reports enable row level security;
revoke all on public.page_reports from public, anon, authenticated;

-- False when no such page is published
create function public.report_page(p_username text, p_reason text, p_details text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  page public.pages;
begin
  select * into page from public.pages
  where lower(username) = lower(p_username) and published_version_id is not null and hidden_at is null;
  if not found then return false; end if;
  -- More than an operator needs to take a look, and nobody can fill the table
  if (select count(*) from public.page_reports where page_id = page.id and resolved_at is null) < 20 then
    insert into public.page_reports (page_id, version_id, reason, details)
    values (page.id, page.published_version_id, p_reason, p_details);
  end if;
  return true;
end $$;

create function public.admin_resolve_reports(p_page_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  update public.page_reports set resolved_at = now() where page_id = p_page_id and resolved_at is null;
end $$;

create or replace function public.admin_set_page_hidden(p_page_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  update public.pages set hidden_at = case when p_reason is not null then now() end, hidden_reason = p_reason where id = p_page_id;
  if not found then raise exception 'page_not_found'; end if;
  if p_reason is not null then perform public.admin_resolve_reports(p_page_id); end if;
end $$;

revoke execute on function public.report_page, public.admin_resolve_reports from public, anon, authenticated;
grant execute on function public.report_page to anon, authenticated;
grant execute on function public.admin_resolve_reports to authenticated;
