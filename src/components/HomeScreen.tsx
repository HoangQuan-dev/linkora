'use client';

import { useState } from 'react';
import type { ActionResult, OwnerPage } from '@/lib/page/types';
import { EditorApp } from './editor/EditorApp';
import { LoadFailed } from './editor/LoadFailed';
import { SignedOutHome } from './home/SignedOutHome';

type HomeScreenProps = {
  page: ActionResult<{ page: OwnerPage; user: { id: string; email: string } }>;
  linkExpired: boolean;
};

/**
 * Keeps what the page was opened with. Next.js renders the route again whenever a server action
 * renews the session, and the editor must not lose its unsaved work or its revision to that.
 */
export function HomeScreen(props: HomeScreenProps) {
  const [{ page, linkExpired }] = useState(props);
  if (page.ok) return <EditorApp initialPage={page.data.page} user={page.data.user} />;
  return page.error === 'signed_out' ? <SignedOutHome linkExpired={linkExpired} /> : <LoadFailed />;
}
