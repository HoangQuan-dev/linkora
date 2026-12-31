'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { draftKey, type StoredDraft } from '@/lib/page/autosave';
import { useEditor } from './EditorContext';

export function RestoreDialog({ stored, onDone }: { stored: StoredDraft; onDone: () => void }) {
  const t = useTranslations('restore');
  const pageId = useEditor((state) => state.pageId);
  const replaceDraft = useEditor((state) => state.replaceDraft);

  return (
    <Dialog title={t('title')}>
      <p>{t('body')}</p>
      <div className="flex flex-col gap-2">
        <Button
          onClick={() => {
            replaceDraft(stored.draft);
            onDone();
          }}
        >
          {t('useLocal')}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            localStorage.removeItem(draftKey(pageId));
            onDone();
          }}
        >
          {t('useServer')}
        </Button>
      </div>
    </Dialog>
  );
}
