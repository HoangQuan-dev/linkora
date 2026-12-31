'use client';

import { useTranslations } from 'next-intl';
import { Dialog } from '@/components/ui/Dialog';
import { BLOCK_TYPES, type BlockType } from '@/lib/page/blocks';
import { BLOCK_ICONS } from './block-icons';

export function BlockPicker({ canAdd, onPick, onClose }: { canAdd: (type: BlockType) => boolean; onPick: (type: BlockType) => void; onClose: () => void }) {
  const t = useTranslations('blocks');
  return (
    <Dialog title={t('pick')} onClose={onClose}>
      <ul className="-mx-2">
        {BLOCK_TYPES.map((type) => {
          const Icon = BLOCK_ICONS[type];
          return (
            <li key={type}>
              <button
                type="button"
                disabled={!canAdd(type)}
                onClick={() => onPick(type)}
                className="flex min-h-14 w-full items-center gap-4 rounded-lg px-2 py-2 text-left hover:bg-ground disabled:opacity-50"
              >
                <Icon className="size-6 shrink-0 text-link" aria-hidden />
                <span>
                  <span className="block font-semibold">{t(`types.${type}`)}</span>
                  <span className="block text-sm text-muted">{canAdd(type) ? t(`about.${type}`) : t('onlyOne')}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
