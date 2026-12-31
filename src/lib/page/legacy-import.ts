import { z } from 'zod';
import { getIconForUrl, normalizeUrl } from '@/lib/links';
import { BLOCK_LIMITS, type BlockData } from './blocks';
import { emptyDraft, LIMITS, MAX_BLOCKS, pageDraftSchema, type PageDraft } from './schema';

export const LEGACY_STORE_KEY = 'linkora-store';
export const LEGACY_IMPORT_KEY = 'linkora-legacy-import';

const text = z.string().catch('');
const legacyStoreSchema = z.object({
  state: z.object({
    currentProfile: z.object({
      id: z.uuid(),
      title: text,
      bio: text,
      avatarUrl: text,
      theme: z.unknown(),
      links: z.array(z.object({ title: text, url: text, icon: text, isActive: z.boolean().catch(true), order: z.number().catch(0) })).catch([]),
    }),
  }),
});

export type LegacyPage = { legacyProfileId: string; draft: PageDraft; skippedLinks: number };

/** Reads the page that older versions kept only in this browser. */
export function readLegacyPage(raw: string | null): LegacyPage | null {
  let json: unknown;
  try {
    json = JSON.parse(raw ?? 'null');
  } catch {
    return null;
  }
  const parsed = legacyStoreSchema.safeParse(json);
  if (!parsed.success) return null;

  const profile = parsed.data.state.currentProfile;
  if (profile.title === 'Your Name' && profile.links.length === 0) return null;

  const blocks = [...profile.links]
    .sort((a, b) => a.order - b.order)
    .flatMap((link): BlockData[] => {
      const url = normalizeUrl(link.url);
      const title = link.title.trim().slice(0, BLOCK_LIMITS.title);
      if (!url || !title) return [];
      return [{ id: crypto.randomUUID(), type: 'link', isVisible: link.isActive, content: { title, url, icon: link.icon || getIconForUrl(url) } }];
    })
    .slice(0, MAX_BLOCKS);

  const { avatarUrl, theme } = pageDraftSchema.shape;
  const draft: PageDraft = {
    title: profile.title.trim().slice(0, LIMITS.title) || 'Linkora',
    bio: profile.bio.slice(0, LIMITS.bio),
    avatarUrl: avatarUrl.catch('').parse(profile.avatarUrl),
    theme: theme.catch(emptyDraft().theme).parse(profile.theme),
    blocks,
  };
  return { legacyProfileId: profile.id, draft, skippedLinks: profile.links.length - blocks.length };
}
