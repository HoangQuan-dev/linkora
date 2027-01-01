import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LegalPage, PRIVACY_SECTIONS } from '@/components/LegalPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy');
  return { title: `${t('title')} | Linkora` };
}

export default function PrivacyPage() {
  return <LegalPage text="privacy" sections={PRIVACY_SECTIONS} />;
}
