import { expect, it } from 'vitest';
import { emptyDraft } from './schema';
import { clickRate, topLinks } from './stats';

const draft = { ...emptyDraft(), blocks: [{ id: 'a', type: 'link' as const, isVisible: true, content: { title: 'GitHub', url: 'https://github.com/', icon: 'github' } }] };
const stats = (links: { blockId: string; clicks: number }[]) => ({ views: 0, clicks: 0, chats: 0, leads: 0, daily: [], links });

it('computes clicks per 100 views', () => {
  expect(clickRate(0, 0)).toBeNull();
  expect(clickRate(200, 50)).toBe(25);
});

it('finds clicked blocks in the draft and leaves deleted ones empty', () => {
  expect(topLinks(stats([{ blockId: 'a', clicks: 4 }]), draft)).toEqual([{ blockId: 'a', block: draft.blocks[0], clicks: 4 }]);
  expect(topLinks(stats([{ blockId: 'gone', clicks: 2 }]), draft)[0].block).toBeNull();
});
