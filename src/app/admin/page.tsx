import { ChevronRight, TriangleAlert } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { PageState } from '@/components/admin/PageState';
import { buttonClass } from '@/components/ui/Button';
import { listPages } from '@/lib/admin/queries';
import { PAGE_FILTERS, PAGES_SHOWN, type PageFilter } from '@/lib/admin/types';

type Query = { search?: string | string[]; only?: string | string[]; part?: string | string[] };

const hrefOf = (search: string, only: PageFilter, part = 1) => `/admin?${new URLSearchParams({ search, only, part: String(part) })}`;

export default async function AdminPages({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const search = typeof query.search === 'string' ? query.search.slice(0, 200) : '';
  const only = PAGE_FILTERS.find((filter) => filter === query.only) ?? 'all';
  const part = Math.min(Math.max(Math.trunc(Number(query.part)) || 1, 1), 10_000);
  const { total, pages } = await listPages(search, only, (part - 1) * PAGES_SHOWN);
  const t = await getTranslations('admin');

  return (
    <>
      <h1 className="wide text-2xl font-bold">{t('pages')}</h1>
      <div className="flex flex-wrap items-end gap-4">
        <form action="/admin" className="flex min-w-0 grow flex-wrap items-end gap-2">
          <input type="hidden" name="only" value={only} />
          <div className="min-w-0 grow">
            <label htmlFor="search" className="mb-1.5 block font-semibold">
              {t('searchLabel')}
            </label>
            <input id="search" type="search" name="search" defaultValue={search} maxLength={200} autoCapitalize="none" className="min-h-11 w-full rounded-lg border border-field-line bg-surface px-3.5 text-base" />
          </div>
          <button type="submit" className={buttonClass()}>
            {t('search')}
          </button>
        </form>
        <nav aria-label={t('show')} className="flex flex-wrap gap-2">
          {PAGE_FILTERS.map((filter) => (
            <Link key={filter} href={hrefOf(search, filter)} aria-current={filter === only ? 'true' : undefined} className={buttonClass(filter === only ? 'primary' : 'secondary')}>
              {t(`filters.${filter}`)}
            </Link>
          ))}
        </nav>
      </div>

      <p role="status" className="text-muted">
        {t('found', { count: total })}
      </p>
      {pages.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {pages.map(({ id, username, title, email, state, reports }) => (
            <li key={id}>
              <Link href={`/admin/pages/${id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-ground focus-visible:-outline-offset-2">
                <span className="grid min-w-0 grow gap-x-4 gap-y-1 sm:grid-cols-[1fr_1fr_1fr_13rem] sm:items-center">
                  <span className="truncate font-semibold">{username ? `/u/${username}` : t('noAddress')}</span>
                  <span className="truncate">{title}</span>
                  <span className="truncate text-sm text-muted">{email}</span>
                  <span className="flex flex-wrap items-center gap-2 sm:justify-end">
                    {reports > 0 && (
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-bad">
                        <TriangleAlert className="size-4" aria-hidden />
                        {t('reportCount', { count: reports })}
                      </span>
                    )}
                    <PageState state={state} />
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {total > PAGES_SHOWN && (
        <nav aria-label={t('parts')} className="flex items-center gap-3">
          {part > 1 && (
            <Link href={hrefOf(search, only, part - 1)} className={buttonClass('secondary')}>
              {t('previous')}
            </Link>
          )}
          <span>{t('part', { part, count: Math.ceil(total / PAGES_SHOWN) })}</span>
          {part * PAGES_SHOWN < total && (
            <Link href={hrefOf(search, only, part + 1)} className={buttonClass('secondary')}>
              {t('next')}
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
