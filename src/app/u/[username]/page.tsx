import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PublicPage } from '@/components/page/PublicPage';
import { getPublishedPage } from '@/lib/page/public';

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const published = await getPublishedPage((await params).username);
  if (!published) return {};
  const { title, bio, avatarUrl } = published.page;
  const description = bio || undefined;
  return {
    title,
    description,
    alternates: { canonical: `/u/${published.username}` },
    openGraph: { title, description, type: 'profile', images: avatarUrl ? [avatarUrl] : undefined },
  };
}

export default async function UserPage({ params }: Props) {
  const { username } = await params;
  if (/^[a-z0-9-]+$/i.test(username) && username !== username.toLowerCase()) redirect(`/u/${username.toLowerCase()}`);
  const published = await getPublishedPage(username);
  if (!published) notFound();
  return <PublicPage {...published} />;
}
