'use client';

import { CircleAlert, CircleCheck, CircleUser, ExternalLink, LoaderCircle, Pencil, QrCode } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { AddressPlate } from '@/components/ui/AddressPlate';
import { Button, buttonClass, IconButton } from '@/components/ui/Button';
import type { SaveStatus } from '@/lib/page/types';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { cn } from '@/lib/utils';
import { useEditor } from './EditorContext';

type EditorHeaderProps = {
  email: string;
  openReports: number | null;
  status: SaveStatus;
  publishing: boolean;
  canPublish: boolean;
  onPublish: () => void;
  onAddress: () => void;
  onQrCode: () => void;
};

export function EditorHeader({ email, openReports, status, publishing, canPublish, onPublish, onAddress, onQrCode }: EditorHeaderProps) {
  const t = useTranslations();
  const username = useEditor((state) => state.username);
  const isLive = useEditor((state) => state.publishedVersion !== null);
  const hasUnpublishedChanges = useEditor((state) => state.hasUnpublishedChanges);

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-4 py-2.5 sm:px-6">
      <span className="wide text-lg font-extrabold">Linkora</span>

      <div className="order-last flex w-full min-w-0 items-center gap-1 sm:order-none sm:w-auto sm:grow">
        {username ? (
          <>
            {isLive ? (
              <a href={`/u/${username}`} target="_blank" aria-label={`${t('editor.openLive')}: /u/${username}`} className="flex min-w-0 rounded-md">
                <AddressPlate className="gap-2">
                  <span className="truncate">/u/{username}</span>
                  <ExternalLink className="size-4 shrink-0" aria-hidden />
                </AddressPlate>
              </a>
            ) : (
              <AddressPlate>
                <span className="truncate">/u/{username}</span>
              </AddressPlate>
            )}
            <IconButton label={t('editor.changeAddress')} onClick={onAddress}>
              <Pencil className="size-4" aria-hidden />
            </IconButton>
            {isLive && (
              <IconButton label={t('editor.qrCode')} onClick={onQrCode}>
                <QrCode className="size-5" aria-hidden />
              </IconButton>
            )}
          </>
        ) : (
          <Button variant="secondary" onClick={onAddress}>
            {t('editor.chooseAddress')}
          </Button>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="text-right text-sm leading-tight">
          <Status status={status} />
          {hasUnpublishedChanges && isLive && <p className="text-muted max-sm:hidden">{t('editor.unpublishedChanges')}</p>}
        </div>
        <Button onClick={onPublish} disabled={publishing || !canPublish}>
          {t(publishing ? 'editor.publishing' : 'editor.publish')}
        </Button>
        <AccountMenu email={email} openReports={openReports} />
      </div>
    </header>
  );
}

function Status({ status }: { status: SaveStatus }) {
  const t = useTranslations('editor.status');
  const isProblem = status === 'retrying' || status === 'signed_out' || status === 'conflict';
  const Icon = isProblem ? CircleAlert : status === 'saved' ? CircleCheck : LoaderCircle;
  return (
    <p role="status" className={cn('flex items-center justify-end gap-1.5 font-semibold', isProblem ? 'text-bad' : status === 'saved' ? 'text-good' : 'text-muted')}>
      <Icon className={cn('size-4 shrink-0', status === 'saving' && 'animate-spin')} aria-hidden />
      <span className={cn(!isProblem && 'max-sm:sr-only')}>{t(status)}</span>
    </p>
  );
}

function AccountMenu({ email, openReports }: { email: string; openReports: number | null }) {
  const t = useTranslations('auth');
  const admin = useTranslations('admin');

  async function signOut() {
    await createBrowserSupabase().auth.signOut({ scope: 'local' });
    window.location.assign('/');
  }

  return (
    <details className="group relative">
      <summary aria-label={t('account')} className="flex size-11 list-none items-center justify-center rounded-lg text-muted hover:bg-ground hover:text-ink [&::-webkit-details-marker]:hidden">
        <CircleUser className="size-6" aria-hidden />
      </summary>
      <div className="absolute right-0 z-10 mt-2 w-64 space-y-2 rounded-xl border border-line bg-surface p-3 shadow-lg">
        <p className="px-2 text-sm text-muted wrap-anywhere">{email}</p>
        <LanguageSwitcher className="w-full" />
        {openReports !== null && (
          // A full page load, so that unsaved work is asked about
          <a href="/admin" className={buttonClass('secondary', 'w-full')}>
            {openReports > 0 ? admin('titleWithReports', { count: openReports }) : admin('title')}
          </a>
        )}
        <Button variant="secondary" onClick={signOut} className="w-full">
          {t('signOut')}
        </Button>
      </div>
    </details>
  );
}
