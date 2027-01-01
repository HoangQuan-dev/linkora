import { expect, it } from 'vitest';
import { blockTitle } from './block-title';
import { readLegacyPage } from './legacy-import';
import { pageDraftSchema, emptyDraft } from './schema';

const ID = '30000000-0000-4000-8000-000000000001';
const link = (overrides: object = {}) => ({ id: crypto.randomUUID(), title: 'GitHub', url: 'https://github.com', icon: 'github', isActive: true, order: 0, ...overrides });
const storeWith = (profile: object) =>
  JSON.stringify({
    state: { currentProfile: { id: ID, title: 'Lan', bio: 'Hi', avatarUrl: '', theme: { ...emptyDraft().theme, isDarkMode: false }, links: [], ...profile } },
    version: 0,
  });

it('finds nothing in a missing, broken or untouched store', () => {
  expect(readLegacyPage(null)).toBeNull();
  expect(readLegacyPage('{broken')).toBeNull();
  expect(readLegacyPage('{}')).toBeNull();
  expect(readLegacyPage(storeWith({ title: 'Your Name', bio: 'Welcome to my link in bio page!' }))).toBeNull();
});

it('keeps order and visibility, and counts links it cannot use', () => {
  const result = readLegacyPage(storeWith({
    links: [link({ title: 'Second', isActive: false, order: 1 }), link({ title: 'First', order: 0 }), link({ url: 'javascript:alert(1)', order: 2 })],
  }));
  expect(result?.legacyProfileId).toBe(ID);
  expect(result?.draft.blocks.map((block) => [blockTitle(block), block.isVisible])).toEqual([['First', true], ['Second', false]]);
  expect(result?.skippedLinks).toBe(1);
  expect(pageDraftSchema.safeParse(result?.draft).success).toBe(true);
});

it('repairs values that break the new rules', () => {
  const result = readLegacyPage(storeWith({ title: '', bio: 'x'.repeat(900), avatarUrl: 'nope', theme: { primaryColor: 'red' }, links: Array.from({ length: 60 }, (_, order) => link({ order })) }));
  expect(pageDraftSchema.safeParse(result?.draft).success).toBe(true);
  expect(result?.skippedLinks).toBe(10);
});
