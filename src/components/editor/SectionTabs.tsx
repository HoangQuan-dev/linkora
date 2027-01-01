'use client';

import { ChartColumn, Eye, Inbox, LayoutList, Palette, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { id: 'profile', Icon: User },
  { id: 'blocks', Icon: LayoutList },
  { id: 'theme', Icon: Palette },
  { id: 'leads', Icon: Inbox },
  { id: 'stats', Icon: ChartColumn },
  { id: 'preview', Icon: Eye },
] as const;

export type Section = (typeof SECTIONS)[number]['id'];

type SectionTabsProps = { section: Section; newLeads: number; onChange: (section: Section) => void };

export function SectionTabs({ section, newLeads, onChange }: SectionTabsProps) {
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
            'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-1 border-b-3 px-1 text-xs font-semibold sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-base',
            section === id ? 'border-enamel text-ink' : 'border-transparent text-muted hover:text-ink',
            id === 'preview' && 'lg:hidden',
          )}
        >
          <Icon className="size-5 shrink-0" aria-hidden />
          {t(id)}
          {id === 'leads' && newLeads > 0 && (
            <>
              <span aria-hidden className="min-w-5 rounded-full bg-enamel px-1 text-center text-xs leading-5 text-white tabular-nums max-sm:absolute max-sm:top-0.5 max-sm:left-1/2 max-sm:ml-1">
                {newLeads > 99 ? '99+' : newLeads}
              </span>
              <span className="sr-only">{t('newLeads', { count: newLeads })}</span>
            </>
          )}
        </button>
      ))}
    </nav>
  );
}
