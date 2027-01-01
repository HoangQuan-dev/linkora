begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000d', 'an@example.com');
insert into public.pages (id, owner_id, title, theme) values
  ('10000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000d', 'An', '{}');

create function pg_temp.save(revision int, title text, editor uuid) returns int language sql as $$
  select public.save_draft('10000000-0000-0000-0000-00000000000d', revision,
    jsonb_build_object('title', title, 'bio', '', 'avatarUrl', '', 'theme', '{}'::jsonb, 'blocks', '[]'::jsonb), editor)
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}';
select throws_ok($$ update public.pages set username = 'Admin' $$, '23514', null, 'a reserved name is refused by the database');
update public.pages set username = 'an-nguyen-test';

select is(pg_temp.save(0, 'A', '40000000-0000-0000-0000-000000000001'), 1, 'an editor saves');
select is(pg_temp.save(0, 'B', '40000000-0000-0000-0000-000000000001'), 2, 'and may repeat a save whose reply was lost');
select throws_ok($$ select pg_temp.save(1, 'C', '40000000-0000-0000-0000-000000000002') $$, 'P0001', 'revision_conflict', 'another editor may not');
select throws_ok($$ select pg_temp.save(1, 'C', null) $$, 'P0001', 'revision_conflict', 'nor may an unnamed one');
select throws_ok($$ select public.publish_page('10000000-0000-0000-0000-00000000000d', 1) $$, 'P0001', 'revision_conflict', 'an older view of the page cannot be published');
select is(public.publish_page('10000000-0000-0000-0000-00000000000d', 2), 1, 'the current one can');

select * from finish();
rollback;
