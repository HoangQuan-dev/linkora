import { z } from 'zod';
import { normalizeUrl } from '@/lib/links';

export const BLOCK_LIMITS = {
  title: 100,
  url: 2048,
  text: 2000,
  description: 1000,
  price: 40,
  buttonLabel: 40,
  alt: 200,
  question: 200,
  answer: 1000,
  socialLinks: 10,
  images: 12,
  faqItems: 20,
  customButtons: 2,
  greeting: 300,
  suggestions: 4,
  contacts: 3,
} as const;

const required = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().max(max);
const url = z.string().max(BLOCK_LIMITS.url).refine((value) => normalizeUrl(value) === value);
const imageUrl = z.url({ protocol: /^https?$/ }).max(BLOCK_LIMITS.url);
const optionalImageUrl = z.union([z.literal(''), imageUrl]);
const button = z.object({ label: required(BLOCK_LIMITS.buttonLabel), url });

/** One schema per block type. The editor, the server and the AI service all follow these. */
export const contentSchemas = {
  link: z.object({ title: required(BLOCK_LIMITS.title), url, icon: optional(40) }),
  social: z.object({ links: z.array(z.object({ url })).min(1).max(BLOCK_LIMITS.socialLinks) }),
  text: z
    .object({ title: optional(BLOCK_LIMITS.title), body: optional(BLOCK_LIMITS.text) })
    .refine(({ title, body }) => (title + body).trim() !== ''),
  image: z.object({
    images: z.array(z.object({ url: imageUrl, alt: required(BLOCK_LIMITS.alt) })).min(1).max(BLOCK_LIMITS.images),
  }),
  service: z.object({
    title: required(BLOCK_LIMITS.title),
    description: optional(BLOCK_LIMITS.description),
    imageUrl: optionalImageUrl,
    /** Free text such as "Từ 5.000.000đ"; empty means the price is given on request. */
    price: optional(BLOCK_LIMITS.price),
    button: button.nullable(),
  }),
  faq: z.object({
    items: z
      .array(z.object({ question: required(BLOCK_LIMITS.question), answer: required(BLOCK_LIMITS.answer) }))
      .min(1)
      .max(BLOCK_LIMITS.faqItems),
  }),
  custom: z
    .object({
      title: optional(BLOCK_LIMITS.title),
      imageUrl: optionalImageUrl,
      imageAlt: optional(BLOCK_LIMITS.alt),
      body: optional(BLOCK_LIMITS.text),
      buttons: z.array(button).max(BLOCK_LIMITS.customButtons),
    })
    .refine(({ title, imageUrl, body, buttons }) => (title + imageUrl + body).trim() !== '' || buttons.length > 0),
  ai: z.object({
    title: optional(BLOCK_LIMITS.title),
    greeting: required(BLOCK_LIMITS.greeting),
    suggestions: z.array(z.object({ question: required(BLOCK_LIMITS.question) })).max(BLOCK_LIMITS.suggestions),
    /** Shown whenever the AI cannot help, so there is always one. */
    contacts: z.array(button).min(1).max(BLOCK_LIMITS.contacts),
  }),
};

export type BlockType = keyof typeof contentSchemas;
export type BlockContent = { [Type in BlockType]: z.infer<(typeof contentSchemas)[Type]> };
export const BLOCK_TYPES = Object.keys(contentSchemas) as BlockType[];

const block = <Type extends BlockType>(type: Type) =>
  z.object({ id: z.uuid(), type: z.literal(type), isVisible: z.boolean(), content: contentSchemas[type] });

export const blockSchema = z.discriminatedUnion('type', [
  block('link'),
  block('social'),
  block('text'),
  block('image'),
  block('service'),
  block('faq'),
  block('custom'),
  block('ai'),
]);
export type BlockData = z.infer<typeof blockSchema>;

/** Where the form for a new block starts. */
export const EMPTY_CONTENT: BlockContent = {
  link: { title: '', url: '', icon: '' },
  social: { links: [{ url: '' }] },
  text: { title: '', body: '' },
  image: { images: [] },
  service: { title: '', description: '', imageUrl: '', price: '', button: null },
  faq: { items: [{ question: '', answer: '' }] },
  custom: { title: '', imageUrl: '', imageAlt: '', body: '', buttons: [] },
  ai: { title: '', greeting: '', suggestions: [], contacts: [{ label: '', url: '' }] },
};

/** Trims every text and completes every address, so "facebook.com/lan" is accepted. */
export function tidyContent<Content>(content: Content): Content {
  return JSON.parse(JSON.stringify(content), (key, value) => {
    if (typeof value !== 'string') return value;
    return key === 'url' ? (normalizeUrl(value) ?? value.trim()) : value.trim();
  });
}

/** The first words a person would recognise the block by; empty when it has none. */
export function blockTitle({ type, content }: BlockData): string {
  switch (type) {
    case 'link':
    case 'service':
      return content.title;
    case 'text':
      return content.title || content.body;
    case 'custom':
      return content.title || content.body || content.buttons[0]?.label || content.imageAlt;
    case 'image':
      return content.images[0].alt;
    case 'faq':
      return content.items[0].question;
    case 'ai':
      return content.title;
    case 'social':
      return '';
  }
}
