import type { useTranslations } from 'next-intl';
import { env } from '@/lib/env';
import type { BlockContent, BlockData, BlockType } from './blocks';
import type { PageDraft } from './schema';
import { THEME_PRESETS } from './themes';

export const TEMPLATE_NAMES = ['creator', 'shop', 'freelancer'] as const;
export type TemplateName = (typeof TEMPLATE_NAMES)[number];

type Translate = ReturnType<typeof useTranslations<'templates'>>;

const themeNamed = (name: string) => THEME_PRESETS.find((preset) => preset.name === name)!.theme;
const block = <Type extends BlockType>(type: Type, content: BlockContent[Type]) =>
  ({ id: crypto.randomUUID(), type, isVisible: true, content }) as BlockData;

/** Sample content the owner replaces with their own. */
export function createTemplate(name: TemplateName, t: Translate): Pick<PageDraft, 'bio' | 'theme' | 'blocks'> {
  const picture = `${env.siteUrl}/samples/photo.svg`;
  const social = block('social', {
    links: ['https://www.facebook.com/', 'https://www.instagram.com/', 'https://www.tiktok.com/'].map((url) => ({ url })),
  });
  const offer = (title: string, price: string) =>
    block('service', { title, description: t('describe'), imageUrl: '', price, button: { label: t('order'), url: 'https://zalo.me/' } });
  const faq = (...questions: string[]) => block('faq', { items: questions.map((question) => ({ question, answer: t('answer') })) });

  switch (name) {
    case 'creator':
      return {
        bio: t('creatorBio'),
        theme: themeNamed('Sunset'),
        blocks: [
          social,
          block('link', { title: t('newVideo'), url: 'https://www.youtube.com/', icon: '' }),
          block('image', { images: [1, 2, 3, 4].map(() => ({ url: picture, alt: t('pictureAlt') })) }),
          block('text', { title: t('collabTitle'), body: t('collabBody') }),
        ],
      };
    case 'shop':
      return {
        bio: t('shopBio'),
        theme: themeNamed('Forest'),
        blocks: [social, offer(t('product1'), '250.000đ'), offer(t('product2'), '390.000đ'), faq(t('delivery'), t('returns'))],
      };
    case 'freelancer':
      return {
        bio: t('freelancerBio'),
        theme: themeNamed('Ocean'),
        blocks: [
          offer(t('service1'), t('from', { price: '3.000.000đ' })),
          offer(t('service2'), ''),
          block('custom', { title: t('projectTitle'), imageUrl: picture, imageAlt: t('pictureAlt'), body: t('projectBody'), buttons: [{ label: t('viewProject'), url: 'https://example.com/' }] }),
          faq(t('howWeWork'), t('howLong')),
        ],
      };
  }
}
