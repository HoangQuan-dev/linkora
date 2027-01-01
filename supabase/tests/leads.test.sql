begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'mai@example.com'), ('00000000-0000-0000-0000-0000000000f2', 'huy@example.com');
insert into public.pages (id, owner_id, title, theme) values
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'Mai', '{}'),
  ('10000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'Huy', '{}');
-- Requests left by other tests or the demo must not be counted
update public.leads set emailed_at = now() where emailed_at is null;
insert into public.conversations (id, page_id, visitor_id) values
  ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000f1', gen_random_uuid()),
  ('20000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-0000000000f1', gen_random_uuid()),
  ('20000000-0000-0000-0000-0000000000f3', '10000000-0000-0000-0000-0000000000f2', gen_random_uuid());
insert into public.messages (conversation_id, role, content, created_at) values
  ('20000000-0000-0000-0000-0000000000f1', 'visitor', 'not on the screen any more', now() - interval '1 hour'),
  ('20000000-0000-0000-0000-0000000000f1', 'visitor', 'before', now() - interval '1 minute'),
  ('20000000-0000-0000-0000-0000000000f1', 'visitor', 'after', now() + interval '1 minute'),
  ('20000000-0000-0000-0000-0000000000f2', 'visitor', 'no request', now()),
  ('20000000-0000-0000-0000-0000000000f3', 'visitor', 'other page', now());

set local role linkora_ai;
select lives_ok($$ insert into public.leads (id, page_id, conversation_id, confirmation_id, answers, name, contact, shared_from) values
  ('30000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-0000000000f1',
    '40000000-0000-0000-0000-0000000000f1', '[]', 'An', '0901234567', now() - interval '10 minutes'),
  ('30000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-0000000000f2', '20000000-0000-0000-0000-0000000000f3',
    '40000000-0000-0000-0000-0000000000f2', '[]', null, 'b@example.com', now() - interval '10 minutes') $$, 'the AI service saves requests');
select throws_ok($$ insert into public.leads (page_id, confirmation_id, answers, contact) values
  ('10000000-0000-0000-0000-0000000000f1', '40000000-0000-0000-0000-0000000000f1', '[]', '0901234567') $$, '23505', null, 'one for each confirmation');
select throws_ok($$ update public.leads set contact = 'x' $$, '42501', null, 'and cannot change them');
select lives_ok($$ insert into public.events (page_id, type) values ('10000000-0000-0000-0000-0000000000f1', 'lead') $$, 'it counts requests');
select throws_ok($$ insert into public.events (page_id, type) values ('10000000-0000-0000-0000-0000000000f1', 'click') $$, '42501', null, 'but not clicks');
select lives_ok('create table ai_state.probe (id int)', 'it owns the place where conversations pause');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select results_eq('select contact from public.leads', array['0901234567'], 'an owner sees their own requests only');
select results_eq('select content from public.messages', array['before'], 'and the part of the conversation the visitor agreed to share');
select throws_ok('select model from public.messages', '42501', null, 'but not the costs');
select throws_ok($$ update public.leads set contact = 'x' $$, '42501', null, 'an owner cannot change the contact');
select throws_ok($$ update public.leads set answers = '[]' $$, '42501', null, 'nor the answers');
select throws_ok($$ insert into public.leads (page_id, confirmation_id, answers, contact) values
  ('10000000-0000-0000-0000-0000000000f1', gen_random_uuid(), '[]', 'x') $$, '42501', null, 'nor add a request');
select throws_ok($$ update public.leads set status = 'lost' $$, '23514', null, 'unknown statuses are refused');
update public.leads set status = 'contacted';
select is((public.get_page_stats('10000000-0000-0000-0000-0000000000f1', 7, 'UTC') ->> 'leads')::int, 1, 'statistics count requests');
select throws_ok('select * from public.claim_lead_emails()', '42501', null, 'owners cannot read addresses to write to');
select throws_ok('select * from ai_state.probe', '42501', null, 'nor paused conversations');
select throws_ok($$ select public.delete_lead('30000000-0000-0000-0000-0000000000f2') $$, 'P0001', 'lead_not_found', 'a request of someone else cannot be deleted');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.leads', '42501', null, 'visitors cannot read requests');
select throws_ok($$ select public.delete_lead('30000000-0000-0000-0000-0000000000f1') $$, '42501', null, 'nor delete them');

reset role;
select results_eq('select status from public.leads where page_id in (''10000000-0000-0000-0000-0000000000f1'', ''10000000-0000-0000-0000-0000000000f2'') order by id',
  array['contacted', 'new'], 'a status changes on the own page only');

insert into public.leads (page_id, confirmation_id, answers, contact) values ('10000000-0000-0000-0000-0000000000f1', gen_random_uuid(), '[]', '0901234568');
set local role linkora_ai;
select results_eq('select email, title, new_leads from public.claim_lead_emails() order by email',
  $$ values ('huy@example.com', 'Huy', 1), ('mai@example.com', 'Mai', 2) $$, 'one email for each page');
select is_empty('select * from public.claim_lead_emails()', 'not twice at the same time');
reset role;
update public.leads set email_tried_at = now() - interval '2 minutes';
select is((select count(*)::int from public.claim_lead_emails()), 2, 'again after a minute');
update public.leads set email_tried_at = now() - interval '2 minutes', email_attempts = 5;
select is_empty('select * from public.claim_lead_emails()', 'and never more than five times');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select lives_ok($$ select public.delete_lead('30000000-0000-0000-0000-0000000000f1') $$, 'an owner deletes a request');
reset role;
select is((select count(*)::int from public.conversations where id = '20000000-0000-0000-0000-0000000000f1'), 0, 'with its conversation');
select lives_ok('select public.delete_old_chats()', 'old chats can be removed whether or not a conversation ever paused');

select * from finish();
rollback;
