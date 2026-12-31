'use client';

import { CircleAlert, LoaderCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BlockView } from '@/components/page/BlockView';
import { useBlockName } from '@/components/page/use-block-name';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { COMMAND_LIMIT, missingFields, readDraftReply, type DraftError, type DraftRefusal } from '@/lib/ai/block-drafts';
import type { BlockData } from '@/lib/page/blocks';
import { MAX_BLOCKS } from '@/lib/page/schema';
import { gradientCss } from '@/lib/page/themes';
import { useEditor } from '../EditorContext';
import { BlockForm } from './BlockForm';

type BlockAssistantProps = { onAdded: (count: number) => void; onCancel: () => void; onSignedOut: () => void };
type Problem = Exclude<DraftError, 'signed_out'> | Exclude<DraftRefusal, 'none'>;

const EXAMPLES = ['prices', 'questions', 'about'] as const;

/** Turns a description into drafts. They are only on the page once the owner adds them. */
export function BlockAssistant({ onAdded, onCancel, onSignedOut }: BlockAssistantProps) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const pageId = useEditor((state) => state.pageId);
  const addBlocks = useEditor((state) => state.addBlocks);
  const countOpenChanges = useEditor((state) => state.countOpenChanges);
  const room = useEditor((state) => MAX_BLOCKS - state.draft.blocks.length);
  const [command, setCommand] = useState('');
  const [drafts, setDrafts] = useState<BlockData[]>([]);
  const [editing, setEditing] = useState<string[]>([]);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const section = useRef<HTMLElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const hasWork = command.trim() !== '' || drafts.length > 0;
  const isComplete = editing.length === 0 && drafts.every((draft) => missingFields(draft).length === 0);

  useEffect(() => {
    section.current?.querySelector('textarea')?.focus();
    return () => request.current?.abort();
  }, []);

  useEffect(() => {
    if (!hasWork) return;
    countOpenChanges(1);
    return () => countOpenChanges(-1);
  }, [hasWork, countOpenChanges]);

  async function ask() {
    const current = new AbortController();
    request.current = current;
    setIsReplacing(false);
    setProblem(null);
    setIsWorking(true);
    const reply = await fetch('/api/blocks/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageId, command }),
      signal: current.signal,
    }).then(readDraftReply, () => ({ ok: false, reason: 'failed' }) as const);
    // Stopped, so a late reply must not change anything
    if (current.signal.aborted) return;

    setIsWorking(false);
    if (!reply.ok) return reply.reason === 'signed_out' ? onSignedOut() : setProblem(reply.reason);
    if (reply.refused !== 'none') setProblem(reply.refused);
    if (reply.blocks.length === 0) return;
    setEditing([]);
    setDrafts(reply.blocks.map((draft) => ({ ...draft, id: crypto.randomUUID(), isVisible: true })));
  }

  useEffect(() => {
    // Someone who went on to other work keeps their place
    const { activeElement } = document;
    if (drafts.length > 0 && (activeElement === document.body || section.current?.contains(activeElement))) result.current?.focus();
    // Only for a new set of drafts, not after each correction
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWorking]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (drafts.length > 0) setIsReplacing(true);
    else void ask();
  }

  function stop() {
    request.current?.abort();
    setIsWorking(false);
  }

  const closeForm = (id: string) => setEditing((open) => open.filter((other) => other !== id));

  return (
    <section ref={section} aria-label={t('title')} className="space-y-5 rounded-xl border-2 border-enamel bg-surface p-4 sm:p-5">
      <form onSubmit={submit} className="space-y-4">
        <h2 className="wide text-lg font-bold">{t('title')}</h2>
        <TextArea
          label={t('command')}
          hint={t('hint')}
          placeholder={t('placeholder')}
          maxLength={COMMAND_LIMIT}
          value={command}
          onChange={(event) => setCommand(event.target.value)}
        />
        {!hasWork && (
          <div role="group" aria-label={t('examplesLabel')} className="space-y-2">
            <p className="text-sm text-muted">{t('examplesLabel')}</p>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setCommand(t(`examples.${example}`));
                  section.current?.querySelector('textarea')?.focus();
                }}
                className="block min-h-11 w-full rounded-lg border border-line px-3.5 py-2.5 text-left hover:bg-ground"
              >
                {t(`examples.${example}`)}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant={drafts.length > 0 ? 'secondary' : 'primary'} disabled={isWorking || command.trim() === ''}>
            {t('create')}
          </Button>
          {isWorking ? (
            <Button variant="secondary" onClick={stop}>
              {t('stop')}
            </Button>
          ) : (
            <Button variant="secondary" onClick={onCancel}>
              {common('cancel')}
            </Button>
          )}
          <p role="status" className="flex items-center gap-2 text-sm text-muted">
            {isWorking && (
              <>
                <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                {t('working')}
              </>
            )}
          </p>
        </div>
        {problem && <Notice tone="bad">{t(`problems.${problem}`)}</Notice>}
      </form>

      {drafts.length > 0 && (
        <div className="space-y-4 border-t border-line pt-5">
          <div>
            <h3 ref={result} tabIndex={-1} className="font-semibold outline-none">
              {t('drafts')}
            </h3>
            <p className="text-sm text-muted">{t('check')}</p>
          </div>
          <ul aria-label={t('drafts')} className="space-y-5">
            {drafts.map((draft) => (
              <li key={draft.id}>
                {editing.includes(draft.id) ? (
                  <BlockForm
                    type={draft.type}
                    initial={draft.content}
                    onCancel={() => closeForm(draft.id)}
                    onSave={(content) => {
                      setDrafts((all) => all.map((other) => (other.id === draft.id ? ({ ...other, content } as BlockData) : other)));
                      closeForm(draft.id);
                    }}
                  />
                ) : (
                  <DraftPreview
                    draft={draft}
                    onEdit={() => setEditing((open) => [...open, draft.id])}
                    onRemove={() => setDrafts((all) => all.filter((other) => other.id !== draft.id))}
                  />
                )}
              </li>
            ))}
          </ul>
          {drafts.length > room && <Notice tone="bad">{t('noRoom', { count: room })}</Notice>}
          {!isComplete && <p className="text-sm text-muted">{t('finishFirst')}</p>}
          <Button disabled={!isComplete || isWorking || drafts.length > room} onClick={() => addBlocks(drafts) && onAdded(drafts.length)}>
            {t('add', { count: drafts.length })}
          </Button>
        </div>
      )}

      {isReplacing && (
        <Dialog title={t('replaceTitle')} onClose={() => setIsReplacing(false)}>
          <p>{t('replaceBody')}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={ask}>{t('replace')}</Button>
            <Button variant="secondary" onClick={() => setIsReplacing(false)}>
              {t('keep')}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function DraftPreview({ draft, onEdit, onRemove }: { draft: BlockData; onEdit: () => void; onRemove: () => void }) {
  const t = useTranslations('assistant');
  const types = useTranslations('blocks.types');
  const name = useBlockName()(draft);
  const theme = useEditor((state) => state.draft.theme);
  const picture = useRef<HTMLDivElement>(null);
  const isMissing = missingFields(draft).length > 0;

  useEffect(() => {
    // The answers are what the owner has to check
    picture.current?.querySelectorAll('details').forEach((answer) => (answer.open = true));
  }, []);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="font-semibold">{types(draft.type)}</p>
        {isMissing && (
          <p className="flex items-center gap-1.5 text-sm font-semibold text-bad">
            <CircleAlert className="size-4" aria-hidden />
            {t('incomplete')}
          </p>
        )}
      </div>
      <div
        ref={picture}
        inert
        className="rounded-xl border border-line p-3"
        style={{ backgroundColor: theme.backgroundColor, backgroundImage: theme.backgroundGradient && gradientCss(theme.backgroundGradient), color: theme.textColor }}
      >
        <BlockView block={draft} theme={theme} />
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" aria-label={t(isMissing ? 'fillNamed' : 'editNamed', { name })} onClick={onEdit}>
          {t(isMissing ? 'fill' : 'edit')}
        </Button>
        <Button variant="quiet" aria-label={t('removeNamed', { name })} onClick={onRemove}>
          {t('remove')}
        </Button>
      </div>
    </div>
  );
}
