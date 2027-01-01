import { z } from 'zod';
import { contentSchemas, tidyContent, type BlockContent, type BlockType } from '@/lib/page/blocks';

export const COMMAND_LIMIT = 1000;

const DRAFT_TYPES = ['link', 'social', 'text', 'service', 'faq', 'custom'] as const;
type DraftType = (typeof DRAFT_TYPES)[number];
export type BlockDraft = { [Type in DraftType]: { type: Type; content: BlockContent[Type] } }[DraftType];

/** `isTrimmed`: the AI wrote something the command does not say, and it was taken out. */
type AiDraft = BlockDraft & { isTrimmed: boolean };

const replySchema = z.object({
  blocks: z.array(z.object({ type: z.enum(DRAFT_TYPES), content: z.unknown(), isTrimmed: z.boolean() })).max(6),
  /** What the assistant could not make; there can be blocks as well. */
  refused: z.enum(['none', 'picture', 'ask_ai', 'unclear']),
});

export type DraftRefusal = z.infer<typeof replySchema>['refused'];
export type DraftError = 'signed_out' | 'limit' | 'ceiling' | 'unavailable' | 'failed';
export type DraftReply = { ok: true; blocks: AiDraft[]; refused: DraftRefusal } | { ok: false; reason: DraftError };

const ERRORS: Record<number, DraftError> = { 401: 'signed_out', 429: 'limit', 503: 'unavailable' };

const issuesOf = ({ type, content }: { type: BlockType; content: unknown }) => contentSchemas[type].safeParse(content).error?.issues ?? [];

/** Paths the owner must fill in before the block can be added; '' stands for the whole block. */
export const missingFields = (draft: { type: BlockType; content: unknown }) => issuesOf(draft).map(({ path }) => path.join('.'));

/** Empty fields are for the owner to fill in. Anything else that is wrong makes the draft unusable. */
function isUsable(draft: { type: DraftType; content: unknown }) {
  return issuesOf(draft).every(({ path, code }) => {
    if (path.length === 0) return code === 'custom';
    return path.reduce<unknown>((value, key) => (value as Record<PropertyKey, unknown>)[key], draft.content) === '';
  });
}

export async function readDraftReply(response: Response): Promise<DraftReply> {
  // The AI stopped for everyone, not only for this owner
  if (response.status === 429 && (await response.json().catch(() => null))?.reason === 'ceiling') return { ok: false, reason: 'ceiling' };
  if (!response.ok) return { ok: false, reason: ERRORS[response.status] ?? 'failed' };
  const reply = replySchema.safeParse(await response.json().catch(() => null));
  if (!reply.success) return { ok: false, reason: 'failed' };
  const blocks = reply.data.blocks.map((draft) => ({ ...draft, content: tidyContent(draft.content) }));
  if (!blocks.every(isUsable)) return { ok: false, reason: 'failed' };
  return { ok: true, blocks: blocks as AiDraft[], refused: reply.data.refused };
}
