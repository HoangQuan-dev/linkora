const SAFE_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];

const DOMAIN_ICONS: Record<string, string> = {
  'github.com': 'github',
  'twitter.com': 'twitter',
  'x.com': 'twitter',
  'instagram.com': 'instagram',
  'linkedin.com': 'linkedin',
  'youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'tiktok.com': 'music',
  'facebook.com': 'facebook',
  'fb.com': 'facebook',
  'm.me': 'message-circle',
  'wa.me': 'message-circle',
  'whatsapp.com': 'message-circle',
  'zalo.me': 'message-circle',
  'discord.com': 'message-circle',
  'discord.gg': 'message-circle',
  't.me': 'send',
  'telegram.org': 'send',
  'twitch.tv': 'play',
  'vimeo.com': 'play',
  'spotify.com': 'music',
  'music.apple.com': 'music',
  'soundcloud.com': 'music',
  'pinterest.com': 'image',
  'behance.net': 'palette',
  'dribbble.com': 'palette',
  'medium.com': 'book-open',
  'substack.com': 'book-open',
  'dev.to': 'code',
  'shopee.vn': 'shopping-bag',
  'lazada.vn': 'shopping-bag',
  'etsy.com': 'shopping-bag',
  'amazon.com': 'shopping-bag',
  'ko-fi.com': 'coffee',
  'patreon.com': 'heart',
};

/** Returns a safe absolute address, or null when the text is not a link we allow. */
export function normalizeUrl(input: string): string | null {
  const text = input.trim();
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(text)) return new URL(`mailto:${text}`).href;

  const phone = text.replace(/[\s().-]/g, '');
  if (/^\+?\d{8,15}$/.test(phone)) return `tel:${phone}`;

  if (!text || /\s/.test(text)) return null;
  // "example.com:8080" has a port, not a protocol
  const hasProtocol = /^(tel:|[a-z][a-z\d+.-]*:(?!\d+(?:\/|$)))/i.test(text);
  try {
    const url = new URL(hasProtocol ? text : `https://${text}`);
    if (!SAFE_PROTOCOLS.includes(url.protocol)) return null;
    if (url.protocol.startsWith('http')) return url.hostname.includes('.') ? url.href : null;
    return url.pathname ? url.href : null;
  } catch {
    return null;
  }
}

export function getIconForUrl(input: string): string {
  const url = normalizeUrl(input);
  if (!url) return 'link';
  if (url.startsWith('mailto:')) return 'mail';
  if (url.startsWith('tel:')) return 'phone';
  const { hostname } = new URL(url);
  const match = Object.keys(DOMAIN_ICONS).find((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  return match ? DOMAIN_ICONS[match] : 'link';
}

export function getDisplayUrl(url: string): string {
  try {
    if (/^(mailto|tel):/.test(url)) return decodeURIComponent(url.slice(url.indexOf(':') + 1));
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
