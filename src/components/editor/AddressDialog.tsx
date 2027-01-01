'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { setUsername } from '@/lib/page/actions';
import { callAction } from '@/lib/page/call-action';
import { parseUsername } from '@/lib/page/username';
import { readWantedUsername } from '@/lib/page/wanted-username';
import { useEditor } from './EditorContext';

type AddressDialogProps = { willPublish: boolean; onClose: () => void; onSaved: () => void; onSignedOut: () => void };

export function AddressDialog({ willPublish, onClose, onSaved, onSignedOut }: AddressDialogProps) {
  const t = useTranslations();
  const pageId = useEditor((state) => state.pageId);
  const current = useEditor((state) => state.username);
  const isLive = useEditor((state) => state.publishedVersion !== null);
  const storeUsername = useEditor((state) => state.setUsername);
  const [input, setInput] = useState(() => current ?? readWantedUsername());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const parsed = parseUsername(input);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!parsed.ok) return setError(t(`address.${parsed.reason}`));
    setBusy(true);
    const result = await callAction(setUsername(pageId, parsed.username));
    setBusy(false);
    if (result.ok) {
      storeUsername(result.data.username);
      onSaved();
    } else if (result.error === 'signed_out') onSignedOut();
    else setError(t(`errors.action.${result.error}`));
  }

  return (
    <Dialog title={t('address.title')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="plate px-5 py-4 text-2xl wrap-anywhere" aria-hidden>
          /u/{input.trim().toLowerCase() || '…'}
        </div>
        <TextField
          label={t('address.label')}
          hint={t('address.hint')}
          error={error}
          value={input}
          autoFocus
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setInput(event.target.value);
            setError(null);
          }}
        />
        {isLive && current && parsed.ok && parsed.username !== current && <p className="font-semibold text-bad">{t('address.warning', { username: current })}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          {t(willPublish ? 'address.saveAndPublish' : 'address.save')}
        </Button>
      </form>
    </Dialog>
  );
}
