'use client';

import { useTranslations } from 'next-intl';
import { ActionFailed } from '@/components/ui/ActionFailed';

export default function AdminError() {
  const t = useTranslations('admin');
  return (
    <>
      <h1 className="wide text-2xl font-bold">{t('title')}</h1>
      <ActionFailed error="unavailable" onRetry={() => window.location.reload()} />
    </>
  );
}
