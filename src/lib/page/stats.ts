import type { PageDraft } from './schema';
import type { PageStats } from './types';

/** Clicks per 100 views, or null before the first view. */
export function clickRate(views: number, clicks: number): number | null {
  return views === 0 ? null : (clicks / views) * 100;
}

/** A null title means the link was deleted after it was clicked. */
export function topLinks(stats: PageStats, draft: PageDraft) {
  const titles = new Map(draft.blocks.map((block) => [block.id, block.content.title]));
  return stats.links.slice(0, 5).map(({ blockId, clicks }) => ({ blockId, title: titles.get(blockId) ?? null, clicks }));
}
