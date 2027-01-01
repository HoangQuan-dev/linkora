-- The people who run Linkora. Added by hand in the SQL editor; see docs/release.md.
create table public.operators (
  user_id uuid primary key references public.users (id) on delete cascade
);
alter table public.operators enable row level security;
revoke all on public.operators from public, anon, authenticated;

create function public.is_operator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.operators where user_id = auth.uid())
$$;

-- A hidden page is closed to visitors; its owner still sees and edits it but cannot change these two columns
alter table public.pages
  add column hidden_at timestamptz,
  add column hidden_reason text check (char_length(hidden_reason) between 1 and 500),
  add check ((hidden_at is null) = (hidden_reason is null));

-- Without a reason the page is shown again
create function public.admin_set_page_hidden(p_page_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  update public.pages set hidden_at = case when p_reason is not null then now() end, hidden_reason = p_reason where id = p_page_id;
  if not found then raise exception 'page_not_found'; end if;
end $$;

create or replace function public.get_published_page(p_username text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pageId', p.id, 'username', lower(p.username), 'version', v.version_number, 'page', v.snapshot)
  from public.pages p
  join public.page_versions v on v.id = p.published_version_id
  where lower(p.username) = lower(p_username) and p.hidden_at is null
$$;

create or replace function public.get_username_by_legacy_id(p_legacy_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select lower(username) from public.pages where legacy_profile_id = p_legacy_id and published_version_id is not null and hidden_at is null
$$;

grant select (hidden_at) on public.pages to linkora_ai;

revoke execute on function public.is_operator, public.admin_set_page_hidden from public, anon, authenticated;
grant execute on function public.is_operator, public.admin_set_page_hidden to authenticated;
