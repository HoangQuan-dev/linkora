import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAutosave, draftKey, readStoredDraft } from './autosave';
import { emptyDraft, type PageDraft } from './schema';
import type { ActionResult, SaveStatus } from './types';

const PAGE = 'page-1';
const draft = (title: string): PageDraft => ({ ...emptyDraft(), title });

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  } as Storage;
}

type SaveResult = ActionResult<{ revision: number }>;

function setup(...results: SaveResult[]) {
  const storage = memoryStorage();
  const statuses: SaveStatus[] = [];
  let revision = 0;
  const save = vi.fn<(pageId: string, revision: number, draft: PageDraft) => Promise<SaveResult>>(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return results.shift() ?? { ok: true, data: { revision: ++revision } };
  });
  const autosave = createAutosave({ pageId: PAGE, revision: 0, save, storage, onStatus: (s) => statuses.push(s) });
  return { autosave, save, storage, statuses, stored: () => readStoredDraft(storage, PAGE) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('autosave', () => {
  it('turns quick changes into one save of the last draft', async () => {
    const { autosave, save } = setup();
    for (const title of ['a', 'b', 'c', 'd', 'e']) {
      autosave.change(draft(title));
      await vi.advanceTimersByTimeAsync(150);
    }
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(PAGE, 0, draft('e'), expect.any(String));
  });

  it('saves a change made during a save afterwards, on the new revision, without overlap', async () => {
    const { autosave, save } = setup();
    autosave.change(draft('a'));
    await vi.advanceTimersByTimeAsync(850);
    autosave.change(draft('b'));
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(save.mock.calls.map(([, revision, value]) => [revision, value.title])).toEqual([[0, 'a'], [1, 'b']]);
  });

  it('keeps a local copy when the server is unavailable and retries after 5 seconds', async () => {
    const { autosave, save, statuses, stored } = setup({ ok: false, error: 'unavailable' });
    autosave.change(draft('a'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(statuses.at(-1)).toBe('retrying');
    expect(stored()).toEqual({ baseRevision: 0, draft: draft('a') });
    await vi.advanceTimersByTimeAsync(5200);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe('saved');
    expect(stored()).toBeNull();
  });

  it('treats a rejected request like an unavailable server', async () => {
    const { autosave, save, statuses } = setup();
    save.mockRejectedValueOnce(new Error('offline'));
    autosave.change(draft('a'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(statuses.at(-1)).toBe('retrying');
  });

  it('stops after a conflict and keeps the local copy', async () => {
    const { autosave, save, statuses, stored } = setup({ ok: false, error: 'conflict' });
    autosave.change(draft('a'));
    await vi.advanceTimersByTimeAsync(1000);
    autosave.change(draft('b'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe('conflict');
    expect(stored()?.draft.title).toBe('b');
    expect(await autosave.flush()).toBeNull();
  });

  it('waits for sign-in, then sends the kept draft', async () => {
    const { autosave, save, statuses, stored } = setup({ ok: false, error: 'signed_out' });
    autosave.change(draft('a'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(statuses.at(-1)).toBe('signed_out');
    expect(stored()?.draft.title).toBe('a');
    autosave.resume();
    await vi.advanceTimersByTimeAsync(200);
    expect(save).toHaveBeenLastCalledWith(PAGE, 0, draft('a'), expect.any(String));
    expect(statuses.at(-1)).toBe('saved');
  });

  it('flush resolves only once the newest change is saved', async () => {
    const { autosave, save } = setup();
    autosave.change(draft('a'));
    await vi.advanceTimersByTimeAsync(850);
    autosave.change(draft('b'));
    const flushed = autosave.flush();
    await vi.advanceTimersByTimeAsync(300);
    expect(await flushed).toBe(2);
    expect(save.mock.calls.at(-1)?.[2].title).toBe('b');
  });

  it('flush reports a failed save', async () => {
    const { autosave } = setup({ ok: false, error: 'unavailable' });
    autosave.change(draft('a'));
    const flushed = autosave.flush();
    await vi.advanceTimersByTimeAsync(200);
    expect(await flushed).toBeNull();
    autosave.dispose();
  });

  it('ignores a broken stored copy', () => {
    const { storage, stored } = setup();
    storage.setItem(draftKey(PAGE), '{broken');
    expect(stored()).toBeNull();
  });
});
