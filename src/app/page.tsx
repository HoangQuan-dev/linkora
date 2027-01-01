import { HomeScreen } from '@/components/HomeScreen';
import { countOpenReports } from '@/lib/admin/queries';
import { isAiConfigured } from '@/lib/ai/service';
import { getOrCreateOwnerPage } from '@/lib/page/actions';

export default async function Home({ searchParams }: { searchParams: Promise<{ link?: string; section?: string }> }) {
  const { link, section } = await searchParams;
  const page = await getOrCreateOwnerPage();
  return (
    <HomeScreen
      page={page}
      linkExpired={link === 'expired'}
      opensLeads={section === 'leads'}
      hasAssistant={isAiConfigured}
      openReports={page.ok ? await countOpenReports() : null}
    />
  );
}
