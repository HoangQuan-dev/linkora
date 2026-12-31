'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { PageView } from '@/components/page/PageView';
import { StatsPanel } from '@/components/stats/StatsPanel';
import { Notice } from '@/components/ui/Notice';
import { PhoneFrame } from '@/components/ui/PhoneFrame';
import { publishPage, saveDraft } from '@/lib/page/actions';
import { createAutosave, readStoredDraft, type Autosave, type StoredDraft } from '@/lib/page/autosave';
import { callAction } from '@/lib/page/call-action';
import { LEGACY_IMPORT_KEY, LEGACY_STORE_KEY, readLegacyPage, type LegacyPage } from '@/lib/page/legacy-import';
import { pageDraftSchema } from '@/lib/page/schema';
import { createEditorStore } from '@/lib/page/store';
import type { ActionError, OwnerPage, SaveStatus } from '@/lib/page/types';
import { cn } from '@/lib/utils';
import { AddressDialog } from './AddressDialog';
import { ConflictDialog } from './ConflictDialog';
import { EditorContext, useEditor } from './EditorContext';
import { EditorHeader } from './EditorHeader';
import { ImportDialog } from './ImportDialog';
import { LinksPanel } from './LinksPanel';
import { ProfilePanel } from './ProfilePanel';
import { QrDialog } from './QrDialog';
import { RestoreDialog } from './RestoreDialog';
import { SectionTabs, type Section } from './SectionTabs';
import { ThemePanel } from './ThemePanel';

type EditorAppProps = { initialPage: OwnerPage; user: { id: string; email: string } };

export function EditorApp({ initialPage, user }: EditorAppProps) {
  const t = useTranslations();
  const [store] = useState(() => createEditorStore(initialPage));
  const autosave = useRef<Autosave | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isValid, setIsValid] = useState(true);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [section, setSection] = useState<Section>('profile');
  const [openLink, setOpenLink] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'address' | 'addressThenPublish' | 'qr' | null>(null);
  const [storedDraft, setStoredDraft] = useState<StoredDraft | null>(null);
  const [legacyPage, setLegacyPage] = useState<LegacyPage | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<'published' | ActionError | null>(null);

  // An invalid field is never sent, so the page is not saved whatever the queue says
  const status: SaveStatus = isValid ? saveStatus : 'unsaved';

  useEffect(() => {
    const { pageId, revision } = initialPage;
    const queue = createAutosave({ pageId, revision, save: saveDraft, storage: localStorage, onStatus: setSaveStatus });
    autosave.current = queue;
    const unsubscribe = store.subscribe(({ draft }, previous) => {
      if (draft === previous.draft) return;
      const valid = pageDraftSchema.safeParse(draft).success;
      setIsValid(valid);
      setNotice(null);
      if (valid) queue.change(draft);
    });

    const stored = readStoredDraft(localStorage, pageId);
    if (stored?.baseRevision === revision) store.getState().replaceDraft(stored.draft);
    else if (stored) setStoredDraft(stored);
    else if (revision === 0 && !localStorage.getItem(LEGACY_IMPORT_KEY)) setLegacyPage(readLegacyPage(localStorage.getItem(LEGACY_STORE_KEY)));

    return () => {
      unsubscribe();
      queue.dispose();
    };
  }, [initialPage, store]);

  useEffect(() => {
    if (status === 'saved') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  async function publish() {
    if (!store.getState().username) return setDialog('addressThenPublish');
    setPublishing(true);
    setNotice(null);
    if (await autosave.current?.flush()) {
      const result = await callAction(publishPage(initialPage.pageId));
      if (result.ok) {
        store.getState().setPublished(result.data.version);
        setNotice('published');
      } else if (result.error === 'signed_out') setNeedsSignIn(true);
      else setNotice(result.error);
    }
    setPublishing(false);
  }

  function onSignedIn(userId: string) {
    // Another account must not continue on this page; the unsaved copy stays on this device
    if (userId !== user.id) return window.location.reload();
    setNeedsSignIn(false);
    autosave.current?.resume();
  }

  function editFromPreview(id: string) {
    setSection('links');
    setOpenLink(id);
  }

  return (
    <EditorContext value={store}>
      <div className="flex min-h-dvh flex-col lg:h-dvh">
        <EditorHeader
          email={user.email}
          status={status}
          publishing={publishing}
          canPublish={isValid}
          onPublish={publish}
          onAddress={() => setDialog('address')}
          onQrCode={() => setDialog('qr')}
        />
        <div className="grid min-h-0 grow lg:grid-cols-[minmax(0,1fr)_minmax(420px,44%)]">
          <main className="flex min-h-0 min-w-0 flex-col">
            <SectionTabs section={section} onChange={setSection} />
            <div className="min-h-0 grow overflow-y-auto">
              <div className={cn('mx-auto max-w-2xl space-y-6 px-5 py-6 sm:px-8', section === 'preview' && 'max-lg:hidden')}>
                {notice && <Notice tone={notice === 'published' ? 'good' : 'bad'}>{notice === 'published' ? t('editor.published') : t(`errors.action.${notice}`)}</Notice>}
                {(section === 'profile' || section === 'preview') && <ProfilePanel />}
                {section === 'links' && <LinksPanel openLink={openLink} onOpenLink={setOpenLink} />}
                {section === 'theme' && <ThemePanel />}
                {section === 'stats' && <StatsPanel />}
              </div>
            </div>
          </main>
          <aside aria-label={t('editor.preview')} className={cn('min-h-0 justify-center border-line lg:flex lg:border-l lg:p-6', section === 'preview' ? 'flex h-[calc(100dvh-11rem)] p-4 lg:h-auto' : 'hidden')}>
            <PhoneFrame>
              <Preview onEditLink={editFromPreview} />
            </PhoneFrame>
          </aside>
        </div>
      </div>

      {(saveStatus === 'signed_out' || needsSignIn) && <AuthDialog sessionExpired onSignedIn={onSignedIn} />}
      {saveStatus === 'conflict' && <ConflictDialog />}
      {storedDraft && <RestoreDialog stored={storedDraft} onDone={() => setStoredDraft(null)} />}
      {legacyPage && <ImportDialog legacyPage={legacyPage} onDone={() => setLegacyPage(null)} />}
      {dialog === 'qr' && <QrDialog onClose={() => setDialog(null)} />}
      {(dialog === 'address' || dialog === 'addressThenPublish') && (
        <AddressDialog
          willPublish={dialog === 'addressThenPublish'}
          onClose={() => setDialog(null)}
          onSignedOut={() => setNeedsSignIn(true)}
          onSaved={() => {
            setDialog(null);
            if (dialog === 'addressThenPublish') void publish();
          }}
        />
      )}
    </EditorContext>
  );
}

function Preview({ onEditLink }: { onEditLink: (id: string) => void }) {
  const t = useTranslations('editor');
  const draft = useEditor((state) => state.draft);
  return <PageView page={draft} emptyText={t('noLinksBody')} onEditLink={onEditLink} />;
}
