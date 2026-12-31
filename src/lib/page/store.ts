import { createStore } from 'zustand/vanilla';
import type { LinkBlockData, PageDraft, Theme } from './schema';
import type { OwnerPage } from './types';

export type LinkContent = LinkBlockData['content'];

type EditorState = Omit<OwnerPage, 'revision'> & {
  updateProfile: (updates: Partial<Pick<PageDraft, 'title' | 'bio' | 'avatarUrl'>>) => void;
  setTheme: (theme: Theme) => void;
  replaceDraft: (draft: PageDraft) => void;
  addLink: (content: LinkContent) => void;
  updateLink: (id: string, content: LinkContent) => void;
  toggleLink: (id: string) => void;
  deleteLink: (id: string) => void;
  restoreLink: (block: LinkBlockData, index: number) => void;
  moveLink: (id: string, offset: 1 | -1) => void;
  setUsername: (username: string) => void;
  setPublished: (version: number) => void;
};

export function createEditorStore(page: OwnerPage) {
  return createStore<EditorState>()((set) => {
    const edit = (change: (draft: PageDraft) => Partial<PageDraft>) =>
      set((state) => ({ draft: { ...state.draft, ...change(state.draft) }, hasUnpublishedChanges: true }));
    const editLink = (id: string, change: (block: LinkBlockData) => LinkBlockData) =>
      edit(({ blocks }) => ({ blocks: blocks.map((block) => (block.id === id ? change(block) : block)) }));

    return {
      pageId: page.pageId,
      username: page.username,
      publishedVersion: page.publishedVersion,
      hasUnpublishedChanges: page.hasUnpublishedChanges,
      draft: page.draft,

      updateProfile: (updates) => edit(() => updates),
      setTheme: (theme) => edit(() => ({ theme })),
      replaceDraft: (draft) => edit(() => draft),
      addLink: (content) =>
        edit(({ blocks }) => ({ blocks: [...blocks, { id: crypto.randomUUID(), type: 'link', isVisible: true, content }] })),
      updateLink: (id, content) => editLink(id, (block) => ({ ...block, content })),
      toggleLink: (id) => editLink(id, (block) => ({ ...block, isVisible: !block.isVisible })),
      deleteLink: (id) => edit(({ blocks }) => ({ blocks: blocks.filter((block) => block.id !== id) })),
      restoreLink: (block, index) =>
        edit(({ blocks }) => ({ blocks: [...blocks.slice(0, index), block, ...blocks.slice(index)] })),
      moveLink: (id, offset) =>
        edit(({ blocks }) => {
          const from = blocks.findIndex((block) => block.id === id);
          const to = from + offset;
          if (from < 0 || to < 0 || to >= blocks.length) return {};
          const next = [...blocks];
          [next[from], next[to]] = [next[to], next[from]];
          return { blocks: next };
        }),
      setUsername: (username) => set({ username }),
      setPublished: (publishedVersion) => set({ publishedVersion, hasUnpublishedChanges: false }),
    };
  });
}

export type EditorStore = ReturnType<typeof createEditorStore>;
