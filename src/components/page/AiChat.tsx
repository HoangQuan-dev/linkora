'use client';

import { LoaderCircle, SendHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { chatHistorySchema, MESSAGE_LIMIT, readChatReply, type ChatError, type ChatMessage, type ChatSource } from '@/lib/ai/chat-reply';
import type { BlockContent } from '@/lib/page/blocks';
import type { Theme } from '@/lib/page/schema';
import { accentStyle, ActionButton, Card } from './block-parts';

type AiChatProps = { content: BlockContent['ai']; theme: Theme; username?: string };

export function AiChat({ content, theme, username }: AiChatProps) {
  const t = useTranslations('chat');
  const [isAvailable, setIsAvailable] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const [error, setError] = useState<ChatError | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!username) return;
    let isCurrent = true;
    fetch(`/api/chat?username=${encodeURIComponent(username)}`)
      .then(async (response) => chatHistorySchema.parse(await response.json()))
      .catch(() => ({ available: false, messages: [] }))
      .then((history) => {
        if (!isCurrent) return;
        setIsAvailable(history.available);
        // A question asked before this arrived is newer
        setMessages((current) => (current.length ? current : history.messages));
      });
    return () => {
      isCurrent = false;
    };
  }, [username]);

  useEffect(() => {
    if (messages.length || asked) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, asked]);

  async function send(question: string) {
    if (!question || asked || !username) return;
    setAsked(question);
    setText('');
    setError(null);
    const reply = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, message: question }),
    })
      .then(readChatReply)
      .catch(() => ({ ok: false, reason: 'failed' }) as const);
    setAsked(null);
    if (reply.ok) {
      setMessages((current) => [...current, { role: 'visitor', text: question, sources: [] }, { role: 'ai', ...reply.answer }]);
    } else {
      setError(reply.reason);
      // Something new may have been typed meanwhile
      setText((current) => current || question);
    }
  }

  return (
    <Card theme={theme}>
      <div className="space-y-4 p-4">
        <div>
          <h2 className="text-lg font-bold wrap-anywhere">{content.title || t('title')}</h2>
          <p className="text-sm opacity-80">{isAvailable ? t('isAi') : t('off')}</p>
        </div>

        {isAvailable && (
          <>
            <div ref={log} role="log" aria-label={content.title || t('title')} tabIndex={0} className="max-h-104 space-y-3 overflow-y-auto focus-visible:outline-current">
              <Bubble message={{ role: 'ai', text: content.greeting, sources: [] }} theme={theme} />
              {messages.map((message, index) => (
                <Bubble key={index} message={message} theme={theme} />
              ))}
              {asked && (
                <>
                  <Bubble message={{ role: 'visitor', text: asked, sources: [] }} theme={theme} />
                  <p className="flex items-center gap-2 text-sm">
                    <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                    {t('answering')}
                  </p>
                </>
              )}
            </div>

            {messages.length === 0 && !asked && content.suggestions.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {content.suggestions.map(({ question }, index) => (
                  <li key={index}>
                    <button type="button" onClick={() => send(question)} className="min-h-11 rounded-lg border border-current/40 px-3 py-2 text-left wrap-anywhere focus-visible:outline-current">
                      {question}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form
              className="flex gap-2"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                void send(text.trim());
              }}
            >
              <input
                aria-label={t('inputLabel')}
                placeholder={t('placeholder')}
                value={text}
                maxLength={MESSAGE_LIMIT}
                enterKeyHint="send"
                autoComplete="off"
                onChange={(event) => setText(event.target.value)}
                className="min-h-12 min-w-0 grow rounded-lg border border-current/60 bg-transparent px-3 text-base placeholder:text-current placeholder:opacity-70 focus-visible:outline-current"
              />
              <button
                type="submit"
                aria-label={t('send')}
                disabled={!text.trim() || asked !== null}
                className="flex size-12 shrink-0 items-center justify-center rounded-lg focus-visible:outline-current disabled:opacity-50"
                style={accentStyle(theme)}
              >
                <SendHorizontal className="size-5" aria-hidden />
              </button>
            </form>
            {error && (
              <p role="alert" className="font-semibold">
                {t(`errors.${error}`)}
              </p>
            )}
          </>
        )}

        <div role="group" aria-label={t('contact')} className="space-y-2 border-t border-current/15 pt-4">
          {content.contacts.map((contact, index) => (
            <ActionButton key={index} {...contact} theme={theme} />
          ))}
        </div>
      </div>
    </Card>
  );
}

function Bubble({ message, theme }: { message: ChatMessage; theme: Theme }) {
  const t = useTranslations('chat');
  const isVisitor = message.role === 'visitor';
  return (
    <div className={isVisitor ? 'ml-10 flex justify-end' : 'mr-6'}>
      <div className={isVisitor ? 'rounded-lg px-3 py-2' : 'border-l-3 pl-3'} style={isVisitor ? accentStyle(theme) : { borderColor: theme.primaryColor }}>
        <span className="sr-only">{t(isVisitor ? 'you' : 'ai')}: </span>
        <span className="leading-relaxed whitespace-pre-line wrap-anywhere">{message.text}</span>
        {message.sources.length > 0 && (
          <ul>
            {message.sources.map((source, index) => (
              <li key={index}>
                <Source source={source} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Source({ source }: { source: ChatSource }) {
  const t = useTranslations('chat');
  const title = source.title || t('sourceUnnamed');
  const name = t('source', { name: source.pageNumber ? t('sourcePage', { name: title, page: source.pageNumber }) : title });
  if (!source.blockId) return <span className="block py-1 text-sm opacity-80 wrap-anywhere">{name}</span>;
  return (
    <button type="button" onClick={() => showBlock(`block-${source.blockId}`)} className="min-h-11 text-left text-sm underline underline-offset-4 wrap-anywhere focus-visible:outline-current">
      {name}
    </button>
  );
}

/** Scrolls to a block and outlines it for a moment. */
function showBlock(id: string) {
  const block = document.getElementById(id);
  if (!block) return;
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  block.querySelector('details:not([open])')?.setAttribute('open', '');
  block.scrollIntoView({ behavior: isCalm ? 'auto' : 'smooth', block: 'center' });
  block.animate([{ outline: '3px solid currentColor', outlineOffset: '4px', borderRadius: '0.75rem' }, { outline: '3px solid transparent', outlineOffset: '4px', borderRadius: '0.75rem' }], { duration: 2500, easing: 'ease-in' });
}
