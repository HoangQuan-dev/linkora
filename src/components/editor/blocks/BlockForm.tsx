'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ComponentType, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { contentSchemas, tidyContent, type BlockContent, type BlockType } from '@/lib/page/blocks';
import { useEditor } from '../EditorContext';
import { BLOCK_FIELDS, type FieldsProps } from './fields';

type BlockFormProps<Type extends BlockType> = {
  type: Type;
  initial: BlockContent[Type];
  onSave: (content: BlockContent[Type]) => void;
  onCancel: () => void;
};

export function BlockForm<Type extends BlockType>({ type, initial, onSave, onCancel }: BlockFormProps<Type>) {
  const t = useTranslations('blocks');
  const common = useTranslations('common');
  const form = useRef<HTMLFormElement>(null);
  const [content, setContent] = useState(initial);
  const [invalidPaths, setInvalidPaths] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [isChanged, setIsChanged] = useState(false);
  const countOpenChanges = useEditor((state) => state.countOpenChanges);
  const name = t(`types.${type as BlockType}`);
  const Fields = BLOCK_FIELDS[type] as ComponentType<FieldsProps<BlockContent[Type]>>;

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('input, textarea')?.focus();
  }, []);

  useEffect(() => {
    if (!isChanged) return;
    countOpenChanges(1);
    return () => countOpenChanges(-1);
  }, [isChanged, countOpenChanges]);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
  }, [invalidPaths]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const tidy = tidyContent(content);
    const result = contentSchemas[type].safeParse(tidy);
    if (result.success) return onSave(tidy);
    setInvalidPaths(result.error.issues.map((issue) => issue.path.join('.')));
  }

  function update(change: (current: BlockContent[Type]) => Partial<BlockContent[Type]>) {
    setIsChanged(true);
    setContent((current) => ({ ...current, ...change(current) }));
  }

  function errorAt(path: string) {
    if (!invalidPaths.includes(path)) return null;
    if (path === 'images') return t('pictureRequired');
    return t(path.endsWith('url') ? 'urlInvalid' : 'required');
  }

  return (
    <form ref={form} onSubmit={submit} noValidate aria-label={name} className="space-y-4 rounded-xl border-2 border-enamel bg-surface p-4 sm:p-5">
      <h2 className="wide text-lg font-bold">{name}</h2>
      <Fields content={content} update={update} errorAt={errorAt} onBusy={setBusy} />
      {invalidPaths.includes('') && <Notice tone="bad">{t('empty')}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {t('save')}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {common('cancel')}
        </Button>
      </div>
    </form>
  );
}
