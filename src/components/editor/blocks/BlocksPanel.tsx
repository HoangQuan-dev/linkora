'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/Button';
import { EMPTY_CONTENT, type BlockData, type BlockType } from '@/lib/page/blocks';
import { MAX_BLOCKS } from '@/lib/page/schema';
import { canAddBlock } from '@/lib/page/store';
import { useEditor } from '../EditorContext';
import { AiKnowledge } from './AiKnowledge';
import { BlockForm } from './BlockForm';
import { BlockPicker } from './BlockPicker';
import { SortableBlocks } from './SortableBlocks';
import { useBlockName } from '@/components/page/use-block-name';

type BlocksPanelProps = { openBlocks: string[]; onOpen: (id: string) => void; onClose: (id: string) => void };

export function BlocksPanel({ openBlocks, onOpen, onClose }: BlocksPanelProps) {
  const t = useTranslations('blocks');
  const nameOf = useBlockName();
  const blocks = useEditor((state) => state.draft.blocks);
  const { addBlock, restoreBlock } = useEditor(useShallow(({ addBlock, restoreBlock }) => ({ addBlock, restoreBlock })));
  const [picking, setPicking] = useState(false);
  const [newType, setNewType] = useState<BlockType | null>(null);
  const [deleted, setDeleted] = useState<{ block: BlockData; index: number } | null>(null);

  return (
    <>
      {newType ? (
        <BlockForm
          key={newType}
          type={newType}
          initial={newType === 'ai' ? { ...EMPTY_CONTENT.ai, greeting: t('greetingDefault') } : EMPTY_CONTENT[newType]}
          onCancel={() => setNewType(null)}
          onSave={(content) => {
            addBlock(newType, content);
            setNewType(null);
          }}
        />
      ) : (
        <div className="flex items-center justify-between gap-4">
          <Button onClick={() => setPicking(true)} disabled={blocks.length >= MAX_BLOCKS}>
            <Plus className="size-5" aria-hidden />
            {t('add')}
          </Button>
          <p className="text-sm text-muted tabular-nums">{t('count', { count: blocks.length, max: MAX_BLOCKS })}</p>
        </div>
      )}

      {deleted && (
        <p role="status" className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface py-1 pr-1 pl-4">
          <span className="min-w-0 truncate">{t('deleted', { name: nameOf(deleted.block) })}</span>
          <Button
            variant="quiet"
            disabled={newType !== null || !canAddBlock(blocks, deleted.block.type)}
            onClick={() => {
              restoreBlock(deleted.block, deleted.index);
              setDeleted(null);
            }}
          >
            {t('undo')}
          </Button>
        </p>
      )}

      {blocks.length === 0 && !newType && (
        <div className="py-8">
          <h2 className="wide text-xl font-bold">{t('noneTitle')}</h2>
          <p className="mt-1 text-muted">{t('noneBody')}</p>
        </div>
      )}

      <SortableBlocks openBlocks={openBlocks} onOpen={onOpen} onClose={onClose} onDeleted={(block, index) => setDeleted({ block, index })} />
      {blocks.some((block) => block.type === 'ai') && <AiKnowledge />}

      {picking && (
        <BlockPicker
          canAdd={(type) => canAddBlock(blocks, type)}
          onClose={() => setPicking(false)}
          onPick={(type) => {
            setPicking(false);
            setNewType(type);
          }}
        />
      )}
    </>
  );
}
