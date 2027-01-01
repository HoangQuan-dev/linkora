const BOTS = /bot|crawl|spider|facebookexternalhit|preview/i;

/** Counts real browsers on this site; link previews and other sites are ignored. */
export function shouldRecordEvent(headers: Headers, siteOrigin: string): boolean {
  if (headers.get('origin') !== siteOrigin) return false;
  const userAgent = headers.get('user-agent') ?? '';
  // Every browser says "Mozilla", including the Zalo in-app one; the Zalo preview fetcher does not
  return userAgent.includes('Mozilla') && !BOTS.test(userAgent);
}
