import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useBlockName } from './use-block-name';
import type { PageDraft } from '@/lib/page/schema';
import { gradientCss, readableOn } from '@/lib/page/themes';
import { Avatar } from './Avatar';
import { BlockView } from './BlockView';

type PageViewProps = {
  page: PageDraft;
  emptyText: string;
  /** In the editor, choosing a block edits it instead of using it. */
  onEditBlock?: (id: string) => void;
  onLinkClick?: (id: string) => void;
  footer?: ReactNode;
  username?: string;
};

export function PageView({ page, emptyText, onEditBlock, onLinkClick, footer, username }: PageViewProps) {
  const { theme } = page;
  const blocks = page.blocks.filter((block) => block.isVisible);
  const t = useTranslations('blocks');
  const nameOf = useBlockName();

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
              <li key={block.id} id={`block-${block.id}`} className="relative scroll-mt-6">
                <div inert={Boolean(onEditBlock)} onClick={(event) => (event.target as Element).closest('a') && onLinkClick?.(block.id)}>
                  <BlockView block={block} theme={theme} username={username} />
                </div>
                {onEditBlock && (
                  <button
                    type="button"
                    aria-label={t('edit', { name: nameOf(block) })}
                    onClick={() => onEditBlock(block.id)}
                    className="absolute inset-0 rounded-xl hover:outline-2 hover:outline-offset-2 hover:outline-current"
                  />
                )}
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
