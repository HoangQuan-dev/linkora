import { expect, it } from 'vitest';
import en from '../../messages/en.json';
import vi from '../../messages/vi.json';
import { resolveLocale } from './locale';

type Messages = { [key: string]: string | Messages };

const entries = (messages: Messages, prefix = ''): [string, string][] =>
  Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'string' ? [[prefix + key, value] as [string, string]] : entries(value, `${prefix}${key}.`),
  );
const placeholders = (text: string) => (text.match(/\{\w+/g) ?? []).sort();

it('has the same keys and placeholders in both languages, none empty', () => {
  const english = new Map(entries(en));
  const vietnamese = new Map(entries(vi));
  expect([...vietnamese.keys()].sort()).toEqual([...english.keys()].sort());
  for (const [key, text] of vietnamese) {
    expect(text.trim(), key).not.toBe('');
    expect(placeholders(text), key).toEqual(placeholders(english.get(key)!));
  }
});

it('prefers the saved language, then the browser, then English', () => {
  expect(resolveLocale('en', 'vi-VN')).toBe('en');
  expect(resolveLocale(undefined, 'vi-VN,vi;q=0.9')).toBe('vi');
  expect(resolveLocale(undefined, 'en-US,en;q=0.9,vi;q=0.8')).toBe('en');
  expect(resolveLocale('fr', 'fr-FR')).toBe('en');
  expect(resolveLocale(undefined, null)).toBe('en');
});
