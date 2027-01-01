'use client';

import { useTranslations } from 'next-intl';
import { PageView } from '@/components/page/PageView';
import { PhoneFrame } from '@/components/ui/PhoneFrame';
import { textsOf } from '@/lib/page/block-title';
import type { PageDraft } from '@/lib/page/schema';

/** What visitors get, but nothing in it can be pressed: a reported page may lead to a scam. */
export function PublishedView({ page }: { page: PageDraft }) {
  const t = useTranslations('admin');
  const texts = page.blocks.filter(({ type }) => type !== 'image').flatMap(({ content }) => textsOf(content));
  const urls = [...new Set(texts.filter((text) => /^(https?|mailto|tel):/.test(text)))];

  return (
    <section className="space-y-4">
      <h2 className="wide text-lg font-bold">{t('published')}</h2>
      <div inert className="flex h-[640px]">
        <PhoneFrame>
          <PageView page={page} emptyText={t('noContent')} />
        </PhoneFrame>
      </div>
      {/* Screen readers skip the picture above */}
      <div className="sr-only">
        {[page.title, page.bio, ...page.blocks.flatMap(({ content }) => textsOf(content))].map((text, index) => (
          <p key={index}>{text}</p>
        ))}
      </div>
      {urls.length > 0 && (
        <div>
          <h3 className="font-semibold">{t('addresses')}</h3>
          <ul className="mt-1 text-sm text-muted">
            {urls.map((url) => (
              <li key={url} className="py-1 wrap-anywhere">
                {url}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
