import { expect, it } from 'vitest';
import { blockTitle } from './block-title';
import { EMPTY_CONTENT } from './blocks';
import { emptyDraft, MAX_BLOCKS } from './schema';
import { createEditorStore } from './store';

const content = (title: string) => ({ title, url: 'https://example.com/', icon: 'link' });

function setup() {
  const store = createEditorStore({
    pageId: 'page-1', username: 'lan', revision: 0, publishedVersion: 1, hasUnpublishedChanges: false, hiddenReason: null, draft: emptyDraft(),
  });
  store.getState().addBlock('link', content('A'));
  store.getState().addBlock('link', content('B'));
  const titles = () => store.getState().draft.blocks.map(blockTitle);
  const id = (index: number) => store.getState().draft.blocks[index].id;
  return { store, titles, id };
}

it('adds, edits, hides, moves and deletes blocks', () => {
  const { store, titles, id } = setup();
  expect(titles()).toEqual(['A', 'B']);
  store.getState().updateBlock(id(0), content('A2'));
  expect(titles()).toEqual(['A2', 'B']);
  store.getState().toggleBlock(id(0));
  expect(store.getState().draft.blocks.map((block) => block.isVisible)).toEqual([false, true]);
  store.getState().moveBlock(id(0), 1);
  expect(titles()).toEqual(['B', 'A2']);
  store.getState().moveBlock(id(0), -1); // already first
  expect(titles()).toEqual(['B', 'A2']);
  store.getState().deleteBlock(id(0));
  expect(titles()).toEqual(['A2']);
});

it('puts a deleted block back where it was', () => {
  const { store, titles, id } = setup();
  const [first] = store.getState().draft.blocks;
  store.getState().deleteBlock(id(0));
  store.getState().restoreBlock(first, 0);
  expect(titles()).toEqual(['A', 'B']);
});

it('moves a block across others and keeps their order', () => {
  const { store, titles, id } = setup();
  store.getState().addBlock('text', { title: 'C', body: '' });
  store.getState().moveBlock(id(0), 2);
  expect(titles()).toEqual(['B', 'C', 'A']);
  store.getState().moveBlock(id(2), 3); // past the end
  expect(titles()).toEqual(['B', 'C', 'A']);
});

it('refuses to put a block back on a full page', () => {
  const { store, id } = setup();
  const [first] = store.getState().draft.blocks;
  store.getState().deleteBlock(id(0));
  while (store.getState().draft.blocks.length < MAX_BLOCKS) store.getState().addBlock('link', content('X'));
  store.getState().restoreBlock(first, 0);
  expect(store.getState().draft.blocks).toHaveLength(MAX_BLOCKS);
});

it('refuses to bring back an AI block when there is a new one', () => {
  const { store } = setup();
  const ai = { ...EMPTY_CONTENT.ai, greeting: 'Hi' };
  store.getState().addBlock('ai', ai);
  const first = store.getState().draft.blocks[2];
  store.getState().deleteBlock(first.id);
  store.getState().addBlock('ai', ai);
  store.getState().restoreBlock(first, 0);
  expect(store.getState().draft.blocks.filter(({ type }) => type === 'ai')).toHaveLength(1);
});

it('still counts an edit made while publishing as unpublished', () => {
  const { store } = setup();
  const sent = store.getState().draft;
  store.getState().updateProfile({ bio: 'typed during publish' });
  store.getState().setPublished(2, sent);
  expect(store.getState()).toMatchObject({ publishedVersion: 2, hasUnpublishedChanges: true });
  store.getState().setPublished(3, store.getState().draft);
  expect(store.getState().hasUnpublishedChanges).toBe(false);
});

it('marks a published page as changed after an edit', () => {
  const { store } = setup();
  expect(store.getState().hasUnpublishedChanges).toBe(true);
});

it('adds several blocks at once, or none when they do not all fit', () => {
  const { store, titles } = setup();
  const two = ['C', 'D'].map((title) => ({ id: crypto.randomUUID(), type: 'link' as const, isVisible: true, content: content(title) }));
  let changes = 0;
  store.subscribe(() => changes++);
  expect(store.getState().addBlocks(two)).toBe(true);
  expect(titles()).toEqual(['A', 'B', 'C', 'D']);
  expect(changes).toBe(1);

  while (store.getState().draft.blocks.length < MAX_BLOCKS - 1) store.getState().addBlock('link', content('X'));
  changes = 0;
  expect(store.getState().addBlocks(two)).toBe(false);
  expect(store.getState().draft.blocks).toHaveLength(MAX_BLOCKS - 1);
  expect(changes).toBe(0);
});
