import { expect, test } from 'vitest';
import { missingFields, readDraftReply, type BlockDraft } from './block-drafts';

const service = (changes = {}): BlockDraft => ({
  type: 'service',
  content: { title: 'Gói 1', description: '', imageUrl: '', price: '', button: null, ...changes },
});
const reply = (blocks: object[], refused = 'none') =>
  readDraftReply(Response.json({ blocks: blocks.map((block) => ({ isTrimmed: false, ...block })), refused }));
const untrimmed = (drafts: BlockDraft[]) => drafts.map((draft) => ({ ...draft, isTrimmed: false }));

test('finds what the owner still has to fill in', () => {
  expect(missingFields(service())).toEqual([]);
  expect(missingFields({ type: 'link', content: { title: 'Web', url: '', icon: '' } })).toEqual(['url']);
  expect(missingFields({ type: 'faq', content: { items: [{ question: 'Bao lâu?', answer: '' }] } })).toEqual(['items.0.answer']);
  expect(missingFields({ type: 'text', content: { title: '', body: '' } })).toEqual(['']);
});

test('reads drafts and completes their addresses', async () => {
  const button = { label: 'Đặt lịch', url: '0901 234 567' };
  expect(await reply([service({ button }), { type: 'link', content: { title: 'Web', url: 'lan.vn', icon: '' } }])).toEqual({
    ok: true,
    refused: 'none',
    blocks: untrimmed([service({ button: { ...button, url: 'tel:0901234567' } }), { type: 'link', content: { title: 'Web', url: 'https://lan.vn/', icon: '' } }]),
  });
  expect(await reply([], 'picture')).toEqual({ ok: true, blocks: [], refused: 'picture' });
});

test('a draft may have empty fields', async () => {
  const drafts: BlockDraft[] = [
    { type: 'link', content: { title: '', url: '', icon: '' } },
    { type: 'social', content: { links: [{ url: '' }] } },
    { type: 'faq', content: { items: [{ question: '', answer: '' }] } },
    { type: 'text', content: { title: '', body: '' } },
    { type: 'custom', content: { title: '', imageUrl: '', imageAlt: '', body: '', buttons: [] } },
  ];
  expect(await reply(drafts)).toEqual({ ok: true, blocks: untrimmed(drafts), refused: 'none' });
  expect(await reply([{ ...service(), isTrimmed: true }])).toMatchObject({ blocks: [{ isTrimmed: true }] });
});

test.each([
  ['a dangerous address', [{ type: 'link', content: { title: 'x', url: 'javascript:alert(1)', icon: '' } }]],
  ['a kind the assistant does not make', [{ type: 'image', content: { images: [] } }]],
  ['a missing field', [{ type: 'link', content: { title: 'x', url: '' } }]],
  ['a wrong kind of value', [service({ price: 5 })]],
  ['a text that is too long', [service({ title: 'x'.repeat(101) })]],
  ['no rows', [{ type: 'faq', content: { items: [] } }]],
  ['too many blocks', Array.from({ length: 7 }, () => service())],
])('refuses %s', async (_, blocks) => {
  expect(await reply(blocks)).toEqual({ ok: false, reason: 'failed' });
});

test.each([
  [401, 'signed_out'],
  [429, 'limit'],
  [503, 'unavailable'],
  [404, 'failed'],
  [500, 'failed'],
])('status %i means %s', async (status, reason) => {
  expect(await readDraftReply(new Response(null, { status }))).toEqual({ ok: false, reason });
});

test('the ceiling of all pages is not the limit of this owner', async () => {
  expect(await readDraftReply(Response.json({ reason: 'ceiling' }, { status: 429 }))).toEqual({ ok: false, reason: 'ceiling' });
});

test('refuses what is not JSON', async () => {
  expect(await readDraftReply(new Response('<html>'))).toEqual({ ok: false, reason: 'failed' });
});
