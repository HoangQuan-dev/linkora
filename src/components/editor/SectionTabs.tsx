'use client';

import { ChartColumn, Eye, LayoutList, Palette, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { id: 'profile', Icon: User },
  { id: 'blocks', Icon: LayoutList },
  { id: 'theme', Icon: Palette },
  { id: 'stats', Icon: ChartColumn },
  { id: 'preview', Icon: Eye },
] as const;

export type Section = (typeof SECTIONS)[number]['id'];

export function SectionTabs({ section, onChange }: { section: Section; onChange: (section: Section) => void }) {
  const t = useTranslations('editor');
  return (
    <nav aria-label={t('sections')} className="flex border-b border-line bg-surface sm:px-6">
      {SECTIONS.map(({ id, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={section === id ? 'page' : undefined}
          onClick={() => onChange(id)}
          className={cn(
            'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 border-b-3 px-1 text-xs font-semibold sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-base',
            section === id ? 'border-enamel text-ink' : 'border-transparent text-muted hover:text-ink',
            id === 'preview' && 'lg:hidden',
          )}
        >
          <Icon className="size-5 shrink-0" aria-hidden />
          {t(id)}
        </button>
      ))}
    </nav>
  );
}
