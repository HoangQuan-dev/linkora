'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { MessageScreen } from '@/components/ui/MessageScreen';

export function LoadFailed() {
  const t = useTranslations();
  return (
    <MessageScreen title={t('editor.loadFailedTitle')} body={t('editor.loadFailedBody')}>
      <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
    </MessageScreen>
  );
}
