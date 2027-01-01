import { getFormatter, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { DailyBars } from '@/components/stats/DailyBars';
import { getAiCeiling, getAiUsage } from '@/lib/admin/queries';

const DAYS = 30;

export default async function AdminAi() {
  const [{ daily, pages }, ceiling] = await Promise.all([getAiUsage(DAYS), getAiCeiling()]);
  const t = await getTranslations('admin');
  const format = await getFormatter();
  const today = daily[daily.length - 1].tokens;

  return (
    <>
      <h1 className="wide text-2xl font-bold">{t('ai')}</h1>
      <div>
        <p className="text-sm text-muted">{t('today')}</p>
        <p className="text-3xl font-bold">{t('tokens', { count: today })}</p>
        <p>{ceiling ? t('share', { share: format.number(today / ceiling, { style: 'percent', maximumFractionDigits: 1 }), ceiling }) : t('noCeiling')}</p>
        <p className="mt-2 max-w-prose text-sm text-muted">{t('notCounted')}</p>
      </div>

      <section className="space-y-3">
        <h2 className="wide text-lg font-bold">{t('daily')}</h2>
        <DailyBars label={t('lastDays', { days: DAYS })} days={daily.map(({ date, tokens }) => ({ date, value: tokens }))} />
        <details>
          <summary className="min-h-11 py-2.5 font-semibold text-link">{t('table')}</summary>
          <table className="w-full tabular-nums">
            <thead>
              <tr className="border-b border-field-line text-left">
                <th className="py-2">{t('date')}</th>
                <th className="py-2 text-right">{t('tokensHeading')}</th>
              </tr>
            </thead>
            <tbody>
              {daily.map(({ date, tokens }) => (
                <tr key={date} className="border-b border-line">
                  <td className="py-2">{format.dateTime(new Date(`${date}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' })}</td>
                  <td className="py-2 text-right">{format.number(tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section>
        <h2 className="wide mb-2 text-lg font-bold">{t('mostUsed')}</h2>
        {pages.length === 0 && <p className="text-muted">{t('notUsed')}</p>}
        <ol className="divide-y divide-line">
          {pages.map(({ id, username, requests, tokens }) => (
            <li key={id} className="flex min-h-12 flex-wrap items-center gap-x-4">
              <Link href={`/admin/pages/${id}`} className="inline-flex min-h-11 min-w-0 grow items-center text-link underline underline-offset-4 wrap-anywhere">
                {username ? `/u/${username}` : t('noAddress')}
              </Link>
              <span className="text-sm text-muted">{t('requests', { count: requests })}</span>
              <span className="font-semibold tabular-nums">{t('tokens', { count: tokens })}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
