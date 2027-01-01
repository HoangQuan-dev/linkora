'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useBlockName } from '@/components/page/use-block-name';
import { useEditor } from '@/components/editor/EditorContext';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { getPageStats } from '@/lib/page/actions';
import { callAction } from '@/lib/page/call-action';
import { clickRate, topLinks } from '@/lib/page/stats';
import type { ActionResult, PageStats, StatsDays } from '@/lib/page/types';
import { cn } from '@/lib/utils';
import { DailyBars } from './DailyBars';

const RANGES: StatsDays[] = [7, 30, 90];

export function StatsPanel() {
  const t = useTranslations();
  const pageId = useEditor((state) => state.pageId);
  const [days, setDays] = useState<StatsDays>(7);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ActionResult<PageStats> | null>(null);

  useEffect(() => {
    let isCurrent = true;
    setResult(null);
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    void callAction(getPageStats(pageId, days, timeZone)).then((next) => isCurrent && setResult(next));
    return () => {
      isCurrent = false;
    };
  }, [pageId, days, attempt]);

  return (
    <>
      <div role="group" aria-label={t('stats.range')} className="flex gap-2">
        {RANGES.map((range) => (
          <button
            key={range}
            type="button"
            aria-pressed={range === days}
            onClick={() => setDays(range)}
            className={cn('min-h-11 rounded-lg border px-4 font-semibold', range === days ? 'border-enamel bg-enamel text-white' : 'border-field-line bg-surface')}
          >
            {t('stats.days', { days: range })}
          </button>
        ))}
      </div>
      {!result && <p role="status">{t('stats.loading')}</p>}
      {result?.ok === false && (
        <div className="space-y-3">
          <Notice tone="bad">{t(`errors.action.${result.error}`)}</Notice>
          <Button onClick={() => setAttempt(attempt + 1)}>{t('common.retry')}</Button>
        </div>
      )}
      {result?.ok && (result.data.views + result.data.clicks === 0 ? <EmptyStats /> : <StatsReport stats={result.data} />)}
    </>
  );
}

function EmptyStats() {
  const t = useTranslations('stats');
  return (
    <div className="py-6">
      <h2 className="wide text-xl font-bold">{t('emptyTitle')}</h2>
      <p className="mt-1 text-muted">{t('emptyBody')}</p>
    </div>
  );
}

function StatsReport({ stats }: { stats: PageStats }) {
  const t = useTranslations('stats');
  const format = useFormatter();
  const draft = useEditor((state) => state.draft);
  const rate = clickRate(stats.views, stats.clicks);
  const links = topLinks(stats, draft);
  const nameOf = useBlockName();
  const hasAi = stats.chats > 0 || draft.blocks.some((block) => block.type === 'ai');
  const totals = [
    { label: t('views'), value: format.number(stats.views) },
    { label: t('clicks'), value: format.number(stats.clicks) },
    { label: t('rate'), value: rate === null ? '–' : format.number(rate, { maximumFractionDigits: 1 }) },
    ...(hasAi ? [{ label: t('chats'), value: format.number(stats.chats) }] : []),
  ];

  return (
    <>
      <dl className={cn('grid gap-px overflow-hidden rounded-xl border border-line bg-line', hasAi ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}>
        {totals.map(({ label, value }) => (
          <div key={label} className="flex flex-col justify-between gap-1 bg-surface px-4 py-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      {links.length > 0 && (
        <section>
          <h2 className="wide mb-2 text-lg font-bold">{t('topLinks')}</h2>
          <ol className="divide-y divide-line">
            {links.map(({ blockId, block, clicks }) => (
              <li key={blockId} className="flex min-h-12 items-center justify-between gap-4">
                <span className={cn('min-w-0 truncate', !block && 'text-muted')}>{block ? nameOf(block) : t('deletedLink')}</span>
                <span className="font-semibold tabular-nums">{format.number(clicks)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="space-y-6">
        <h2 className="wide text-lg font-bold">{t('daily')}</h2>
        <DailyBars label={t('views')} days={stats.daily.map(({ date, views }) => ({ date, value: views }))} />
        <DailyBars label={t('clicks')} days={stats.daily.map(({ date, clicks }) => ({ date, value: clicks }))} />
        <details>
          <summary className="min-h-11 py-2.5 font-semibold text-link">{t('table')}</summary>
          <table className="w-full tabular-nums">
            <thead>
              <tr className="border-b border-field-line text-left">
                <th className="py-2">{t('date')}</th>
                <th className="py-2 text-right">{t('views')}</th>
                <th className="py-2 text-right">{t('clicks')}</th>
              </tr>
            </thead>
            <tbody>
              {stats.daily.map(({ date, views, clicks }) => (
                <tr key={date} className="border-b border-line">
                  <td className="py-2">{format.dateTime(new Date(`${date}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })}</td>
                  <td className="py-2 text-right">{views}</td>
                  <td className="py-2 text-right">{clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
    </>
  );
}
