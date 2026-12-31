'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { draftKey } from '@/lib/page/autosave';
import type { PageDraft } from '@/lib/page/schema';
import { copyToClipboard } from '@/lib/utils';
import { useEditor } from './EditorContext';

/** Every text inside a value, whatever the block type. */
function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return value ? [value] : [];
  return value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [];
}

function asText({ title, bio, blocks }: PageDraft) {
  return [title, bio, ...blocks.map(({ content }) => textsIn(content).join('\n'))].filter(Boolean).join('\n\n');
}

export function ConflictDialog() {
  const t = useTranslations();
  const pageId = useEditor((state) => state.pageId);
  const draft = useEditor((state) => state.draft);
  const [copied, setCopied] = useState(false);

  function loadLatest() {
    localStorage.removeItem(draftKey(pageId));
    window.location.reload();
  }

  return (
    <Dialog title={t('conflict.title')}>
      <p>{t('conflict.body')}</p>
      <div className="flex flex-col gap-2">
        <Button variant="secondary" onClick={async () => setCopied(await copyToClipboard(asText(draft)))}>
          {t(copied ? 'common.copied' : 'conflict.copy')}
        </Button>
        <Button onClick={loadLatest}>{t('conflict.load')}</Button>
      </div>
    </Dialog>
  );
}
