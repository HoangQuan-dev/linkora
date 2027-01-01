-- Reserved words, also for requests that skip the app. Keep in step with src/lib/page/username.ts
alter table public.pages add constraint pages_username_reserved check (lower(username) not in (
  'admin', 'api', 'app', 'auth', 'login', 'signup', 'settings', 'help', 'support',
  'about', 'terms', 'privacy', 'linkora', 'www', 'u', 'profile'));

-- Which open editor saved last. When a reply gets lost, the same editor may save again on top of its own work.
alter table public.pages add column last_editor_id uuid;
grant update (last_editor_id) on public.pages to authenticated;

drop function public.save_draft(uuid, int, jsonb);
create function public.save_draft(p_page_id uuid, p_expected_revision int, p_draft jsonb, p_editor_id uuid default null) returns int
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
    last_editor_id = p_editor_id,
    updated_at = now()
  where id = p_page_id
    and (revision = p_expected_revision or (revision > p_expected_revision and last_editor_id = p_editor_id))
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

-- Publishes only the revision the owner is looking at
drop function public.publish_page(uuid);
create function public.publish_page(p_page_id uuid, p_expected_revision int) returns int
language plpgsql set search_path = '' as $$
declare
  page public.pages;
  live public.page_versions;
  new_snapshot jsonb;
begin
  select * into page from public.pages where id = p_page_id for update;
  if not found then raise exception 'page_not_found'; end if;
  if page.username is null then raise exception 'username_required'; end if;
  if page.revision <> p_expected_revision then raise exception 'revision_conflict'; end if;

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

revoke execute on function public.save_draft, public.publish_page from public, anon, authenticated;
grant execute on function public.save_draft, public.publish_page to authenticated;
