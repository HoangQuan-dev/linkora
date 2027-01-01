import { HomeScreen } from '@/components/HomeScreen';
import { getOrCreateOwnerPage } from '@/lib/page/actions';

export default async function Home({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  return <HomeScreen page={await getOrCreateOwnerPage()} linkExpired={(await searchParams).link === 'expired'} />;
}
