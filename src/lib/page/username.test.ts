import { describe, expect, it } from 'vitest';
import { parseUsername } from './username';

describe('parseUsername', () => {
  it('trims and lowercases', () => {
    expect(parseUsername(' HoangQuan-Dev ')).toEqual({ ok: true, username: 'hoangquan-dev' });
  });

  it.each(['quân', 'ab', '-quan', 'quan-', 'a b c', '', 'a'.repeat(31)])('refuses the format of %j', (input) => {
    expect(parseUsername(input)).toEqual({ ok: false, reason: 'format' });
  });

  it('accepts 3 and 30 characters', () => {
    expect(parseUsername('abc').ok).toBe(true);
    expect(parseUsername('a'.repeat(30)).ok).toBe(true);
  });

  it('refuses reserved words in any case', () => {
    expect(parseUsername('Admin')).toEqual({ ok: false, reason: 'reserved' });
  });
});
