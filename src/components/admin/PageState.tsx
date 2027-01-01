import { useTranslations } from 'next-intl';
import type { AdminPageRow } from '@/lib/admin/types';
import { cn } from '@/lib/utils';

const LOOKS = { live: 'border-good text-good', hidden: 'border-bad text-bad', unpublished: 'border-field-line text-muted' };

export function PageState({ state }: { state: AdminPageRow['state'] }) {
  const t = useTranslations('admin.state');
  return <span className={cn('inline-block rounded-full border px-2.5 py-0.5 text-sm font-semibold', LOOKS[state])}>{t(state)}</span>;
}
