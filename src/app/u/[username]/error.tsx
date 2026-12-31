'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { MessageScreen } from '@/components/ui/MessageScreen';

export default function PublicPageError() {
  const t = useTranslations();
  return (
    <MessageScreen title={t('publicPage.errorTitle')} body={t('publicPage.errorBody')}>
      <Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>
    </MessageScreen>
  );
}
