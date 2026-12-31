'use client';

import { Plus, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { EMPTY_CONTENT, type BlockData, type BlockType } from '@/lib/page/blocks';
import { MAX_BLOCKS } from '@/lib/page/schema';
import { canAddBlock } from '@/lib/page/store';
import { useEditor } from '../EditorContext';
import { AiKnowledge } from './AiKnowledge';
import { BlockAssistant } from './BlockAssistant';
import { BlockForm } from './BlockForm';
import { BlockPicker } from './BlockPicker';
import { SortableBlocks } from './SortableBlocks';
import { useBlockName } from '@/components/page/use-block-name';

type BlocksPanelProps = {
  openBlocks: string[];
  onOpen: (id: string) => void;
  onClose: (id: string) => void;
  hasAssistant: boolean;
  onSignedOut: () => void;
};

export function BlocksPanel({ openBlocks, onOpen, onClose, hasAssistant, onSignedOut }: BlocksPanelProps) {
  const t = useTranslations('blocks');
  const assistant = useTranslations('assistant');
  const nameOf = useBlockName();
  const blocks = useEditor((state) => state.draft.blocks);
  const { addBlock, restoreBlock } = useEditor(useShallow(({ addBlock, restoreBlock }) => ({ addBlock, restoreBlock })));
  const [picking, setPicking] = useState(false);
  const [newType, setNewType] = useState<BlockType | 'assistant' | null>(null);
  const [added, setAdded] = useState(0);
  const [deleted, setDeleted] = useState<{ block: BlockData; index: number } | null>(null);
  const isFull = blocks.length >= MAX_BLOCKS;

  function open(type: BlockType | 'assistant') {
    setAdded(0);
    setNewType(type);
  }

  return (
    <>
      {newType === 'assistant' ? (
        <BlockAssistant
          onCancel={() => setNewType(null)}
          onSignedOut={onSignedOut}
          onAdded={(count) => {
            setAdded(count);
            setNewType(null);
          }}
        />
      ) : newType ? (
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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
          <Button onClick={() => setPicking(true)} disabled={isFull}>
            <Plus className="size-5" aria-hidden />
            {t('add')}
          </Button>
          {hasAssistant && (
            <Button variant="secondary" onClick={() => open('assistant')} disabled={isFull}>
              <Sparkles className="size-5" aria-hidden />
              {assistant('title')}
            </Button>
          )}
          <p className="ml-auto text-sm text-muted tabular-nums">{t('count', { count: blocks.length, max: MAX_BLOCKS })}</p>
        </div>
      )}

      {added > 0 && !newType && <Notice tone="good">{assistant('added', { count: added })}</Notice>}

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
            open(type);
          }}
        />
      )}
    </>
  );
}
