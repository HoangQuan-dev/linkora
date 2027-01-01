import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { getDisplayUrl, getIconForUrl } from '@/lib/links';
import type { BlockContent, BlockData } from '@/lib/page/blocks';
import type { Theme } from '@/lib/page/schema';
import { readableOn } from '@/lib/page/themes';
import { LinkIcon } from './LinkIcon';

type ViewProps<Content> = { content: Content; theme: Theme };

export function BlockView({ block, theme }: { block: BlockData; theme: Theme }) {
  switch (block.type) {
    case 'link':
      return <LinkView content={block.content} theme={theme} />;
    case 'social':
      return <SocialView content={block.content} theme={theme} />;
    case 'text':
      return <TextView {...block.content} />;
    case 'image':
      return <ImageView {...block.content} />;
    case 'service':
      return <ServiceView content={block.content} theme={theme} />;
    case 'faq':
      return <FaqView content={block.content} theme={theme} />;
    case 'custom':
      return <CustomView content={block.content} theme={theme} />;
  }
}

const accentStyle = ({ primaryColor }: Theme): CSSProperties => ({ backgroundColor: primaryColor, color: readableOn(primaryColor, '#ffffff') });

/** Websites open in a new tab; email and phone links hand over to their app. */
function PageLink({ href, ...props }: ComponentProps<'a'> & { href: string }) {
  const newTab = href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' };
  return <a href={href} {...newTab} {...props} />;
}

function Card({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl" style={{ backgroundColor: theme.cardColor, color: readableOn(theme.cardColor, theme.textColor) }}>
      {children}
    </div>
  );
}

// Pictures can come from any address, so next/image cannot optimize them
function Picture({ src, alt, className }: { src: string; alt: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className={className} />;
}

function ActionButton({ label, url, theme }: { label: string; url: string; theme: Theme }) {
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

function LinkView({ content, theme }: ViewProps<BlockContent['link']>) {
  return (
    <Card theme={theme}>
      <PageLink href={content.url} className="flex min-h-16 items-center gap-4 px-4 py-3 focus-visible:-outline-offset-4 focus-visible:outline-current">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full" style={accentStyle(theme)}>
          <LinkIcon name={content.icon || getIconForUrl(content.url)} className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold wrap-anywhere">{content.title}</span>
          <span className="block truncate text-sm opacity-80">{getDisplayUrl(content.url)}</span>
        </span>
      </PageLink>
    </Card>
  );
}

function SocialView({ content, theme }: ViewProps<BlockContent['social']>) {
  return (
    <ul className="flex flex-wrap justify-center gap-3">
      {content.links.map(({ url }, index) => (
        <li key={index}>
          <PageLink
            href={url}
            aria-label={getDisplayUrl(url)}
            title={getDisplayUrl(url)}
            className="flex size-12 items-center justify-center rounded-full focus-visible:outline-current"
            style={accentStyle(theme)}
          >
            <LinkIcon name={getIconForUrl(url)} className="size-5.5" />
          </PageLink>
        </li>
      ))}
    </ul>
  );
}

function TextView({ title, body }: BlockContent['text']) {
  return (
    <section className="py-2">
      {title && <h2 className="text-xl font-bold wrap-anywhere">{title}</h2>}
      {body && <p className="mt-1.5 leading-relaxed whitespace-pre-line wrap-anywhere">{body}</p>}
    </section>
  );
}

function ImageView({ images }: BlockContent['image']) {
  if (images.length === 1) return <Picture src={images[0].url} alt={images[0].alt} className="w-full rounded-xl" />;
  return (
    <ul className="grid grid-cols-2 gap-2">
      {images.map(({ url, alt }, index) => (
        <li key={index}>
          <Picture src={url} alt={alt} className="aspect-square w-full rounded-lg object-cover" />
        </li>
      ))}
    </ul>
  );
}

function ServiceView({ content, theme }: ViewProps<BlockContent['service']>) {
  const t = useTranslations('publicPage');
  return (
    <Card theme={theme}>
      {content.imageUrl && <Picture src={content.imageUrl} alt="" className="aspect-[16/10] w-full object-cover" />}
      <div className="space-y-3 p-4">
        <div>
          <h2 className="text-lg font-bold wrap-anywhere">{content.title}</h2>
          <p className="font-semibold wrap-anywhere">{content.price || t('priceOnRequest')}</p>
        </div>
        {content.description && <p className="leading-relaxed whitespace-pre-line wrap-anywhere">{content.description}</p>}
        {content.button && <ActionButton {...content.button} theme={theme} />}
      </div>
    </Card>
  );
}

function FaqView({ content, theme }: ViewProps<BlockContent['faq']>) {
  return (
    <Card theme={theme}>
      {content.items.map(({ question, answer }, index) => (
        <details key={index} className="group border-current/15 not-first:border-t">
          <summary className="flex min-h-14 list-none items-center justify-between gap-3 px-4 py-3 font-semibold focus-visible:-outline-offset-4 focus-visible:outline-current [&::-webkit-details-marker]:hidden">
            <span className="wrap-anywhere">{question}</span>
            <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <p className="px-4 pb-4 leading-relaxed whitespace-pre-line wrap-anywhere">{answer}</p>
        </details>
      ))}
    </Card>
  );
}

function CustomView({ content, theme }: ViewProps<BlockContent['custom']>) {
  const { title, imageUrl, imageAlt, body, buttons } = content;
  const hasText = Boolean(title || body || buttons.length);
  return (
    <Card theme={theme}>
      {imageUrl && <Picture src={imageUrl} alt={imageAlt} className="w-full" />}
      {hasText && (
        <div className="space-y-3 p-4">
          {title && <h2 className="text-lg font-bold wrap-anywhere">{title}</h2>}
          {body && <p className="leading-relaxed whitespace-pre-line wrap-anywhere">{body}</p>}
          {buttons.map((button, index) => (
            <ActionButton key={index} {...button} theme={theme} />
          ))}
        </div>
      )}
    </Card>
  );
}
