import { pageDraftSchema, type PageDraft } from './schema';
import type { ActionResult, SaveStatus } from './types';

const DEBOUNCE_MS = 800;
const RETRY_MS = 5000;

export const draftKey = (pageId: string) => `linkora-draft:${pageId}`;

export type StoredDraft = { baseRevision: number; draft: PageDraft };

/** The copy left on this device when the last save did not go through. */
export function readStoredDraft(storage: Storage, pageId: string): StoredDraft | null {
  try {
    const { baseRevision, draft } = JSON.parse(storage.getItem(draftKey(pageId)) ?? 'null');
    return { baseRevision, draft: pageDraftSchema.parse(draft) };
  } catch {
    return null;
  }
}

type AutosaveOptions = {
  pageId: string;
  revision: number;
  save: (pageId: string, expectedRevision: number, draft: PageDraft, editorId: string) => Promise<ActionResult<{ revision: number }>>;
  storage: Storage;
  onStatus: (status: SaveStatus) => void;
};

export function createAutosave({ pageId, revision, save, storage, onStatus }: AutosaveOptions) {
  const editorId = crypto.randomUUID();
  let pending: PageDraft | null = null;
  let running: Promise<void> | null = null;
  let blocked: 'conflict' | 'signed_out' | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const report = (status: SaveStatus) => {
    if (!disposed) onStatus(status);
  };

  function keepLocally(draft: PageDraft) {
    try {
      storage.setItem(draftKey(pageId), JSON.stringify({ baseRevision: revision, draft }));
    } catch {
      // Storage may be full or disabled; the draft is still in memory
    }
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!disposed) timer = setTimeout(send, delay);
  }

  async function saveUntilDone() {
    while (pending && !blocked) {
      const draft = pending;
      pending = null;
      report('saving');
      const result = await save(pageId, revision, draft, editorId).catch(() => ({ ok: false, error: 'unavailable' }) as const);

      if (result.ok) {
        revision = result.data.revision;
        if (pending) keepLocally(pending);
        else storage.removeItem(draftKey(pageId));
        continue;
      }

      pending ??= draft;
      if (result.error === 'conflict' || result.error === 'signed_out') {
        blocked = result.error;
        return report(result.error);
      }
      // Sending an invalid draft again would fail the same way; the next edit triggers a new save
      if (result.error === 'invalid') return report('unsaved');
      schedule(RETRY_MS);
      return report('retrying');
    }
    if (!pending) report('saved');
  }

  function send(): Promise<void> {
    clearTimeout(timer);
    running ??= saveUntilDone().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    change(draft: PageDraft) {
      pending = draft;
      keepLocally(draft);
      if (blocked) return;
      if (!running) {
        report('unsaved');
        schedule(DEBOUNCE_MS);
      }
    },
    /** Saves now. Returns the saved revision, or null when something is left unsaved. */
    async flush(): Promise<number | null> {
      await send();
      return pending || blocked ? null : revision;
    },
    /** Continues after the owner signs in again. */
    resume() {
      if (blocked === 'signed_out') {
        blocked = null;
        void send();
      }
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}

export type Autosave = ReturnType<typeof createAutosave>;
