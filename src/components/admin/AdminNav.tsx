'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function AdminNav({ openReports }: { openReports: number }) {
  const t = useTranslations('admin');
  const path = usePathname();
  const links = [
    { href: '/admin', label: t(openReports > 0 ? 'pagesWithReports' : 'pages', { count: openReports }), isOpen: path === '/admin' || path.startsWith('/admin/pages') },
    { href: '/admin/invites', label: t('invites'), isOpen: path === '/admin/invites' },
    { href: '/admin/ai', label: t('ai'), isOpen: path === '/admin/ai' },
  ];

  return (
    <nav aria-label={t('title')} className="flex flex-wrap gap-x-1">
      {links.map(({ href, label, isOpen }) => (
        <Link
          key={href}
          href={href}
          aria-current={isOpen ? 'page' : undefined}
          className={cn('inline-flex min-h-11 items-center border-b-3 px-3 font-semibold', isOpen ? 'border-enamel text-ink' : 'border-transparent text-muted hover:text-ink')}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
