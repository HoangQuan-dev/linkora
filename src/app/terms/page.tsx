import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LegalPage, TERMS_SECTIONS } from '@/components/LegalPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('terms');
  return { title: `${t('title')} | Linkora` };
}

export default function TermsPage() {
  return <LegalPage text="terms" sections={TERMS_SECTIONS} />;
}
