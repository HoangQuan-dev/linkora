begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'operator@example.com'),
  ('00000000-0000-0000-0000-0000000000d2', 'owner@example.com');
insert into public.operators (user_id) values ('00000000-0000-0000-0000-0000000000d1');
create function pg_temp.sign_in(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true)
$$;

set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000d1');
select lives_ok($$ insert into public.invites (email) values ('test-lan@example.com'), ('owner@example.com') $$, 'an operator invites people');
select is((select count(*) from public.invites where email = 'test-lan@example.com'), 1::bigint, 'and sees the invites');
select throws_ok($$ insert into public.invites (email) values ('Lan@Example.com') $$, '23514', null, 'addresses are kept in small letters');
select throws_ok($$ select public.only_invited('{}') $$, '42501', null, 'the hook is not for operators');

select pg_temp.sign_in('00000000-0000-0000-0000-0000000000d2');
select is((select count(*) from public.invites), 0::bigint, 'an owner sees no invites');
select throws_ok($$ insert into public.invites (email) values ('friend@example.com') $$, '42501', null, 'nor adds one');
delete from public.invites;

set local role anon;
select throws_ok('select * from public.invites', '42501', null, 'visitors cannot read invites');
select throws_ok($$ select public.only_invited('{}') $$, '42501', null, 'nor call the hook');

reset role;
select ok(has_function_privilege('supabase_auth_admin', 'public.only_invited(jsonb)', 'execute'), 'Supabase Auth may call the hook');
select is(public.only_invited('{"user": {"email": "Test-Lan@Example.com"}}'), '{}'::jsonb, 'an invited address may sign up, whatever its case');
select is(public.only_invited('{"user": {"email": "test-unknown@example.com"}}') #>> '{error,message}', 'not_invited', 'another address may not');
select is(public.only_invited('{"user": {"email": "test-unknown@example.com"}}') #>> '{error,http_code}', '403', 'and gets status 403');
select is(public.only_invited('{"user": {"phone": "0900000000"}}') #>> '{error,message}', 'not_invited', 'nor somebody without an address');

select is((select count(*) from public.invites where email = 'owner@example.com'), 1::bigint, 'the owner removed nothing');
set local role authenticated;
select pg_temp.sign_in('00000000-0000-0000-0000-0000000000d1');
select lives_ok($$ delete from public.invites where email = 'owner@example.com' $$, 'an operator removes an invite');
reset role;
select is((select count(*) from auth.users where email = 'owner@example.com'), 1::bigint, 'the account stays');

select * from finish();
rollback;
