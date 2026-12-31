import { describe, expect, it } from 'vitest';
import { blockTitle } from './block-title';
import { blockSchema, BLOCK_TYPES, contentSchemas, tidyContent, type BlockContent, type BlockData } from './blocks';

const button = { label: 'Đặt lịch', url: 'https://example.com/' };
const picture = { url: 'https://example.com/a.webp', alt: 'Cô dâu và chú rể' };
const EXAMPLES: BlockContent = {
  link: { title: 'GitHub', url: 'https://github.com/', icon: 'github' },
  social: { links: [{ url: 'https://facebook.com/lan' }] },
  text: { title: '', body: 'Xin chào' },
  image: { images: [picture] },
  service: { title: 'Gói cưới', description: '', imageUrl: '', price: 'Từ 5.000.000đ', button },
  faq: { items: [{ question: 'Có đi tỉnh không?', answer: 'Có.' }] },
  custom: { title: 'Dự án', imageUrl: '', imageAlt: '', body: '', buttons: [button] },
  ai: { title: 'Hỏi về dịch vụ của Lan', greeting: 'Bạn muốn biết gì?', suggestions: [{ question: 'Gói cưới giá bao nhiêu?' }], contacts: [button], leadQuestions: [{ question: 'Ngày chụp?' }] },
};
const accepts = (type: keyof BlockContent, content: unknown) => contentSchemas[type].safeParse(content).success;

it.each(BLOCK_TYPES)('accepts a complete %s block', (type) => {
  expect(blockSchema.safeParse({ id: crypto.randomUUID(), isVisible: true, type, content: EXAMPLES[type] }).success).toBe(true);
});

describe('refuses', () => {
  const unsafe = 'javascript:alert(1)';
  it.each([
    ['an unsafe link', 'link', { ...EXAMPLES.link, url: unsafe }],
    ['an unsafe social link', 'social', { links: [{ url: unsafe }] }],
    ['an unsafe service button', 'service', { ...EXAMPLES.service, button: { ...button, url: unsafe } }],
    ['an unsafe custom button', 'custom', { ...EXAMPLES.custom, buttons: [{ ...button, url: unsafe }] }],
    ['an unsafe picture', 'image', { images: [{ ...picture, url: unsafe }] }],
    ['no pictures', 'image', { images: [] }],
    ['13 pictures', 'image', { images: Array(13).fill(picture) }],
    ['a picture without a description', 'image', { images: [{ ...picture, alt: ' ' }] }],
    ['3 custom buttons', 'custom', { ...EXAMPLES.custom, buttons: [button, button, button] }],
    ['an AI block without a contact', 'ai', { ...EXAMPLES.ai, contacts: [] }],
    ['an unsafe AI contact', 'ai', { ...EXAMPLES.ai, contacts: [{ ...button, url: unsafe }] }],
    ['5 suggested questions', 'ai', { ...EXAMPLES.ai, suggestions: Array(5).fill({ question: 'Giá?' }) }],
    ['6 questions for a request', 'ai', { ...EXAMPLES.ai, leadQuestions: Array(6).fill({ question: 'Ngày chụp?' }) }],
    ['an empty question for a request', 'ai', { ...EXAMPLES.ai, leadQuestions: [{ question: ' ' }] }],
    ['an empty text block', 'text', { title: ' ', body: '' }],
    ['an empty custom block', 'custom', { title: '', imageUrl: '', imageAlt: '', body: '', buttons: [] }],
  ] as const)('%s', (_name, type, content) => expect(accepts(type, content)).toBe(false));
});

it('accepts an AI block from before requests existed', () => {
  const { leadQuestions, ...older } = EXAMPLES.ai;
  expect(leadQuestions).toHaveLength(1);
  expect(contentSchemas.ai.parse(older).leadQuestions).toEqual([]);
});

it('completes addresses and trims text, but leaves an unusable address for the owner to fix', () => {
  expect(tidyContent({ links: [{ url: ' facebook.com/lan ' }, { url: 'không phải link' }], title: ' Lan ' })).toEqual({
    links: [{ url: 'https://facebook.com/lan' }, { url: 'không phải link' }],
    title: 'Lan',
  });
});

it('names a block by its first words', () => {
  const named = (type: keyof BlockContent) => blockTitle({ id: '', isVisible: true, type, content: EXAMPLES[type] } as BlockData);
  expect(BLOCK_TYPES.map(named)).toEqual(['GitHub', '', 'Xin chào', 'Cô dâu và chú rể', 'Gói cưới', 'Có đi tỉnh không?', 'Dự án', 'Hỏi về dịch vụ của Lan']);
});
