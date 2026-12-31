import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import type { Theme } from '@/lib/page/schema';
import { readableOn } from '@/lib/page/themes';

export const accentStyle = ({ primaryColor }: Theme): CSSProperties => ({ backgroundColor: primaryColor, color: readableOn(primaryColor, '#ffffff') });

/** Websites open in a new tab; email and phone links hand over to their app. */
export function PageLink({ href, ...props }: ComponentProps<'a'> & { href: string }) {
  const newTab = href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' };
  return <a href={href} {...newTab} {...props} />;
}

export function Card({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl" style={{ backgroundColor: theme.cardColor, color: readableOn(theme.cardColor, theme.textColor) }}>
      {children}
    </div>
  );
}

export function ActionButton({ label, url, theme }: { label: string; url: string; theme: Theme }) {
  return (
    <PageLink
      href={url}
      className="flex min-h-12 items-center justify-center rounded-lg px-4 py-2 text-center font-semibold wrap-anywhere focus-visible:outline-current"
      style={accentStyle(theme)}
    >
      {label}
    </PageLink>
  );
}
