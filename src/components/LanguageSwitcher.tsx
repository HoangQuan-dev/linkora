'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, LOCALES, type Locale } from '@/i18n/locale';
import { cn } from '@/lib/utils';

const NAMES: Record<Locale, string> = { vi: 'Tiếng Việt', en: 'English' };

export function LanguageSwitcher({ className }: { className?: string }) {
  const t = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();

  function choose(next: string) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }

  return (
    <select
      aria-label={t('language')}
      value={locale}
      onChange={(event) => choose(event.target.value)}
      className={cn('min-h-11 rounded-lg bg-transparent px-2 font-semibold', className)}
    >
      {LOCALES.map((code) => (
        <option key={code} value={code} className="bg-surface text-ink">
          {NAMES[code]}
        </option>
      ))}
    </select>
  );
}
