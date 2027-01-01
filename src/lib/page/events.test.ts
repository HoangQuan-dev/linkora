import { describe, expect, it } from 'vitest';
import { shouldRecordEvent } from './events';

const SITE = 'https://linkora.example';
const CHROME = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const record = (userAgent: string, origin: string | null = SITE) =>
  shouldRecordEvent(new Headers({ 'user-agent': userAgent, ...(origin && { origin }) }), SITE);

describe('shouldRecordEvent', () => {
  it('counts browsers on this site, including the Zalo in-app browser', () => {
    expect(record(CHROME)).toBe(true);
    expect(record(`${CHROME} Zalo android/24050601`)).toBe(true);
  });
  it('ignores other or missing origins', () => {
    expect(record(CHROME, 'https://evil.example')).toBe(false);
    expect(record(CHROME, null)).toBe(false);
  });
  it.each(['Mozilla/5.0 (compatible; Googlebot/2.1)', 'facebookexternalhit/1.1', 'Zalo', ''])('ignores %j', (userAgent) => {
    expect(record(userAgent)).toBe(false);
  });
});
