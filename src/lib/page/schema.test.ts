import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { emptyDraft, pageDraftSchema, type PageDraft } from './schema';
import type { BlockContent, BlockData } from './blocks';
import { gradientCss, readableOn } from './themes';

const link = (overrides: Partial<BlockContent['link']> = {}): BlockData => ({
  id: crypto.randomUUID(),
  type: 'link',
  isVisible: true,
  content: { title: 'GitHub', url: 'https://github.com/', icon: 'github', ...overrides },
});

const draft = (overrides: Partial<PageDraft> = {}): PageDraft => ({ ...emptyDraft(), title: 'Lan', ...overrides });
const valid = (value: unknown) => pageDraftSchema.safeParse(value).success;

describe('pageDraftSchema', () => {
  it('accepts 50 blocks and refuses 51', () => {
    const withBlocks = (count: number) => draft({ blocks: Array.from({ length: count }, () => link()) });
    expect(valid(withBlocks(50))).toBe(true);
    expect(valid(withBlocks(51))).toBe(false);
  });

  it('refuses unsafe or unnormalized link addresses', () => {
    expect(valid(draft({ blocks: [link({ url: 'javascript:alert(1)' })] }))).toBe(false);
    expect(valid(draft({ blocks: [link({ url: 'example.com' })] }))).toBe(false);
  });

  it('refuses two blocks with the same id', () => {
    const block = link();
    expect(valid(draft({ blocks: [block, block] }))).toBe(false);
  });

  it('refuses a second AI block', () => {
    const ai = (): BlockData => ({
      id: crypto.randomUUID(),
      type: 'ai',
      isVisible: true,
      content: { title: '', greeting: 'Hi', suggestions: [], contacts: [{ label: 'Zalo', url: 'https://zalo.me/1' }], leadQuestions: [] },
    });
    expect(valid(draft({ blocks: [ai()] }))).toBe(true);
    expect(valid(draft({ blocks: [ai(), ai()] }))).toBe(false);
  });

  it('gives the AI service the same rules', async () => {
    // After changing a schema, run `npm run schemas`
    await expect(`${JSON.stringify(z.toJSONSchema(pageDraftSchema, { io: 'input' }), null, 2)}\n`).toMatchFileSnapshot('../../../ai/linkora_ai/page.schema.json');
  });

  it('enforces text limits', () => {
    expect(valid(draft({ title: '' }))).toBe(false);
    expect(valid(draft({ title: 'a'.repeat(81) }))).toBe(false);
    expect(valid(draft({ bio: 'a'.repeat(501) }))).toBe(false);
    expect(valid(draft({ blocks: [link({ title: 'a'.repeat(101) })] }))).toBe(false);
  });

  it('accepts an empty or http avatar only', () => {
    expect(valid(draft({ avatarUrl: 'https://example.com/a.png' }))).toBe(true);
    expect(valid(draft({ avatarUrl: 'data:image/png;base64,x' }))).toBe(false);
  });

  it('accepts only six-digit hex colors, because they are written into CSS', () => {
    const { theme } = emptyDraft();
    expect(valid(draft({ theme: { ...theme, primaryColor: 'red;}' } }))).toBe(false);
    expect(valid(draft({ theme: { ...theme, primaryColor: '#fff' } }))).toBe(false);
  });
});

it('turns a gradient into valid CSS', () => {
  expect(gradientCss({ from: '#fff', to: '#000', direction: 'to-br' })).toBe(
    'linear-gradient(to bottom right, #fff, #000)',
  );
});

it('keeps the owner color when readable, otherwise falls back to black or white', () => {
  expect(readableOn('#ffffff', '#0f172a')).toBe('#0f172a');
  expect(readableOn('#ffffff', '#ffffff')).toBe('#000000'); // Aurora preset: white text on white cards
  expect(readableOn('#111111', '#222222')).toBe('#ffffff');
});
