import { HomeScreen } from '@/components/HomeScreen';
import { isAiConfigured } from '@/lib/ai/service';
import { getOrCreateOwnerPage } from '@/lib/page/actions';

export default async function Home({ searchParams }: { searchParams: Promise<{ link?: string; section?: string }> }) {
  const { link, section } = await searchParams;
  return <HomeScreen page={await getOrCreateOwnerPage()} linkExpired={link === 'expired'} opensLeads={section === 'leads'} hasAssistant={isAiConfigured} />;
}
