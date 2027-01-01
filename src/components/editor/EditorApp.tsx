'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { LeadsPanel } from '@/components/leads/LeadsPanel';
import { PageView } from '@/components/page/PageView';
import { StatsPanel } from '@/components/stats/StatsPanel';
import { Notice } from '@/components/ui/Notice';
import { PhoneFrame } from '@/components/ui/PhoneFrame';
import { env } from '@/lib/env';
import { publishPage, saveDraft } from '@/lib/page/actions';
import { createAutosave, readStoredDraft, type Autosave, type StoredDraft } from '@/lib/page/autosave';
import { callAction } from '@/lib/page/call-action';
import { LEGACY_IMPORT_KEY, LEGACY_STORE_KEY, readLegacyPage, type LegacyPage } from '@/lib/page/legacy-import';
import { countNewLeads } from '@/lib/page/leads';
import { pageDraftSchema } from '@/lib/page/schema';
import { createEditorStore } from '@/lib/page/store';
import type { ActionError, OwnerPage, SaveStatus } from '@/lib/page/types';
import { cn } from '@/lib/utils';
import { AddressDialog } from './AddressDialog';
import { BlocksPanel } from './blocks/BlocksPanel';
import { ConflictDialog } from './ConflictDialog';
import { EditorContext, useEditor } from './EditorContext';
import { EditorHeader } from './EditorHeader';
import { ImportDialog } from './ImportDialog';
import { ProfilePanel } from './ProfilePanel';
import { QrDialog } from './QrDialog';
import { RestoreDialog } from './RestoreDialog';
import { SectionTabs, type Section } from './SectionTabs';
import { TemplateDialog } from './TemplateDialog';
import { ThemePanel } from './ThemePanel';

type EditorAppProps = { initialPage: OwnerPage; user: { id: string; email: string }; initialSection: Section; hasAssistant: boolean; openReports: number | null };

