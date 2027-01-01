'use client';

import { LoaderCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { decisionSchema, type ChatConfirmation, type ChatDecision } from '@/lib/ai/chat-reply';
import type { Theme } from '@/lib/page/schema';
import { accentStyle } from './block-parts';

type LeadSummaryProps = {
  confirmation: ChatConfirmation;
  username: string;
  theme: Theme;
  /** Whether the keyboard moves here when the summary appears. */
  takesFocus: boolean;
  /** While a message is answered, which may change the summary. */
  disabled: boolean;
  /** True while the decision is on its way. */
  onSending: (isSending: boolean) => void;
  onDone: (decision: ChatDecision) => void;
};

/** What will be sent to the owner. Nothing is sent before the visitor agrees. */
export function LeadSummary({ confirmation, username, theme, takesFocus, disabled, onSending, onDone }: LeadSummaryProps) {
  const t = useTranslations('chat.lead');
  const privacy = useTranslations('privacy');
  const [sending, setSending] = useState<'agree' | 'cancel' | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const section = useRef<HTMLElement>(null);
  const titleId = useId();

  const [focusAtStart] = useState(takesFocus);
  useEffect(() => {
    if (focusAtStart) section.current?.focus();
  }, [focusAtStart]);

  async function decide(agree: boolean) {
    setSending(agree ? 'agree' : 'cancel');
    setHasFailed(false);
    onSending(true);
    try {
      const response = await fetch('/api/chat/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, confirmationId: confirmation.id, agree }),
      });
      onDone(decisionSchema.parse(await response.json()));
    } catch {
      setHasFailed(true);
      setSending(null);
    }
    onSending(false);
  }

  const details = [
    ...confirmation.items,
    ...(confirmation.name ? [{ question: t('name'), answer: confirmation.name }] : []),
    { question: t('contact'), answer: confirmation.contact },
  ];

  return (
    <section ref={section} tabIndex={-1} aria-labelledby={titleId} className="space-y-4 rounded-lg border-2 p-4 focus-visible:outline-current" style={{ borderColor: theme.primaryColor }}>
      <h3 id={titleId} className="font-bold">
        {t('title')}
      </h3>
      <dl className="space-y-3">
        {details.map(({ question, answer }, index) => (
          <div key={index}>
            <dt className="text-sm opacity-80 wrap-anywhere">{question}</dt>
            <dd className="font-semibold whitespace-pre-line wrap-anywhere">{answer}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm leading-relaxed">
        {t('consent')}{' '}
        <a href="/privacy" target="_blank" className="underline underline-offset-4">
          {privacy('title')}
        </a>
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled || sending !== null}
          onClick={() => decide(true)}
          className="flex min-h-12 grow items-center justify-center gap-2 rounded-lg px-4 font-semibold focus-visible:outline-current disabled:opacity-60"
          style={accentStyle(theme)}
        >
          {sending === 'agree' && <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />}
          {t(sending === 'agree' ? 'sending' : 'agree')}
        </button>
        <button
          type="button"
          disabled={disabled || sending !== null}
          onClick={() => decide(false)}
          className="min-h-12 rounded-lg border border-current/60 px-4 font-semibold focus-visible:outline-current disabled:opacity-60"
        >
          {t('cancel')}
        </button>
      </div>
      {hasFailed && (
        <p role="alert" className="font-semibold">
          {t('failed')}
        </p>
      )}
    </section>
  );
}
