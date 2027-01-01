begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'operator@example.com'),
  ('00000000-0000-0000-0000-0000000000c2', 'owner@example.com');
insert into public.operators (user_id) values ('00000000-0000-0000-0000-0000000000c1');
insert into public.pages (id, owner_id, title, theme, username) values
  ('10000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'Owner', '{}', 'test-reported-page');
create function pg_temp.sign_in(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.open_reports() returns bigint language sql security definer as $$
  select count(*) from public.page_reports where page_id = '10000000-0000-0000-0000-0000000000c2' and resolved_at is null
$$;

set local role anon;
select is(public.report_page('test-reported-page', 'scam', ''), false, 'a page that is not published cannot be reported');
set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000c2');
select public.publish_page('10000000-0000-0000-0000-0000000000c2', 0);

set local role anon;
select is(public.report_page('Test-Reported-Page', 'scam', 'Asks for a deposit'), true, 'a visitor reports a page');
select throws_ok($$ select public.report_page('test-reported-page', 'ugly', '') $$, '23514', null, 'with one of the known reasons');
select throws_ok($$ select public.report_page('test-reported-page', 'scam', repeat('x', 501)) $$, '23514', null, 'and at most 500 characters');
select throws_ok('select * from public.page_reports', '42501', null, 'visitors cannot read reports');
select is((select count(*) from generate_series(1, 25) where public.report_page('test-reported-page', 'other', '')), 25::bigint, 'many reports are all accepted');
select is(pg_temp.open_reports(), 20::bigint, 'but only 20 are kept');

reset role;
select is((select version_id from public.page_reports where reason = 'scam' and page_id = '10000000-0000-0000-0000-0000000000c2'),
  (select published_version_id from public.pages where id = '10000000-0000-0000-0000-0000000000c2'), 'a report remembers the version');

set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000c2');
select throws_ok('select * from public.page_reports', '42501', null, 'the owner cannot read reports');
select throws_ok($$ select public.admin_resolve_reports('10000000-0000-0000-0000-0000000000c2') $$, 'P0001', 'not_operator', 'or close them');

select pg_temp.sign_in('00000000-0000-0000-0000-0000000000c1');
select lives_ok($$ select public.admin_resolve_reports('10000000-0000-0000-0000-0000000000c2') $$, 'an operator closes them');
select is(pg_temp.open_reports(), 0::bigint, 'all at once');
select is(public.report_page('test-reported-page', 'impersonation', ''), true, 'later reports are new');
select is(pg_temp.open_reports(), 1::bigint, 'and kept');
select public.admin_set_page_hidden('10000000-0000-0000-0000-0000000000c2', 'Scam');
select is(pg_temp.open_reports(), 0::bigint, 'hiding the page closes its reports');
select is(public.report_page('test-reported-page', 'scam', ''), false, 'a hidden page cannot be reported');
select public.admin_set_page_hidden('10000000-0000-0000-0000-0000000000c2', null);
select is(pg_temp.open_reports(), 0::bigint, 'showing it again opens none');

set local role anon;
select throws_ok($$ select public.admin_resolve_reports('10000000-0000-0000-0000-0000000000c2') $$, '42501', null, 'visitors cannot close reports');

select * from finish();
rollback;
