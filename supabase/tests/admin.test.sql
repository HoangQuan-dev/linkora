begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'operator@example.com'),
  ('00000000-0000-0000-0000-0000000000f2', 'zz-admin-owner@example.com');
insert into public.operators (user_id) values ('00000000-0000-0000-0000-0000000000f1');
insert into public.pages (id, owner_id, title, bio, theme, username) values
  ('10000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'Zz-Admin Shop', 'Published bio', '{}', 'zz-admin-shop');
create function pg_temp.sign_in(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true)
$$;

set local role anon;
select throws_ok('select public.admin_overview()', '42501', null, 'visitors: no overview');
select throws_ok($$ select public.admin_list_pages('', 'all', 0) $$, '42501', null, 'no list');
select throws_ok($$ select public.admin_get_page('10000000-0000-0000-0000-0000000000f2') $$, '42501', null, 'no page');
select throws_ok('select public.admin_ai_usage(30)', '42501', null, 'no AI usage');
select throws_ok('select public.admin_list_invites()', '42501', null, 'no invites');

set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000f2');
select throws_ok('select public.admin_overview()', 'P0001', 'not_operator', 'owners: no overview');
select throws_ok($$ select public.admin_list_pages('', 'all', 0) $$, 'P0001', 'not_operator', 'no list');
select throws_ok($$ select public.admin_get_page('10000000-0000-0000-0000-0000000000f2') $$, 'P0001', 'not_operator', 'not even their own page');
select throws_ok('select public.admin_ai_usage(30)', 'P0001', 'not_operator', 'no AI usage');
select throws_ok('select public.admin_list_invites()', 'P0001', 'not_operator', 'no invites');

select public.publish_page('10000000-0000-0000-0000-0000000000f2', 0);
select public.save_draft('10000000-0000-0000-0000-0000000000f2', 0, '{"title":"Secret draft","bio":"Secret bio","avatarUrl":"","theme":{},"blocks":[]}');
select public.report_page('zz-admin-shop', 'scam', 'First');

reset role;
insert into public.conversations (id, page_id, visitor_id) values
  ('60000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-0000000000f2', gen_random_uuid());
insert into public.messages (conversation_id, role, content) values ('60000000-0000-0000-0000-0000000000f2', 'visitor', 'Secret question');
insert into public.leads (page_id, conversation_id, confirmation_id, answers, name, contact) values
  ('10000000-0000-0000-0000-0000000000f2', '60000000-0000-0000-0000-0000000000f2', gen_random_uuid(), '[]', 'Secret name', '0900000000');
insert into public.events (page_id, type) values ('10000000-0000-0000-0000-0000000000f2', 'view');
insert into auth.users (id, email) select gen_random_uuid(), 'zz-many-' || n || '@example.com' from generate_series(1, 51) n;
insert into public.pages (owner_id, title, theme) select id, 'Private title', '{}' from public.users where email like 'zz-many-%';
insert into public.ai_usage (day, page_id, kind, requests, input_tokens, output_tokens)
select (now() at time zone 'Asia/Ho_Chi_Minh')::date - ago, '10000000-0000-0000-0000-0000000000f2', kind, 2, tokens, 1000000000
from (values (0, 'chat', 5000000000), (0, 'draft', 1000000000), (6, 'chat', 1000000000), (7, 'chat', 7000000000)) as used (ago, kind, tokens);
insert into public.invites (email) values ('zz-admin-owner@example.com'), ('zz-new@example.com');

set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000f1');
select ok((public.admin_overview() ->> 'openReports')::int >= 1, 'an operator sees how many reports are open');
select is(public.admin_list_pages('ZZ-admin-shop', 'all', 0) -> 'total', '1', 'finds a page by its address');
select is(public.admin_list_pages('zz-admin-owner@', 'all', 0) #>> '{pages,0,title}', 'Zz-Admin Shop', 'or email, and sees the published name');
select is(public.admin_list_pages('Secret draft', 'all', 0) -> 'total', '0', 'the draft is not searched');
select is(public.admin_list_pages('Private title', 'all', 0) -> 'total', '0', 'nor pages never published');
select is(public.admin_list_pages('100%', 'all', 0) -> 'total', '0', 'the search takes signs as they are');
select is(public.admin_list_pages('zz-', 'all', 0) #>> '{pages,0,username}', 'zz-admin-shop', 'reported pages come first');
select is(jsonb_array_length(public.admin_list_pages('zz-many-', 'all', 0) -> 'pages'), 50, 'a part has 50 pages');
select is(jsonb_array_length(public.admin_list_pages('zz-many-', 'all', 50) -> 'pages'), 1, 'the 51st is on the second part');
select is(public.admin_list_pages('zz-', 'reported', 0) -> 'total', '1', 'only reported pages');
select is(public.admin_list_pages('zz-', 'hidden', 0) -> 'total', '0', 'only hidden pages');

select is(public.admin_get_page('10000000-0000-0000-0000-0000000000f2') #>> '{published,bio}', 'Published bio', 'the page is the published one');
select ok(public.admin_get_page('10000000-0000-0000-0000-0000000000f2')::text not like '%Secret%', 'without draft, request or conversation');
select is(public.admin_get_page('10000000-0000-0000-0000-0000000000f2') -> 'views', '1', 'with its views');
select throws_ok('select public.admin_get_page(gen_random_uuid())', 'P0001', 'page_not_found', 'an unknown page');

select is(jsonb_array_length(public.admin_ai_usage(7) -> 'daily'), 7, 'one row for each day');
select ok((public.admin_ai_usage(7) #>> '{daily,6,tokens}')::bigint between 8000000000 and 8100000000, 'today is the last one, by the clock of Vietnam');
select is(public.admin_ai_usage(7) #> '{pages,0}', '{"id": "10000000-0000-0000-0000-0000000000f2", "username": "zz-admin-shop", "requests": 6, "tokens": 10000000000}', 'the page that used most, without the eighth day');
select is(
  (select jsonb_object_agg(i ->> 'email', i -> 'hasAccount') from jsonb_array_elements(public.admin_list_invites()) i where i ->> 'email' like 'zz-%'),
  '{"zz-admin-owner@example.com": true, "zz-new@example.com": false}', 'invites tell who has signed up');

select * from finish();
rollback;
