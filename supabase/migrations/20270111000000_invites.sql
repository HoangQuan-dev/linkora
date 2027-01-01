-- Who may create an account while Linkora is in a trial
create table public.invites (
  email text primary key check (email = lower(trim(email)) and char_length(email) between 3 and 320),
  created_at timestamptz not null default now()
);
alter table public.invites enable row level security;
revoke all on public.invites from public, anon, authenticated;
grant select, insert, delete on public.invites to authenticated;
create policy "Operators manage invites" on public.invites for all to authenticated
  using ((select public.is_operator())) with check ((select public.is_operator()));

-- Supabase Auth asks this before it creates an account; see the hook in config.jsonc
create function public.only_invited(event jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select from public.invites where email = lower(trim(event #>> '{user,email}'))) then '{}'::jsonb
    else jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'not_invited'))
  end
$$;

revoke execute on function public.only_invited from public, anon, authenticated;
grant execute on function public.only_invited to supabase_auth_admin;
