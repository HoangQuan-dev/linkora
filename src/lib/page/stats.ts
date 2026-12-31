import type { PageDraft } from './schema';
import type { PageStats } from './types';

/** Clicks per 100 views, or null before the first view. */
export function clickRate(views: number, clicks: number): number | null {
  return views === 0 ? null : (clicks / views) * 100;
}

/** A null block was deleted after it was clicked. */
export function topLinks(stats: PageStats, draft: PageDraft) {
  const blocks = new Map(draft.blocks.map((block) => [block.id, block]));
  return stats.links.slice(0, 5).map(({ blockId, clicks }) => ({ blockId, block: blocks.get(blockId) ?? null, clicks }));
}
