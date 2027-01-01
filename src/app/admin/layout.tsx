import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { AdminNav } from '@/components/admin/AdminNav';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { getOverview } from '@/lib/admin/queries';

// Everything below depends on who asks
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin');
  return { title: `${t('title')} | Linkora`, robots: { index: false, follow: false } };
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { openReports } = await getOverview();
  const t = await getTranslations('admin');
  return (
    <>
      <header className="border-b border-line bg-surface pt-2">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 px-4 sm:px-6">
          <p className="wide grow text-lg font-extrabold">Linkora</p>
          <LanguageSwitcher />
          <Link href="/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">
            {t('myPage')}
          </Link>
          <div className="w-full">
            <AdminNav openReports={openReports} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">{children}</main>
    </>
  );
}
