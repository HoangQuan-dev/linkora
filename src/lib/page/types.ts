import type { PageDraft } from './schema';

export type ActionError = 'signed_out' | 'conflict' | 'invalid' | 'username_taken' | 'username_required' | 'unavailable';
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export const fail = (error: ActionError) => ({ ok: false, error }) as const;

export type OwnerPage = {
  pageId: string;
  username: string | null;
  revision: number;
  publishedVersion: number | null;
  hasUnpublishedChanges: boolean;
  /** Why visitors cannot open the page; null when they can. */
  hiddenReason: string | null;
  draft: PageDraft;
};

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'retrying' | 'signed_out' | 'conflict';

export type StatsDays = 7 | 30 | 90;
export type PageStats = {
  views: number;
  clicks: number;
  chats: number;
  leads: number;
  daily: { date: string; views: number; clicks: number }[];
  links: { blockId: string; clicks: number }[];
};

export type KnowledgeFile = {
  id: string;
  name: string;
  status: 'waiting' | 'ready' | 'failed';
  error: 'unreadable' | 'encrypted' | 'no_text' | 'too_long' | 'download' | null;
};
export type Knowledge = {
  /** outdated: a newer version is published than the one the AI has read. */
  state: 'off' | 'unpublished' | 'outdated' | 'indexing' | 'ready' | 'failed';
  files: KnowledgeFile[];
  /** Changes when a run starts and when it ends. */
  updatedAt: string | null;
};

export const LEAD_STATUSES = ['new', 'contacted', 'closed'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type Lead = {
  id: string;
  name: string | null;
  contact: string;
  answers: { question: string; answer: string }[];
  status: LeadStatus;
  consentedAt: string;
  /** False once the conversation is deleted. */
  hasConversation: boolean;
};
export type LeadMessage = { role: 'visitor' | 'ai'; text: string };
