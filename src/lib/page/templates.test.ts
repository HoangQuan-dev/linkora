import { createTranslator } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import viMessages from '../../../messages/vi.json';
import { emptyDraft, pageDraftSchema } from './schema';
import { createTemplate, TEMPLATE_NAMES } from './templates';

vi.mock('@/lib/env', () => ({ env: { siteUrl: 'http://localhost:3000' } }));

describe.each([['vi', viMessages], ['en', en]] as const)('in %s', (locale, messages) => {
  it.each(TEMPLATE_NAMES)('the %s template is a valid page', (name) => {
    const t = createTranslator({ locale, messages, namespace: 'templates' });
    const result = pageDraftSchema.safeParse({ ...emptyDraft(), title: 'Lan', ...createTemplate(name, t as Parameters<typeof createTemplate>[1]) });
    expect(result.error).toBeUndefined();
  });
});

it('both languages have the same texts', () => {
  const keys = (value: object, path = ''): string[] =>
    Object.entries(value).flatMap(([key, child]) => (typeof child === 'object' ? keys(child, `${path}${key}.`) : [path + key]));
  expect(keys(en)).toEqual(keys(viMessages));
});
