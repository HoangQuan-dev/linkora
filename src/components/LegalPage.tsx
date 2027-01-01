import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { env } from '@/lib/env';
import { LanguageSwitcher } from './LanguageSwitcher';

export const PRIVACY_SECTIONS = ['owners', 'visitors', 'chat', 'requests', 'reports', 'operators', 'others', 'rights'] as const;
export const TERMS_SECTIONS = ['trial', 'content', 'hiding', 'ai', 'account'] as const;

type LegalPageProps = { text: 'privacy'; sections: typeof PRIVACY_SECTIONS } | { text: 'terms'; sections: typeof TERMS_SECTIONS };

export function LegalPage({ text, sections }: LegalPageProps) {
  const t = useTranslations();
  return (
    <>
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 py-4">
        <Link href="/" className="wide text-lg font-extrabold">
          Linkora
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="mx-auto max-w-2xl space-y-8 px-5 pt-4 pb-16 leading-relaxed">
        <div>
          <h1 className="wide text-3xl font-bold">{t(`${text}.title`)}</h1>
          <p className="mt-2 text-muted">{t('legal.updated')}</p>
          <p className="mt-4 text-lg">{t(`${text}.intro`)}</p>
        </div>
        {sections.map((section) => (
          <section key={section}>
            <h2 className="wide text-xl font-bold">{t(`${text}.${section}.title` as 'terms.ai.title')}</h2>
            <p className="mt-2 whitespace-pre-line">{t(`${text}.${section}.body` as 'terms.ai.body')}</p>
          </section>
        ))}
        <section>
          <h2 className="wide text-xl font-bold">{t('legal.contact')}</h2>
          <a href={`mailto:${env.contactEmail}`} className="mt-1 inline-flex min-h-11 items-center text-link underline underline-offset-4 wrap-anywhere">
            {env.contactEmail}
          </a>
        </section>
      </main>
    </>
  );
}