export function EditorApp({ initialPage, user, initialSection, hasAssistant, openReports }: EditorAppProps) {
  const t = useTranslations();
  const [store] = useState(() => createEditorStore(initialPage));
  const autosave = useRef<Autosave | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isValid, setIsValid] = useState(true);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [section, setSection] = useState<Section>(initialSection);
  const [newLeads, setNewLeads] = useState(0);
  const [openBlocks, setOpenBlocks] = useState<string[]>([]);
  const [dialog, setDialog] = useState<'address' | 'addressThenPublish' | 'qr' | null>(null);
  const [storedDraft, setStoredDraft] = useState<StoredDraft | null>(null);
  const [legacyPage, setLegacyPage] = useState<LegacyPage | null>(null);
  const [choosingTemplate, setChoosingTemplate] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<'published' | 'openForm' | ActionError | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const hasOpenChanges = useStore(store, (state) => state.openChanges > 0);

  // An invalid field is never sent, so the page is not saved whatever the queue says
  const status: SaveStatus = !isValid || (hasOpenChanges && saveStatus === 'saved') ? 'unsaved' : saveStatus;

  useEffect(() => {
    const { pageId, revision } = initialPage;
    let savedTitle = initialPage.draft.title;
    const queue = createAutosave({ pageId, revision, save: saveDraft, storage: localStorage, onStatus: setSaveStatus });
    autosave.current = queue;
    const unsubscribe = store.subscribe(({ draft }, previous) => {
      if (draft === previous.draft) return;
      setNotice(null);
      if (draft.title.trim()) savedTitle = draft.title;
      // An empty name must not hold back the rest of the page
      const savable = { ...draft, title: savedTitle };
      const valid = pageDraftSchema.safeParse(savable).success;
      setIsValid(valid);
      if (valid) queue.change(savable);
    });

    const stored = readStoredDraft(localStorage, pageId);
    if (stored?.baseRevision === revision) store.getState().replaceDraft(stored.draft);
    else if (stored) setStoredDraft(stored);
    else if (revision === 0) {
      const legacy = localStorage.getItem(LEGACY_IMPORT_KEY) ? null : readLegacyPage(localStorage.getItem(LEGACY_STORE_KEY));
      setLegacyPage(legacy);
      setChoosingTemplate(true);
    }

    return () => {
      unsubscribe();
      queue.dispose();
    };
  }, [initialPage, store]);

  useEffect(() => {
    // After a conflict a copy stays on this device, and the only way on is to reload
    if (status === 'saved' || status === 'conflict') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [notice]);

  const countLeads = useCallback(async () => {
    const result = await callAction(countNewLeads(initialPage.pageId));
    // The number is a hint; the tab itself says when something is wrong
    if (result.ok) setNewLeads(result.data);
  }, [initialPage.pageId]);

  useEffect(() => {
    void countLeads();
    window.addEventListener('focus', countLeads);
    return () => window.removeEventListener('focus', countLeads);
  }, [countLeads, section]);

  async function publish() {
    if (hasOpenChanges) {
      setSection('blocks');
      return setNotice('openForm');
    }
    if (!store.getState().username) return setDialog('addressThenPublish');
    setPublishing(true);
    setNotice(null);
    const revision = await autosave.current?.flush();
    if (typeof revision === 'number') {
      const { draft } = store.getState();
      const result = await callAction(publishPage(initialPage.pageId, revision));
      if (result.ok) {
        store.getState().setPublished(result.data.version, draft);
        setNotice('published');
      } else if (result.error === 'signed_out') setNeedsSignIn(true);
      else if (result.error === 'conflict') setSaveStatus('conflict');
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

  const openBlockForm = (id: string) => setOpenBlocks((open) => [...open.filter((other) => other !== id), id]);
  const closeBlockForm = (id: string) => setOpenBlocks((open) => open.filter((other) => other !== id));

  function editFromPreview(id: string) {
    setSection('blocks');
    openBlockForm(id);
  }

  return (
    <EditorContext value={store}>
      <div className="flex min-h-dvh flex-col lg:h-dvh">
        <EditorHeader
          email={user.email}
          openReports={openReports}
          status={status}
          publishing={publishing}
          canPublish={isValid}
          onPublish={publish}
          onAddress={() => setDialog('address')}
          onQrCode={() => setDialog('qr')}
        />
        <div className="grid min-h-0 grow lg:grid-cols-[minmax(0,1fr)_minmax(420px,44%)]">
          <main className="flex min-h-0 min-w-0 flex-col">
            <SectionTabs section={section} newLeads={newLeads} onChange={setSection} />
            <div className="min-h-0 grow overflow-y-auto">
              <div className={cn('mx-auto max-w-2xl space-y-6 px-5 py-6 sm:px-8', section === 'preview' && 'max-lg:hidden')}>
                {initialPage.hiddenReason && <Notice tone="bad">{t('editor.hidden', { reason: initialPage.hiddenReason, email: env.contactEmail })}</Notice>}
                {!isValid && <Notice tone="bad">{t('errors.action.invalid')}</Notice>}
                <div ref={noticeRef} className="scroll-my-32 empty:hidden">
                  {notice === 'published' && <Notice tone="good">{t(initialPage.hiddenReason ? 'editor.publishedHidden' : 'editor.published')}</Notice>}
                  {notice === 'openForm' && hasOpenChanges && <Notice tone="bad">{t('editor.openForm')}</Notice>}
                  {notice && notice !== 'published' && notice !== 'openForm' && <Notice tone="bad">{t(`errors.action.${notice}`)}</Notice>}
                </div>
                {(section === 'profile' || section === 'preview') && <ProfilePanel />}
                {/* Stays mounted, so an open form keeps its text while another section is shown */}
                <div hidden={section !== 'blocks'} className="space-y-6">
                  <BlocksPanel
                    openBlocks={openBlocks}
                    onOpen={openBlockForm}
                    onClose={closeBlockForm}
                    hasAssistant={hasAssistant}
                    onSignedOut={() => setNeedsSignIn(true)}
                  />
                </div>
                {section === 'theme' && <ThemePanel />}
                {section === 'leads' && <LeadsPanel onChanged={countLeads} />}
                {section === 'stats' && <StatsPanel />}
              </div>
            </div>
          </main>
          <aside aria-label={t('editor.preview')} className={cn('min-h-0 justify-center border-line lg:flex lg:border-l lg:p-6', section === 'preview' ? 'flex h-[calc(100dvh-11rem)] p-4 lg:h-auto' : 'hidden')}>
            <PhoneFrame>
              <Preview onEditBlock={editFromPreview} />
            </PhoneFrame>
          </aside>
        </div>
      </div>

      {(saveStatus === 'signed_out' || needsSignIn) && <AuthDialog sessionExpired onSignedIn={onSignedIn} />}
      {saveStatus === 'conflict' && <ConflictDialog />}
      {storedDraft && <RestoreDialog stored={storedDraft} onDone={() => setStoredDraft(null)} />}
      {legacyPage && <ImportDialog legacyPage={legacyPage} onDone={() => setLegacyPage(null)} />}
      {choosingTemplate && !legacyPage && <TemplateDialog onDone={() => setChoosingTemplate(false)} />}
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

function Preview({ onEditBlock }: { onEditBlock: (id: string) => void }) {
  const t = useTranslations('editor');
  const draft = useEditor((state) => state.draft);
  return <PageView page={draft} emptyText={t('emptyPreview')} onEditBlock={onEditBlock} />;
}
