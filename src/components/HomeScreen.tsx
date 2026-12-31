'use client';

import { useState } from 'react';
import type { ActionResult, OwnerPage } from '@/lib/page/types';
import { EditorApp } from './editor/EditorApp';
import { LoadFailed } from './editor/LoadFailed';
import { SignedOutHome } from './home/SignedOutHome';

type HomeScreenProps = {
  page: ActionResult<{ page: OwnerPage; user: { id: string; email: string } }>;
  linkExpired: boolean;
  /** The address in the email about new requests. */
  opensLeads: boolean;
  hasAssistant: boolean;
};

/**
 * Keeps what the page was opened with. Next.js renders the route again whenever a server action
 * renews the session, and the editor must not lose its unsaved work or its revision to that.
 */
export function HomeScreen(props: HomeScreenProps) {
  const [{ page, linkExpired, opensLeads, hasAssistant }] = useState(props);
  if (page.ok) {
    const { page: initialPage, user } = page.data;
    return <EditorApp initialPage={initialPage} user={user} initialSection={opensLeads ? 'leads' : 'profile'} hasAssistant={hasAssistant} />;
  }
  return page.error === 'signed_out' ? <SignedOutHome linkExpired={linkExpired} homePath={opensLeads ? '/?section=leads' : '/'} /> : <LoadFailed />;
}
