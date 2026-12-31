import { describe, expect, it } from 'vitest';
import { getDisplayUrl, getIconForUrl, normalizeUrl } from './links';

describe('normalizeUrl', () => {
  it.each(['quân@example.com', '0901 234 567', 'example.com/ảnh cưới'.replace(' ', '-'), 'hẹn-hò.vn', 'mailto:lan@example.com?subject=Chào bạn'.replace('Chào bạn', 'Chào')])(
    'gives the same address when repeated for %s',
    (input) => {
      const once = normalizeUrl(input);
      expect(once).not.toBeNull();
      expect(normalizeUrl(once!)).toBe(once);
    },
  );

  it.each([
    ['example.com', 'https://example.com/'],
    ['http://example.com/a?b=1', 'http://example.com/a?b=1'],
    ['example.com:8080', 'https://example.com:8080/'],
    ['lan@example.com', 'mailto:lan@example.com'],
    ['mailto:lan@example.com', 'mailto:lan@example.com'],
    ['+84 901 234 567', 'tel:+84901234567'],
    ['0901.234.567', 'tel:0901234567'],
    ['tel:+84901234567', 'tel:+84901234567'],
    ['tel:0901234567', 'tel:0901234567'],
    ['tel:19001234', 'tel:19001234'],
    ['example.com:8080', 'https://example.com:8080/'],
    ['https://medium.com/@lan', 'https://medium.com/@lan'],
    ['medium.com/@lan', 'https://medium.com/@lan'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeUrl(input)).toBe(expected);
  });

  it.each([
    '',
    'hello',
    'hello world',
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,x',
    'ftp://example.com',
  ])('refuses %j', (input) => {
    expect(normalizeUrl(input)).toBeNull();
  });
});

describe('getIconForUrl', () => {
  it.each([
    ['h', 'link'],
    ['https://github.com/lan', 'github'],
    ['https://www.instagram.com/lan', 'instagram'],
    ['https://wa.me/84901234567', 'message-circle'],
    ['https://zalo.me/0901234567', 'message-circle'],
    ['https://netflix.com', 'link'],
    ['mailto:lan@example.com', 'mail'],
    ['tel:+84901234567', 'phone'],
  ])('%s → %s', (url, icon) => {
    expect(getIconForUrl(url)).toBe(icon);
  });
});

it('shows a readable address without the protocol or www', () => {
  expect(getDisplayUrl('https://www.example.com/a')).toBe('example.com');
  expect(getDisplayUrl('mailto:lan@example.com')).toBe('lan@example.com');
  expect(getDisplayUrl('tel:+84901234567')).toBe('+84901234567');
});
