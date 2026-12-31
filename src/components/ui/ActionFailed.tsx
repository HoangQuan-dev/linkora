import { useTranslations } from 'next-intl';
import type { ActionError } from '@/lib/page/types';
import { Button } from './Button';
import { Notice } from './Notice';

export function ActionFailed({ error, onRetry }: { error: ActionError; onRetry: () => void }) {
  const t = useTranslations();
  return (
    <div className="space-y-3">
      <Notice tone="bad">{t(`errors.action.${error}`)}</Notice>
      <Button onClick={onRetry}>{t('common.retry')}</Button>
    </div>
  );
}
