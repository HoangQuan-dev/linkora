import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { buttonClass } from '@/components/ui/Button';
import { MessageScreen } from '@/components/ui/MessageScreen';

export default async function NotFound() {
  const t = await getTranslations('publicPage');
  return (
    <MessageScreen title={t('notFoundTitle')} body={t('notFoundBody')}>
      <Link href="/" className={buttonClass()}>
        {t('goHome')}
      </Link>
    </MessageScreen>
  );
}
