begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'owner@example.com');
insert into public.pages (id, owner_id, title, theme) values
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'Owner', '{}');
insert into public.ai_usage (day, page_id, kind, requests, input_tokens, output_tokens) values
  (current_date, '10000000-0000-0000-0000-0000000000e1', 'chat', 1, 10, 5),
  (current_date - 91, '10000000-0000-0000-0000-0000000000e1', 'chat', 1, 10, 5);

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000e1", "role": "authenticated"}';
select throws_ok('select * from public.ai_usage', '42501', null, 'owners cannot read what the AI used');
select throws_ok('delete from public.ai_usage', '42501', null, 'nor change it');
set local role linkora_ai;
select throws_ok('delete from public.ai_usage', '42501', null, 'the AI service only adds to it');
reset role;
select throws_ok($$ insert into public.ai_usage values (current_date, '10000000-0000-0000-0000-0000000000e1', 'index', 1, 1, 1) $$, '23514', null, 'only known kinds');
select public.delete_old_chats();
select is((select count(*) from public.ai_usage where page_id = '10000000-0000-0000-0000-0000000000e1'), 1::bigint, 'after 90 days it is deleted');

select * from finish();
rollback;
