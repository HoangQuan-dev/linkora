import { getFormatter, getTranslations } from 'next-intl/server';
import { PageActions } from '@/components/admin/PageActions';
import { PageState } from '@/components/admin/PageState';
import { PublishedView } from '@/components/admin/PublishedView';
import { getPage } from '@/lib/admin/queries';

export default async function AdminPageDetails({ params }: { params: Promise<{ id: string }> }) {
  const page = await getPage((await params).id);
  const t = await getTranslations();
  const format = await getFormatter();
  const dateText = (date: string) => format.dateTime(new Date(date), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
  const facts = [
    { label: t('auth.email'), value: page.email },
    { label: t('admin.createdAt'), value: dateText(page.createdAt) },
    { label: t('admin.publishedAt'), value: page.publishedAt ? dateText(page.publishedAt) : '–' },
    { label: t('admin.views'), value: format.number(page.views) },
    { label: t('admin.aiMessages'), value: format.number(page.aiMessages) },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="wide min-w-0 text-2xl font-bold wrap-anywhere">{page.username ? `/u/${page.username}` : t('admin.noAddress')}</h1>
        <PageState state={page.hiddenAt ? 'hidden' : page.published ? 'live' : 'unpublished'} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-6">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {facts.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="font-semibold wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
          {page.hiddenAt && (
            <div className="rounded-lg border border-bad px-4 py-3">
              <p className="text-sm text-muted">{t('admin.hiddenSince', { date: dateText(page.hiddenAt) })}</p>
              <p className="whitespace-pre-line wrap-anywhere">{page.hiddenReason}</p>
            </div>
          )}
          {page.reports.length > 0 && (
            <section>
              <h2 className="wide text-lg font-bold">{t('admin.reports')}</h2>
              <ul className="divide-y divide-line">
                {page.reports.map(({ reason, details, createdAt, isOlderVersion }, index) => (
                  <li key={index} className="py-3">
                    <p className="font-semibold">{t(`report.reasons.${reason}`)}</p>
                    {details && <p className="whitespace-pre-line wrap-anywhere">{details}</p>}
                    <p className="text-sm text-muted">
                      {dateText(createdAt)}
                      {isOlderVersion && `, ${t('admin.olderVersion')}`}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <PageActions pageId={page.id} isHidden={page.hiddenAt !== null} hasReports={page.reports.length > 0} />
        </div>
        {page.published && <PublishedView page={page.published} />}
      </div>
    </>
  );
}
