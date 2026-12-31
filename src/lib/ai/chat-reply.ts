import { z } from 'zod';

export const MESSAGE_LIMIT = 1000;

const sourceSchema = z.object({ title: z.string(), blockId: z.string().nullable(), pageNumber: z.number().nullable() });
const kindSchema = z.enum(['answer', 'unsure', 'contact']);
const answerSchema = z.object({ kind: kindSchema, text: z.string(), sources: z.array(sourceSchema) });
const errorSchema = z.object({ reason: z.enum(['limit_visitor', 'limit_page', 'unavailable', 'timeout', 'failed']) });

export const chatHistorySchema = z.object({
  available: z.boolean(),
  messages: z.array(z.object({ role: z.enum(['visitor', 'ai']), text: z.string(), sources: z.array(sourceSchema) })),
});

export type ChatSource = z.infer<typeof sourceSchema>;
export type ChatMessage = z.infer<typeof chatHistorySchema>['messages'][number];
export type ChatError = z.infer<typeof errorSchema>['reason'];
export type ChatReply = { ok: true; answer: z.infer<typeof answerSchema> } | { ok: false; reason: ChatError };

/** Waits for the end of the stream, which holds one checked answer or one error. */
export async function readChatReply(response: Response): Promise<ChatReply> {
  if (!response.ok) return { ok: false, reason: 'unavailable' };
  try {
    for (const event of (await response.text()).split('\n\n')) {
      const [, name, data] = /^event: (\w+)\ndata: (.*)$/.exec(event) ?? [];
      if (name === 'answer') return { ok: true, answer: answerSchema.parse(JSON.parse(data)) };
      if (name === 'error') return { ok: false, reason: errorSchema.parse(JSON.parse(data)).reason };
    }
  } catch {
    // Reported below, like a stream that stops halfway
  }
  return { ok: false, reason: 'failed' };
}
