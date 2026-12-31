'use client';

import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ICON_NAMES } from '@/components/page/LinkIcon';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField } from '@/components/ui/Field';
import { getIconForUrl, normalizeUrl } from '@/lib/links';
import { LIMITS } from '@/lib/page/schema';
import type { LinkContent } from '@/lib/page/store';

type LinkFormProps = { initial?: LinkContent; onSave: (content: LinkContent) => void; onCancel: () => void };

export function LinkForm({ initial, onSave, onCancel }: LinkFormProps) {
  const t = useTranslations();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [url, setUrl] = useState(initial?.url ?? '');
  const [icon, setIcon] = useState(initial && initial.icon !== getIconForUrl(initial.url) ? initial.icon : '');
  const [submitted, setSubmitted] = useState(false);
  const safeUrl = normalizeUrl(url);
  const isReady = Boolean(title.trim() && safeUrl && safeUrl.length <= LIMITS.url);

  function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (isReady && safeUrl) onSave({ title: title.trim(), url: safeUrl, icon: icon || getIconForUrl(safeUrl) });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border-2 border-enamel bg-surface p-5">
      <TextField
        label={t('editor.linkTitle')}
        placeholder={t('editor.linkTitlePlaceholder')}
        autoFocus
        value={title}
        maxLength={LIMITS.linkTitle}
        error={submitted && !title.trim() ? t('editor.linkTitleRequired') : null}
        onChange={(event) => setTitle(event.target.value)}
      />
      <TextField
        label={t('editor.linkUrl')}
        placeholder={t('editor.linkUrlPlaceholder')}
        autoCapitalize="none"
        spellCheck={false}
        value={url}
        error={submitted && !safeUrl ? t('editor.linkUrlInvalid') : null}
        onChange={(event) => setUrl(event.target.value)}
      />
      <SelectField label={t('editor.icon')} value={icon} onChange={(event) => setIcon(event.target.value)}>
        <option value="">{t('editor.iconAuto')}</option>
        {ICON_NAMES.map((name) => (
          <option key={name} value={name}>
            {t(`icons.${name}`)}
          </option>
        ))}
      </SelectField>
      <div className="flex gap-2">
        <Button type="submit">{t('editor.saveLink')}</Button>
        <Button variant="secondary" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  );
}
