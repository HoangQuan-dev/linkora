import { createStore } from 'zustand/vanilla';
import type { BlockContent, BlockData, BlockType } from './blocks';
import { MAX_BLOCKS, type PageDraft, type Theme } from './schema';
import type { OwnerPage } from './types';

type EditorState = Omit<OwnerPage, 'revision' | 'hiddenReason'> & {
  /** Block forms with changes that are not in the draft yet. */
  openChanges: number;
  countOpenChanges: (difference: 1 | -1) => void;
  updateProfile: (updates: Partial<Pick<PageDraft, 'title' | 'bio' | 'avatarUrl'>>) => void;
  setTheme: (theme: Theme) => void;
  replaceDraft: (draft: PageDraft) => void;
  addBlock: <Type extends BlockType>(type: Type, content: BlockContent[Type]) => void;
  /** Adds all of them, or none when they do not fit. */
  addBlocks: (added: BlockData[]) => boolean;
  updateBlock: (id: string, content: BlockContent[BlockType]) => void;
  toggleBlock: (id: string) => void;
  deleteBlock: (id: string) => void;
  restoreBlock: (block: BlockData, index: number) => void;
  moveBlock: (id: string, toIndex: number) => void;
  setUsername: (username: string) => void;
  /** `published` is the draft that was sent; later edits stay unpublished. */
  setPublished: (version: number, published: PageDraft) => void;
};

/** A page holds a limited number of blocks and one AI block. */
export const canAddBlock = (blocks: BlockData[], type: BlockType) =>
  blocks.length < MAX_BLOCKS && (type !== 'ai' || blocks.every((block) => block.type !== 'ai'));

export function createEditorStore(page: OwnerPage) {
  return createStore<EditorState>()((set, get) => {
    const edit = (change: (draft: PageDraft) => Partial<PageDraft>) =>
      set((state) => ({ draft: { ...state.draft, ...change(state.draft) }, hasUnpublishedChanges: true }));
    const editBlock = (id: string, change: (block: BlockData) => Partial<BlockData>) =>
      edit(({ blocks }) => ({ blocks: blocks.map((block) => (block.id === id ? ({ ...block, ...change(block) } as BlockData) : block)) }));

    return {
      pageId: page.pageId,
      username: page.username,
      publishedVersion: page.publishedVersion,
      hasUnpublishedChanges: page.hasUnpublishedChanges,
      draft: page.draft,
      openChanges: 0,

      countOpenChanges: (difference) => set(({ openChanges }) => ({ openChanges: openChanges + difference })),
      updateProfile: (updates) => edit(() => updates),
      setTheme: (theme) => edit(() => ({ theme })),
      replaceDraft: (draft) => edit(() => draft),
      addBlock: (type, content) =>
        edit(({ blocks }) => ({ blocks: [...blocks, { id: crypto.randomUUID(), type, isVisible: true, content } as BlockData] })),
      addBlocks: (added) => {
        const { blocks } = get().draft;
        if (blocks.length + added.length > MAX_BLOCKS) return false;
        edit(() => ({ blocks: [...blocks, ...added] }));
        return true;
      },
      updateBlock: (id, content) => editBlock(id, () => ({ content }) as Partial<BlockData>),
      toggleBlock: (id) => editBlock(id, ({ isVisible }) => ({ isVisible: !isVisible })),
      deleteBlock: (id) => edit(({ blocks }) => ({ blocks: blocks.filter((block) => block.id !== id) })),
      restoreBlock: (block, index) => {
        const { blocks } = get().draft;
        if (canAddBlock(blocks, block.type)) edit(() => ({ blocks: blocks.toSpliced(index, 0, block) }));
      },
      moveBlock: (id, toIndex) => {
        const { blocks } = get().draft;
        const from = blocks.findIndex((block) => block.id === id);
        if (from < 0 || from === toIndex || toIndex < 0 || toIndex >= blocks.length) return;
        edit(() => ({ blocks: blocks.toSpliced(from, 1).toSpliced(toIndex, 0, blocks[from]) }));
      },
      setUsername: (username) => set({ username }),
      setPublished: (publishedVersion, published) => set(({ draft }) => ({ publishedVersion, hasUnpublishedChanges: draft !== published })),
    };
  });
}

export type EditorStore = ReturnType<typeof createEditorStore>;
