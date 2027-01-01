'use client';

import {
  closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type Announcements, type UniqueIdentifier,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useShallow } from 'zustand/react/shallow';
import { IconButton } from '@/components/ui/Button';
import type { BlockData } from '@/lib/page/blocks';
import { cn } from '@/lib/utils';
import { useEditor } from '../EditorContext';
import { BLOCK_ICONS } from './block-icons';
import { BlockForm } from './BlockForm';
import { useBlockName } from '@/components/page/use-block-name';

type SortableBlocksProps = {
  openBlocks: string[];
  onOpen: (id: string) => void;
  onClose: (id: string) => void;
  onDeleted: (block: BlockData, index: number) => void;
};

export function SortableBlocks({ openBlocks, onOpen, onClose, onDeleted }: SortableBlocksProps) {
  const t = useTranslations('blocks');
  const nameOf = useBlockName();
  const blocks = useEditor((state) => state.draft.blocks);
  const { moveBlock, updateBlock, deleteBlock } = useEditor(useShallow(({ moveBlock, updateBlock, deleteBlock }) => ({ moveBlock, updateBlock, deleteBlock })));
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // A short press, so a finger can still scroll past the handles
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const indexOf = (id: UniqueIdentifier) => blocks.findIndex((block) => block.id === id);
  const spoken = (id: UniqueIdentifier) => {
    const block = blocks[indexOf(id)];
    return block ? nameOf(block) : '';
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('drag.start', { name: spoken(active.id) }),
    onDragOver: ({ active, over }) => (over ? t('drag.over', { name: spoken(active.id), position: indexOf(over.id) + 1, count: blocks.length }) : undefined),
    onDragEnd: ({ active, over }) => (over ? t('drag.end', { name: spoken(active.id), position: indexOf(over.id) + 1 }) : undefined),
    onDragCancel: ({ active }) => t('drag.cancel', { name: spoken(active.id) }),
  };

  return (
    <DndContext
      id="blocks"
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t('drag.help') } }}
      onDragEnd={({ active, over }) => over && moveBlock(String(active.id), indexOf(over.id))}
    >
      <SortableContext items={blocks} strategy={verticalListSortingStrategy}>
        <ul className="space-y-3">
          {blocks.map((block, index) =>
            openBlocks.includes(block.id) ? (
              <li key={block.id}>
                <BlockForm
                  type={block.type}
                  initial={block.content}
                  onCancel={() => onClose(block.id)}
                  onSave={(content) => {
                    updateBlock(block.id, content);
                    onClose(block.id);
                  }}
                />
              </li>
            ) : (
              <BlockRow
                key={block.id}
                block={block}
                index={index}
                isLast={index === blocks.length - 1}
                onEdit={() => onOpen(block.id)}
                onDelete={() => {
                  deleteBlock(block.id);
                  onDeleted(block, index);
                }}
              />
            ),
          )}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

type BlockRowProps = { block: BlockData; index: number; isLast: boolean; onEdit: () => void; onDelete: () => void };

function BlockRow({ block, index, isLast, onEdit, onDelete }: BlockRowProps) {
  const t = useTranslations('blocks');
  const name = useBlockName()(block);
  const { toggleBlock, moveBlock } = useEditor(useShallow(({ toggleBlock, moveBlock }) => ({ toggleBlock, moveBlock })));
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const Icon = BLOCK_ICONS[block.type];
  const Visibility = block.isVisible ? Eye : EyeOff;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('flex flex-wrap items-center rounded-xl border bg-surface p-1.5', isDragging ? 'relative z-10 border-enamel shadow-lg' : 'border-line')}
    >
      <div className="flex min-w-0 grow basis-60 items-center">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={t('move', { name })}
          className="flex h-14 w-9 shrink-0 cursor-grab touch-manipulation items-center justify-center rounded-lg text-muted hover:bg-ground active:cursor-grabbing"
        >
          <GripVertical className="size-5" aria-hidden />
        </button>
        <button type="button" aria-label={t('edit', { name })} onClick={onEdit} className="flex min-h-14 min-w-0 grow items-center gap-3 rounded-lg px-2 text-left hover:bg-ground">
          <Icon className="size-5 shrink-0 text-muted" aria-hidden />
          <span className={cn('min-w-0', !block.isVisible && 'text-muted')}>
            <span className="block truncate font-semibold">{name}</span>
            <span className="block truncate text-sm text-muted">{block.isVisible ? t(`types.${block.type}`) : t('hidden')}</span>
          </span>
        </button>
      </div>
      <div className="ml-auto flex">
        <IconButton label={t('moveUp', { name })} disabled={index === 0} onClick={() => moveBlock(block.id, index - 1)}>
          <ArrowUp className="size-5" aria-hidden />
        </IconButton>
        <IconButton label={t('moveDown', { name })} disabled={isLast} onClick={() => moveBlock(block.id, index + 1)}>
          <ArrowDown className="size-5" aria-hidden />
        </IconButton>
        <IconButton label={t(block.isVisible ? 'hide' : 'show', { name })} onClick={() => toggleBlock(block.id)}>
          <Visibility className="size-5" aria-hidden />
        </IconButton>
        <IconButton label={t('delete', { name })} onClick={onDelete} className="hover:text-bad">
          <Trash2 className="size-5" aria-hidden />
        </IconButton>
      </div>
    </li>
  );
}
