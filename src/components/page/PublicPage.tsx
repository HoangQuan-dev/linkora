'use client';

import { Check, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import type { PublishedPage } from '@/lib/page/schema';
import { copyToClipboard } from '@/lib/utils';
import { PageView } from './PageView';
import { ReportDialog } from './ReportDialog';

function sendEvent(event: { username: string; type: 'view' | 'click'; blockId?: string }) {
  navigator.sendBeacon('/api/events', new Blob([JSON.stringify(event)], { type: 'application/json' }));
}

/** True the first time in this browser session. */
function isFirstView(pageId: string) {
  const key = `linkora-viewed:${pageId}`;
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, '1');
  } catch {
    // Without storage, count the view
  }
  return true;
}

export function PublicPage({ pageId, username, page }: PublishedPage) {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);
  const [isReporting, setIsReporting] = useState(false);

  useEffect(() => {
    if (isFirstView(pageId)) sendEvent({ username, type: 'view' });
  }, [pageId, username]);

  async function share() {
    const url = window.location.href;
    if (navigator.share) return navigator.share({ title: page.title, url }).catch(() => {});
    setCopied(await copyToClipboard(url));
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <main className="relative min-h-dvh *:min-h-dvh">
        <PageView
          page={page}
          username={username}
          emptyText={t('publicPage.noContent')}
          onLinkClick={(blockId) => sendEvent({ username, type: 'click', blockId })}
          footer={
            <div className="flex flex-col items-center gap-2 text-sm">
              <button type="button" onClick={share} className="inline-flex min-h-11 items-center gap-2 px-3 font-semibold">
                {copied ? <Check className="size-4" aria-hidden /> : <Share2 className="size-4" aria-hidden />}
                {copied ? t('common.copied') : t('publicPage.share')}
              </button>
              {/* A full page load: going back must not revive an old copy of the editor */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="inline-flex min-h-11 items-center px-3 underline underline-offset-4">
                {t('publicPage.madeWith')}
              </a>
              <button type="button" onClick={() => setIsReporting(true)} className="inline-flex min-h-11 items-center px-3 underline underline-offset-4">
                {t('report.title')}
              </button>
              <a href="/privacy" className="inline-flex min-h-11 items-center px-3 underline underline-offset-4">
                {t('privacy.title')}
              </a>
            </div>
          }
        />
      </main>
      {/* Outside main, which makes its children as tall as the screen */}
      {isReporting && <ReportDialog username={username} onClose={() => setIsReporting(false)} />}
    </>
  );
}
