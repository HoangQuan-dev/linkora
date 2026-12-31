import { notFound, permanentRedirect } from 'next/navigation';
import { z } from 'zod';
import { getUsernameByLegacyId } from '@/lib/page/public';

/** Links shared before usernames existed. */
export default async function LegacyProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await params).id);
  const username = id.success ? await getUsernameByLegacyId(id.data) : null;
  if (!username) notFound();
  permanentRedirect(`/u/${username}`);
}
