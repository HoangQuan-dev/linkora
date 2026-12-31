import { z } from 'zod';
import { blockSchema } from './blocks';
import { GRADIENT_DIRECTIONS, THEME_PRESETS } from './themes';

export const MAX_BLOCKS = 50;
export const LIMITS = { title: 80, bio: 500, url: 2048 } as const;

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const themeSchema = z.object({
  primaryColor: color,
  backgroundColor: color,
  textColor: color,
  cardColor: color,
  backgroundGradient: z.object({ from: color, to: color, direction: z.enum(GRADIENT_DIRECTIONS) }).optional(),
});

export const pageDraftSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  bio: z.string().max(LIMITS.bio),
  avatarUrl: z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(LIMITS.url)]),
  theme: themeSchema,
  blocks: z
    .array(blockSchema)
    .max(MAX_BLOCKS)
    .refine((blocks) => new Set(blocks.map((block) => block.id)).size === blocks.length)
    .refine((blocks) => blocks.filter((block) => block.type === 'ai').length <= 1),
});

export const publishedPageSchema = z.object({
  pageId: z.uuid(),
  username: z.string(),
  version: z.number().int().positive(),
  page: pageDraftSchema,
});

export type Theme = z.infer<typeof themeSchema>;
export type PageDraft = z.infer<typeof pageDraftSchema>;
export type PublishedPage = z.infer<typeof publishedPageSchema>;

export function emptyDraft(): PageDraft {
  return { title: '', bio: '', avatarUrl: '', theme: THEME_PRESETS[0].theme, blocks: [] };
}
