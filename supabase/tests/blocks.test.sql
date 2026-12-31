begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'hoa@example.com');
insert into public.pages (id, owner_id, title, theme) values
  ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c', 'Hoa', '{}');

create function pg_temp.draft(types text[]) returns jsonb language sql as $$
  select jsonb_build_object('title', 'Hoa', 'bio', '', 'avatarUrl', '', 'theme', '{}'::jsonb, 'blocks', (
    select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'type', type, 'isVisible', true, 'content', '{"url":"https://example.com/"}'::jsonb))
    from unnest(types) as type))
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';
select lives_ok(
  $$ select public.save_draft('10000000-0000-0000-0000-00000000000c', 0, pg_temp.draft(array['link','social','text','image','service','faq','custom'])) $$,
  'every block type can be saved');
select throws_ok(
  $$ select public.save_draft('10000000-0000-0000-0000-00000000000c', 1, pg_temp.draft(array['html'])) $$,
  '23514', null, 'an unknown block type is refused');

select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('page-images', '00000000-0000-0000-0000-00000000000c/a') $$,
  'an owner adds a picture to their own folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('page-images', '00000000-0000-0000-0000-00000000000a/a') $$,
  '42501', null, 'but not to the folder of someone else');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('page-images', '00000000-0000-0000-0000-00000000000c/b') $$,
  '42501', null, 'a visitor cannot add pictures');
reset role;
select ok((select public from storage.buckets where id = 'page-images'), 'pictures open without signing in');

select * from finish();
rollback;
