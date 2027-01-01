'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { createTemplate, TEMPLATE_NAMES } from '@/lib/page/templates';
import { useEditor } from './EditorContext';

export function TemplateDialog({ onDone }: { onDone: () => void }) {
  const t = useTranslations('templates');
  const draft = useEditor((state) => state.draft);
  const replaceDraft = useEditor((state) => state.replaceDraft);

  function choose(changes: Partial<typeof draft>) {
    // Also saves for a blank page, so the question is asked only once
    replaceDraft({ ...draft, ...changes });
    onDone();
  }

  return (
    <Dialog title={t('title')}>
      <p>{t('body')}</p>
      <ul className="space-y-2">
        {TEMPLATE_NAMES.map((name) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => choose(createTemplate(name, t))}
              className="min-h-16 w-full rounded-lg border border-field-line px-4 py-3 text-left hover:border-enamel hover:bg-ground"
            >
              <span className="block font-semibold">{t(`names.${name}`)}</span>
              <span className="block text-sm text-muted">{t(`about.${name}`)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Button variant="quiet" onClick={() => choose({})} className="w-full">
        {t('blank')}
      </Button>
    </Dialog>
  );
}
