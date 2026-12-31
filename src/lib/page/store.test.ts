import { expect, it } from 'vitest';
import { emptyDraft } from './schema';
import { createEditorStore } from './store';

const content = (title: string) => ({ title, url: 'https://example.com/', icon: 'link' });

function setup() {
  const store = createEditorStore({
    pageId: 'page-1', username: 'lan', revision: 0, publishedVersion: 1, hasUnpublishedChanges: false, draft: emptyDraft(),
  });
  store.getState().addLink(content('A'));
  store.getState().addLink(content('B'));
  const titles = () => store.getState().draft.blocks.map((block) => block.content.title);
  const id = (index: number) => store.getState().draft.blocks[index].id;
  return { store, titles, id };
}

it('adds, edits, hides, moves and deletes links', () => {
  const { store, titles, id } = setup();
  expect(titles()).toEqual(['A', 'B']);
  store.getState().updateLink(id(0), content('A2'));
  expect(titles()).toEqual(['A2', 'B']);
  store.getState().toggleLink(id(0));
  expect(store.getState().draft.blocks.map((block) => block.isVisible)).toEqual([false, true]);
  store.getState().moveLink(id(0), 1);
  expect(titles()).toEqual(['B', 'A2']);
  store.getState().moveLink(id(0), -1); // already first
  expect(titles()).toEqual(['B', 'A2']);
  store.getState().deleteLink(id(0));
  expect(titles()).toEqual(['A2']);
});

it('puts a deleted link back where it was', () => {
  const { store, titles, id } = setup();
  const [first] = store.getState().draft.blocks;
  store.getState().deleteLink(id(0));
  store.getState().restoreLink(first, 0);
  expect(titles()).toEqual(['A', 'B']);
});

it('marks a published page as changed after an edit', () => {
  const { store } = setup();
  expect(store.getState().hasUnpublishedChanges).toBe(true);
});
