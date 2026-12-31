begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ba@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'bo@example.com');
insert into public.pages (id, owner_id, title, theme) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'Ba', '{}'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'Bo', '{}');

create function pg_temp.take() returns boolean language sql as $$
  select public.take_draft_command('10000000-0000-0000-0000-0000000000a1')
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*) from generate_series(1, 30) where pg_temp.take()), 30::bigint, 'the owner may ask 30 times a day');
select is(pg_temp.take(), false, 'and not once more');
select throws_ok($$ select public.take_draft_command('10000000-0000-0000-0000-0000000000a2') $$, 'P0001', 'page_not_found', 'nor for the page of someone else');
select throws_ok($$ select * from public.draft_usage $$, '42501', null, 'the owner cannot read the counter');
select throws_ok($$ update public.draft_usage set commands = 0 $$, '42501', null, 'or set it back');

reset role;
select is((select commands from public.draft_usage where page_id = '10000000-0000-0000-0000-0000000000a1'), 30, 'a refused command is not counted');
select is((select count(*) from public.draft_usage where page_id = '10000000-0000-0000-0000-0000000000a2'), 0::bigint, 'the other page used nothing');
update public.draft_usage set day = day - 1 where page_id = '10000000-0000-0000-0000-0000000000a1';

set local role authenticated;
select is(pg_temp.take(), true, 'the next day starts again');
reset role;
select is((select commands from public.draft_usage where page_id = '10000000-0000-0000-0000-0000000000a1'), 1, 'from one');
select is((select day from public.draft_usage where page_id = '10000000-0000-0000-0000-0000000000a1'), (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'and the day is that of Vietnam');

select ok(not has_function_privilege('anon', 'public.take_draft_command(uuid)', 'execute'), 'visitors cannot ask');

select * from finish();
rollback;
