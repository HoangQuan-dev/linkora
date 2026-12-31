'use client';

import { FileText, FileUp, LoaderCircle, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Button, buttonClass, IconButton } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { callAction } from '@/lib/page/call-action';
import { addKnowledgeFile, getKnowledge, learnPage, removeKnowledgeFile } from '@/lib/page/knowledge';
import type { Knowledge, KnowledgeFile } from '@/lib/page/types';
import { createBrowserSupabase } from '@/lib/supabase/browser';
import { cn } from '@/lib/utils';
import { useEditor } from '../EditorContext';

const MAX_FILES = 3;
const MAX_BYTES = 10 * 1024 * 1024;
const POLL_MS = 2500;
// About a minute for the service to start
const MAX_POLLS = 24;

/** Uploads the file, then lets the AI read it. */
async function addFile(pageId: string, file: File): Promise<'type' | 'size' | 'upload' | null> {
  if (file.type !== 'application/pdf') return 'type';
  if (file.size > MAX_BYTES) return 'size';
  const supabase = createBrowserSupabase();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return 'upload';
  const path = `${data.session.user.id}/${crypto.randomUUID()}.pdf`;
  const { error } = await supabase.storage.from('knowledge-files').upload(path, file, { contentType: file.type });
  if (error) return 'upload';
  const added = await callAction(addKnowledgeFile(pageId, file.name.slice(-200), path));
  return added.ok ? null : 'upload';
}

export function AiKnowledge() {
  const t = useTranslations('knowledge');
  const pageId = useEditor((state) => state.pageId);
  const publishedVersion = useEditor((state) => state.publishedVersion);
  const [knowledge, setKnowledge] = useState<Knowledge | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<'uploading' | 'other' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pollsLeft, setPollsLeft] = useState(MAX_POLLS);
  // The run that was the last one when the owner changed something; the next one has yet to start
  const [askedAfter, setAskedAfter] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await callAction(getKnowledge(pageId));
    setLoadFailed(!result.ok);
    if (result.ok) setKnowledge(result.data);
  }, [pageId]);

  useEffect(() => {
    setPollsLeft(MAX_POLLS);
    void load();
  }, [load, publishedVersion]);

  const files = knowledge?.files ?? [];
  const isReading = knowledge?.state === 'indexing';
  const isWaiting =
    knowledge?.state === 'outdated' || files.some((file) => file.status === 'waiting') || (askedAfter !== null && askedAfter === knowledge?.updatedAt);
  const isPolling = isReading || (isWaiting && pollsLeft > 0);
  useEffect(() => {
    if (!isPolling) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setPollsLeft((left) => left - 1);
      void load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [isPolling, load]);

  /** Runs one change at a time and shows its result. */
  async function run(change: () => Promise<string | null>, kind: 'uploading' | 'other' = 'other') {
    setBusy(kind);
    setProblem(null);
    setAskedAfter(knowledge?.updatedAt ?? null);
    setPollsLeft(MAX_POLLS);
    setProblem(await change().catch(() => t('loadFailed')));
    await load();
    setBusy(null);
  }

  const canRetry = !isPolling && (isWaiting || knowledge?.state === 'failed' || files.some((file) => file.error === 'download'));
  const shownState = knowledge?.state === 'failed' && isPolling ? 'indexing' : knowledge?.state;

  return (
    <section aria-labelledby="knowledge-title" className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div>
        <h2 id="knowledge-title" className="wide text-lg font-bold">
          {t('title')}
        </h2>
        <p className="mt-1 text-sm text-muted">{t('body')}</p>
      </div>

      {shownState && (
        <div role="status" className={cn('flex flex-wrap items-center gap-2 font-semibold', shownState === 'ready' && 'text-good', shownState === 'failed' && 'text-bad')}>
          {shownState === 'indexing' && <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />}
          {t(`states.${shownState}`)}
        </div>
      )}
      {loadFailed && <Notice tone="bad">{t('loadFailed')}</Notice>}
      {(canRetry || loadFailed) && (
        <Button
          variant="secondary"
          disabled={busy !== null}
          onClick={() =>
            run(async () => {
              await learnPage(pageId);
              return null;
            })
          }
        >
          {t('retry')}
        </Button>
      )}

      {files.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 py-2">
              <FileText className="size-5 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0 grow">
                <p className="truncate font-semibold">{file.name}</p>
                <p className={cn('text-sm', file.error ? 'text-bad' : 'text-muted')}>{t(`files.${fileState(file)}`)}</p>
              </div>
              <IconButton
                label={t('remove', { name: file.name })}
                disabled={busy !== null}
                onClick={() => run(async () => ((await callAction(removeKnowledgeFile(pageId, file.id))).ok ? null : t('errors.remove', { name: file.name })))}
              >
                <X className="size-5" aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      {knowledge && files.length < MAX_FILES && (
        <div className="flex flex-wrap items-center gap-3">
          <label className={buttonClass('secondary', cn('has-focus-visible:outline-3 has-focus-visible:outline-link', busy ? 'opacity-60' : 'cursor-pointer'))}>
            <FileUp className="size-5" aria-hidden />
            {busy === 'uploading' ? t('uploading') : t('add')}
            <input
              type="file"
              accept="application/pdf"
              disabled={busy !== null}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                void run(async () => {
                  const error = await addFile(pageId, file);
                  return error && t(`errors.${error}`, { name: file.name });
                }, 'uploading');
              }}
            />
          </label>
          <p className="text-sm text-muted">{t('limit')}</p>
        </div>
      )}
      {problem && <Notice tone="bad">{problem}</Notice>}
    </section>
  );
}

const fileState = (file: KnowledgeFile) => file.error ?? (file.status === 'ready' ? 'ready' : 'waiting');
