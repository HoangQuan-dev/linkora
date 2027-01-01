begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'thu@example.com'), ('00000000-0000-0000-0000-0000000000e2', 'nam@example.com');
insert into public.pages (id, owner_id, title, theme) values
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'Thu', '{}'),
  ('10000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e2', 'Nam', '{}');

create function pg_temp.add_file(page text, slot int, owner text) returns void language sql as $$
  insert into public.knowledge_files (page_id, slot, name, path) values (page::uuid, slot, 'a.pdf', owner || '/' || gen_random_uuid())
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}';
select pg_temp.add_file('10000000-0000-0000-0000-0000000000e2', 1, '00000000-0000-0000-0000-0000000000e2');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
select is((select count(*)::int from public.knowledge_files), 0, 'an owner does not see the files of others');
select lives_ok($$ select pg_temp.add_file('10000000-0000-0000-0000-0000000000e1', slot, '00000000-0000-0000-0000-0000000000e1') from generate_series(1, 3) slot $$, 'three files are fine');
select throws_ok($$ select pg_temp.add_file('10000000-0000-0000-0000-0000000000e1', 4, '00000000-0000-0000-0000-0000000000e1') $$, '23514', null, 'a fourth is refused');
select throws_ok($$ select pg_temp.add_file('10000000-0000-0000-0000-0000000000e2', 2, '00000000-0000-0000-0000-0000000000e1') $$, '42501', null, 'nor can files be added to another page');
delete from public.knowledge_files where slot = 3;
select throws_ok($$ select pg_temp.add_file('10000000-0000-0000-0000-0000000000e1', 3, '00000000-0000-0000-0000-0000000000e2') $$, '42501', null, 'or point at the file of someone else');
select throws_ok('select * from public.knowledge_chunks', '42501', null, 'owners cannot read chunks');
select throws_ok('select * from public.conversations', '42501', null, 'owners cannot read conversations yet');
select throws_ok('select * from public.messages', '42501', null, 'nor messages');
select lives_ok($$ insert into public.blocks values ('10000000-0000-0000-0000-0000000000e1', gen_random_uuid(), 'ai', '{}', 1, true) $$, 'one AI block is fine');
select throws_ok($$ insert into public.blocks values ('10000000-0000-0000-0000-0000000000e1', gen_random_uuid(), 'ai', '{}', 2, true) $$, '23505', null, 'a second is refused');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.messages', '42501', null, 'visitors cannot read messages');
select throws_ok('select * from public.knowledge_files', '42501', null, 'nor files');

reset role;
set local role linkora_ai;
select lives_ok('select id, username from public.pages', 'the AI service finds pages');
select throws_ok('select title from public.pages', '42501', null, 'but not their drafts');
select throws_ok('select * from public.blocks', '42501', null, 'nor draft blocks');
select throws_ok('select * from public.users', '42501', null, 'nor accounts');
select throws_ok($$ update public.pages set username = 'x' $$, '42501', null, 'and cannot change a page');
select throws_ok($$ insert into public.events (page_id, type) values ('10000000-0000-0000-0000-0000000000e1', 'view') $$, '42501', null, 'or invent views');

select * from finish();
rollback;
