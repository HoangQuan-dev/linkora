'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { importLegacyPage } from '@/lib/page/actions';
import { callAction } from '@/lib/page/call-action';
import { LEGACY_IMPORT_KEY, type LegacyPage } from '@/lib/page/legacy-import';
import type { ActionError } from '@/lib/page/types';
import { useEditor } from './EditorContext';

export function ImportDialog({ legacyPage, onDone }: { legacyPage: LegacyPage; onDone: () => void }) {
  const t = useTranslations();
  const pageId = useEditor((state) => state.pageId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const { legacyProfileId, draft, skippedLinks } = legacyPage;

  // The old data itself is never deleted
  const remember = () => localStorage.setItem(LEGACY_IMPORT_KEY, 'done');

  async function accept() {
    setBusy(true);
    const result = await callAction(importLegacyPage(pageId, legacyProfileId, draft));
    if (result.ok) {
      remember();
      return window.location.reload();
    }
    setBusy(false);
    setError(result.error);
  }

  return (
    <Dialog title={t('import.title')}>
      <p>{t('import.body', { title: draft.title, count: draft.blocks.length })}</p>
      {skippedLinks > 0 && <p>{t('import.skipped', { count: skippedLinks })}</p>}
      {error && <Notice tone="bad">{t(`errors.action.${error}`)}</Notice>}
      <div className="flex flex-col gap-2">
        <Button onClick={accept} disabled={busy}>
          {t('import.accept')}
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            remember();
            onDone();
          }}
        >
          {t('import.decline')}
        </Button>
      </div>
    </Dialog>
  );
}
