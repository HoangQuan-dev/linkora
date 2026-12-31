'use client';

import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LinkIcon } from '@/components/page/LinkIcon';
import { Button, IconButton } from '@/components/ui/Button';
import { getDisplayUrl } from '@/lib/links';
import { MAX_BLOCKS, type LinkBlockData } from '@/lib/page/schema';
import { cn } from '@/lib/utils';
import { useEditor } from './EditorContext';
import { LinkForm } from './LinkForm';

type LinksPanelProps = { openLink: string | null; onOpenLink: (id: string | null) => void };

export function LinksPanel({ openLink, onOpenLink }: LinksPanelProps) {
  const t = useTranslations();
  const blocks = useEditor((state) => state.draft.blocks);
  const { addLink, updateLink, deleteLink, restoreLink } = useEditor((state) => state);
  const [deleted, setDeleted] = useState<{ block: LinkBlockData; index: number } | null>(null);
  const close = () => onOpenLink(null);

  return (
    <>
      {openLink === 'new' ? (
        <LinkForm
          onCancel={close}
          onSave={(content) => {
            addLink(content);
            close();
          }}
        />
      ) : (
        <div className="flex items-center justify-between gap-4">
          <Button onClick={() => onOpenLink('new')} disabled={blocks.length >= MAX_BLOCKS}>
            <Plus className="size-5" aria-hidden />
            {t('editor.addLink')}
          </Button>
          <p className="text-sm text-muted tabular-nums">{t('editor.linkCount', { count: blocks.length, max: MAX_BLOCKS })}</p>
        </div>
      )}

      {deleted && (
        <p role="status" className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface py-1 pr-1 pl-4">
          <span className="min-w-0 truncate">{t('editor.deleted', { title: deleted.block.content.title })}</span>
          <Button
            variant="quiet"
            onClick={() => {
              restoreLink(deleted.block, deleted.index);
              setDeleted(null);
            }}
          >
            {t('editor.undo')}
          </Button>
        </p>
      )}

      {blocks.length === 0 && openLink !== 'new' && (
        <div className="py-8">
          <h2 className="wide text-xl font-bold">{t('editor.noLinksTitle')}</h2>
          <p className="mt-1 text-muted">{t('editor.noLinksBody')}</p>
        </div>
      )}

      <ul className="space-y-3">
        {blocks.map((block, index) => (
          <li key={block.id}>
            {openLink === block.id ? (
              <LinkForm
                initial={block.content}
                onCancel={close}
                onSave={(content) => {
                  updateLink(block.id, content);
                  close();
                }}
              />
            ) : (
              <LinkRow
                block={block}
                isFirst={index === 0}
                isLast={index === blocks.length - 1}
                onEdit={() => onOpenLink(block.id)}
                onDelete={() => {
                  deleteLink(block.id);
                  setDeleted({ block, index });
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

type LinkRowProps = { block: LinkBlockData; isFirst: boolean; isLast: boolean; onEdit: () => void; onDelete: () => void };

function LinkRow({ block: { id, isVisible, content }, isFirst, isLast, onEdit, onDelete }: LinkRowProps) {
  const t = useTranslations('editor');
  const { toggleLink, moveLink } = useEditor((state) => state);
  const { title } = content;
  const Visibility = isVisible ? Eye : EyeOff;

  return (
    <div className="flex flex-wrap items-center rounded-xl border border-line bg-surface p-1.5">
      <button type="button" aria-label={t('edit', { title })} onClick={onEdit} className="flex min-h-14 min-w-0 grow basis-56 items-center gap-3 rounded-lg px-2.5 text-left hover:bg-ground">
        <LinkIcon name={content.icon} className="size-5 shrink-0 text-muted" />
        <span className={cn('min-w-0', !isVisible && 'text-muted')}>
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-sm text-muted">{isVisible ? getDisplayUrl(content.url) : t('hidden')}</span>
        </span>
      </button>
      <div className="ml-auto flex">
        <IconButton label={t('moveUp', { title })} disabled={isFirst} onClick={() => moveLink(id, -1)}>
          <ArrowUp className="size-5" aria-hidden />
        </IconButton>
        <IconButton label={t('moveDown', { title })} disabled={isLast} onClick={() => moveLink(id, 1)}>
          <ArrowDown className="size-5" aria-hidden />
        </IconButton>
        <IconButton label={t(isVisible ? 'hide' : 'show', { title })} onClick={() => toggleLink(id)}>
          <Visibility className="size-5" aria-hidden />
        </IconButton>
        <IconButton label={t('delete', { title })} onClick={onDelete} className="hover:text-bad">
          <Trash2 className="size-5" aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}
