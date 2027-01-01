begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'operator@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'owner@example.com');
insert into public.operators (user_id) values ('00000000-0000-0000-0000-0000000000b1');
insert into public.pages (id, owner_id, title, theme, username, legacy_profile_id) values
  ('10000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2', 'Owner', '{}', 'test-hidden-page', '50000000-0000-0000-0000-0000000000b2');

create function pg_temp.sign_in(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true)
$$;

set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
select is(public.publish_page('10000000-0000-0000-0000-0000000000b2', 0), 1, 'the owner publishes');
select is(public.is_operator(), false, 'an owner is no operator');
select throws_ok($$ select public.admin_set_page_hidden('10000000-0000-0000-0000-0000000000b2', 'x') $$, 'P0001', 'not_operator', 'and cannot hide a page');
select throws_ok($$ select * from public.operators $$, '42501', null, 'nor see who is one');
select throws_ok($$ insert into public.operators values ('00000000-0000-0000-0000-0000000000b2') $$, '42501', null, 'nor become one');
select throws_ok($$ update public.pages set hidden_at = null $$, '42501', null, 'nor change whether the page is hidden');
select throws_ok($$ update public.pages set hidden_reason = null $$, '42501', null, 'nor the reason');

select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b1');
select is(public.is_operator(), true, 'an operator is one');
select throws_ok($$ select public.admin_set_page_hidden('10000000-0000-0000-0000-0000000000b2', '') $$, '23514', null, 'hiding needs a reason');
select throws_ok($$ select public.admin_set_page_hidden(gen_random_uuid(), 'x') $$, 'P0001', 'page_not_found', 'and a page');
select lives_ok($$ select public.admin_set_page_hidden('10000000-0000-0000-0000-0000000000b2', 'Scam') $$, 'an operator hides a page');
select is((select count(*) from public.pages), 0::bigint, 'but still cannot read pages of others');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is(public.get_published_page('test-hidden-page'), null, 'visitors do not find it');
select is(public.get_username_by_legacy_id('50000000-0000-0000-0000-0000000000b2'), null, 'nor through the old address');
select is(public.record_event('test-hidden-page', 'view'), false, 'nothing is counted');
select throws_ok('select public.is_operator()', '42501', null, 'visitors cannot ask who is an operator');
select throws_ok($$ select public.admin_set_page_hidden('10000000-0000-0000-0000-0000000000b2', null) $$, '42501', null, 'or show a page');

reset role;
set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b2');
select is((select hidden_reason from public.pages), 'Scam', 'the owner reads the reason');
select is(public.save_draft('10000000-0000-0000-0000-0000000000b2', 0, '{"title":"Better","bio":"","avatarUrl":"","theme":{},"blocks":[]}'), 1, 'can correct the page');
select is(public.publish_page('10000000-0000-0000-0000-0000000000b2', 1), 2, 'and publish it');
select is(public.get_published_page('test-hidden-page'), null, 'which does not open it again');

select pg_temp.sign_in('00000000-0000-0000-0000-0000000000b1');
select lives_ok($$ select public.admin_set_page_hidden('10000000-0000-0000-0000-0000000000b2', null) $$, 'the operator does that');
select is(public.get_published_page('test-hidden-page') #>> '{page,title}', 'Better', 'and visitors get the newest version');
select is(public.get_username_by_legacy_id('50000000-0000-0000-0000-0000000000b2'), 'test-hidden-page', 'also through the old address');

select * from finish();
rollback;
