import type { ReactNode } from 'react';
import { getDisplayUrl } from '@/lib/links';
import type { LinkBlockData, PageDraft } from '@/lib/page/schema';
import { gradientCss, readableOn } from '@/lib/page/themes';
import { cn } from '@/lib/utils';
import { Avatar } from './Avatar';
import { LinkIcon } from './LinkIcon';

type PageViewProps = {
  page: PageDraft;
  emptyText: string;
  /** In the editor, choosing a link edits it instead of opening it. */
  onEditLink?: (id: string) => void;
  onLinkClick?: (id: string) => void;
  footer?: ReactNode;
};

export function PageView({ page, emptyText, onEditLink, onLinkClick, footer }: PageViewProps) {
  const { theme } = page;
  const blocks = page.blocks.filter((block) => block.isVisible);
  const cardColor = readableOn(theme.cardColor, theme.textColor);

  return (
    <div
      className="flex min-h-full flex-col items-center px-5 pt-14 pb-8"
      style={{
        backgroundColor: theme.backgroundColor,
        backgroundImage: theme.backgroundGradient && gradientCss(theme.backgroundGradient),
        color: theme.textColor,
      }}
    >
      <div className="flex w-full max-w-md grow flex-col">
        <header className="mb-9 flex flex-col items-center text-center">
          <Avatar url={page.avatarUrl} name={page.title} background={theme.primaryColor} color={readableOn(theme.primaryColor, '#ffffff')} />
          <h1 className="mt-5 text-3xl font-bold wrap-anywhere">{page.title}</h1>
          {page.bio && <p className="mt-2 max-w-sm text-lg leading-relaxed whitespace-pre-line wrap-anywhere">{page.bio}</p>}
        </header>

        {blocks.length > 0 ? (
          <ul className="space-y-3">
            {blocks.map((block) => (
              <li key={block.id}>
                <LinkCard
                  block={block}
                  style={{ backgroundColor: theme.cardColor, color: cardColor }}
                  accent={theme.primaryColor}
                  onEdit={onEditLink}
                  onClick={onLinkClick}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-center">{emptyText}</p>
        )}
        {footer && <footer className="mt-auto pt-12 text-center">{footer}</footer>}
      </div>
    </div>
  );
}

type LinkCardProps = {
  block: LinkBlockData;
  style: React.CSSProperties;
  accent: string;
  onEdit?: (id: string) => void;
  onClick?: (id: string) => void;
};

function LinkCard({ block: { id, content }, style, accent, onEdit, onClick }: LinkCardProps) {
  const className = cn(
    'flex min-h-16 w-full items-center gap-4 rounded-xl px-4 py-3 text-left transition-transform',
    'hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-current',
  );
  const inside = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full" style={{ background: accent, color: readableOn(accent, '#ffffff') }}>
        <LinkIcon name={content.icon} className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold wrap-anywhere">{content.title}</span>
        <span className="block truncate text-sm opacity-80">{getDisplayUrl(content.url)}</span>
      </span>
    </>
  );

  if (onEdit) {
    return (
      <button type="button" className={className} style={style} onClick={() => onEdit(id)}>
        {inside}
      </button>
    );
  }
  const newTab = content.url.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' };
  return (
    <a href={content.url} {...newTab} className={className} style={style} onClick={() => onClick?.(id)}>
      {inside}
    </a>
  );
}
