begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Two accounts, each with a page
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'lan@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'minh@example.com');
insert into public.pages (id, owner_id, title, theme) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Lan', '{}'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Minh', '{}');

create function pg_temp.draft(title text) returns jsonb language sql as $$
  select jsonb_build_object('title', title, 'bio', '', 'avatarUrl', '', 'theme', '{}'::jsonb, 'blocks', jsonb_build_array(
    jsonb_build_object('id', '20000000-0000-0000-0000-000000000001', 'type', 'link', 'isVisible', true,
      'content', '{"title":"GitHub","url":"https://github.com/","icon":"github"}'::jsonb),
    jsonb_build_object('id', '20000000-0000-0000-0000-000000000002', 'type', 'link', 'isVisible', false,
      'content', '{"title":"Secret","url":"https://example.com/","icon":"link"}'::jsonb)))
$$;

select is((select count(*)::int from public.users where email in ('lan@example.com', 'minh@example.com')), 2, 'a new account gets a users row');

-- Visitor
set local role anon;
select throws_ok('select * from public.users', '42501', null, 'anon cannot read users');
select throws_ok('select * from public.pages', '42501', null, 'anon cannot read pages');
select throws_ok('select * from public.blocks', '42501', null, 'anon cannot read blocks');
select throws_ok('select * from public.page_versions', '42501', null, 'anon cannot read page_versions');
select throws_ok('select * from public.events', '42501', null, 'anon cannot read events');
select throws_ok($$ select public.publish_page('10000000-0000-0000-0000-00000000000a', 0) $$, '42501', null, 'anon cannot publish');

-- Lan
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select results_eq('select title from public.pages', array['Lan'], 'an owner reads only their own page');
select is_empty($$ update public.pages set title = 'x' where id = '10000000-0000-0000-0000-00000000000b' returning id $$, 'an owner changes no other page');
select throws_ok($$ update public.users set subscription_tier = 'pro' $$, '42501', null, 'a user cannot change their plan');
select throws_ok($$ update public.users set subscription_status = 'active' $$, '42501', null, 'a user cannot change their plan status');

select is(public.save_draft('10000000-0000-0000-0000-00000000000a', 0, pg_temp.draft('First')), 1, 'the first save returns revision 1');
select throws_ok($$ select public.save_draft('10000000-0000-0000-0000-00000000000a', 0, pg_temp.draft('Stale')) $$, 'P0001', 'revision_conflict', 'an old revision is refused');
select is((select title from public.pages), 'First', 'a refused save leaves the data unchanged');
select throws_ok($$ select public.save_draft('10000000-0000-0000-0000-00000000000b', 0, pg_temp.draft('x')) $$, 'P0001', 'page_not_found', 'saving another page fails');

select throws_ok($$ select public.publish_page('10000000-0000-0000-0000-00000000000a', 1) $$, 'P0001', 'username_required', 'publishing needs a username');
update public.pages set username = 'Quan';
select is(public.publish_page('10000000-0000-0000-0000-00000000000a', 1), 1, 'the first publish is version 1');
select is(public.publish_page('10000000-0000-0000-0000-00000000000a', 1), 1, 'publishing again without edits keeps the version');
select is((select count(*)::int from public.page_versions), 1, 'and stores one version');
select is(jsonb_array_length(public.get_published_page('quan') #> '{page,blocks}'), 1, 'a hidden block is absent from the snapshot');
select is(public.save_draft('10000000-0000-0000-0000-00000000000a', 1, pg_temp.draft('Second')), 2, 'editing continues after publishing');
select is(public.get_published_page('QUAN') #>> '{page,title}', 'First', 'a later draft does not change the public page');

-- Minh
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
select throws_ok($$ update public.pages set username = 'quan' $$, '23505', null, 'a username is unique whatever its case');
select throws_ok($$ select public.get_page_stats('10000000-0000-0000-0000-00000000000a', 7, 'UTC') $$, 'P0001', 'page_not_found', 'stats of another page are refused');

-- Events
set local role anon;
select is(public.record_event('quan', 'click', '20000000-0000-0000-0000-000000000002'), false, 'a click on a hidden block is refused');
select is(public.record_event('quan', 'click', '20000000-0000-0000-0000-000000000001'), true, 'a click on a published block counts');
reset role;
select is((select count(*)::int from public.events where page_id = '10000000-0000-0000-0000-00000000000a'), 1, 'refused events write nothing');

insert into public.events (page_id, type, created_at) values
  ('10000000-0000-0000-0000-00000000000a', 'view', ((now() at time zone 'UTC')::date - 3 + time '18:00') at time zone 'UTC');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select is(jsonb_array_length(public.get_page_stats('10000000-0000-0000-0000-00000000000a', 7, 'Asia/Ho_Chi_Minh') -> 'daily'), 7, 'stats cover exactly 7 days');
select is(
  (select day ->> 'date' from jsonb_array_elements(public.get_page_stats('10000000-0000-0000-0000-00000000000a', 7, 'Asia/Ho_Chi_Minh') -> 'daily') day where (day ->> 'views')::int = 1),
  ((now() at time zone 'UTC')::date - 2)::text, '18:00 UTC counts on the next day in Vietnam');

select * from finish();
rollback;
