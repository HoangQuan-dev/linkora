-- What operators see. Every function checks the caller itself; nothing here returns drafts, requests or conversations.
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  return jsonb_build_object(
    'openReports', (select count(*) from public.page_reports where resolved_at is null),
    'pages', (select count(*) from public.pages),
    'hidden', (select count(*) from public.pages where hidden_at is not null)
  );
end $$;

-- 50 pages from p_offset on. The title is the published one, so an unpublished page has none
create function public.admin_list_pages(p_search text, p_only text, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  return (
    with known as (
      select p.id, lower(p.username) as username, v.snapshot ->> 'title' as title, u.email, p.created_at,
        case when p.hidden_at is not null then 'hidden' when v.id is null then 'unpublished' else 'live' end as state,
        (select count(*) from public.page_reports r where r.page_id = p.id and r.resolved_at is null) as reports
      from public.pages p
      join public.users u on u.id = p.owner_id
      left join public.page_versions v on v.id = p.published_version_id
    ), found as (
      select *, row_number() over (order by reports > 0 desc, created_at desc, id) as place from known
      where position(lower(trim(p_search)) in lower(concat_ws(' ', username, title, email))) > 0
        and (p_only <> 'reported' or reports > 0) and (p_only <> 'hidden' or state = 'hidden')
    )
    select jsonb_build_object(
      'total', count(*),
      'pages', coalesce(jsonb_agg(
        jsonb_build_object('id', id, 'username', username, 'title', title, 'email', email, 'state', state, 'reports', reports) order by place
      ) filter (where place > p_offset and place <= p_offset + 50), '[]')
    ) from found
  );
end $$;

create function public.admin_get_page(p_page_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  select jsonb_build_object(
    'id', p.id, 'username', lower(p.username), 'email', u.email, 'createdAt', p.created_at,
    'hiddenAt', p.hidden_at, 'hiddenReason', p.hidden_reason, 'publishedAt', v.published_at, 'published', v.snapshot,
    'views', (select count(*) from public.events e where e.page_id = p.id and e.type = 'view' and e.created_at > now() - interval '30 days'),
    'aiMessages', (select coalesce(sum(requests), 0) from public.ai_usage a where a.page_id = p.id and a.kind = 'chat' and a.day > current_date - 30),
    'reports', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'reason', r.reason, 'details', r.details, 'createdAt', r.created_at, 'isOlderVersion', r.version_id <> p.published_version_id
      ) order by r.id desc), '[]')
      from public.page_reports r where r.page_id = p.id and r.resolved_at is null
    )
  ) into result
  from public.pages p
  join public.users u on u.id = p.owner_id
  left join public.page_versions v on v.id = p.published_version_id
  where p.id = p_page_id;
  if result is null then raise exception 'page_not_found'; end if;
  return result;
end $$;

create function public.admin_ai_usage(p_days int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  return jsonb_build_object(
    'daily', (
      select jsonb_agg(jsonb_build_object('date', d.day::date, 'tokens', coalesce(a.tokens, 0)) order by d.day)
      from generate_series(today - (p_days - 1), today, interval '1 day') as d (day)
      left join (select day, sum(input_tokens + output_tokens) as tokens from public.ai_usage group by day) a on a.day = d.day::date
    ),
    'pages', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'username', username, 'requests', requests, 'tokens', tokens) order by tokens desc, id), '[]')
      from (
        select p.id, lower(p.username) as username, sum(a.requests) as requests, sum(a.input_tokens + a.output_tokens) as tokens
        from public.ai_usage a join public.pages p on p.id = a.page_id
        where a.day > today - p_days group by p.id order by tokens desc, p.id limit 10
      ) most
    )
  );
end $$;

create function public.admin_list_invites() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_operator() then raise exception 'not_operator'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'email', i.email, 'createdAt', i.created_at, 'hasAccount', exists (select from auth.users u where lower(u.email) = i.email)
    ) order by i.created_at desc, i.email), '[]')
    from public.invites i
  );
end $$;

revoke execute on function public.admin_overview, public.admin_list_pages, public.admin_get_page, public.admin_ai_usage, public.admin_list_invites
  from public, anon, authenticated;
grant execute on function public.admin_overview, public.admin_list_pages, public.admin_get_page, public.admin_ai_usage, public.admin_list_invites
  to authenticated;
