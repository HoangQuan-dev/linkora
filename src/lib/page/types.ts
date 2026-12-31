import type { PageDraft } from './schema';

export type ActionError = 'signed_out' | 'conflict' | 'invalid' | 'username_taken' | 'username_required' | 'unavailable';
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export type OwnerPage = {
  pageId: string;
  username: string | null;
  revision: number;
  publishedVersion: number | null;
  hasUnpublishedChanges: boolean;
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
