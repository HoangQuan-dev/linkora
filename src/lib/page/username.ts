const FORMAT = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;

// Keep in step with the pages_username_reserved rule in the database
const RESERVED = new Set([
  'admin', 'api', 'app', 'auth', 'login', 'signup', 'settings', 'help', 'support',
  'about', 'terms', 'privacy', 'linkora', 'www', 'u', 'profile',
]);

export type ParsedUsername = { ok: true; username: string } | { ok: false; reason: 'format' | 'reserved' };

export function parseUsername(input: string): ParsedUsername {
  const username = input.trim().toLowerCase();
  if (RESERVED.has(username)) return { ok: false, reason: 'reserved' };
  if (!FORMAT.test(username)) return { ok: false, reason: 'format' };
  return { ok: true, username };
}
