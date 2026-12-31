const ERROR_KEYS = {
  invalid_credentials: 'auth.invalidCredentials',
  email_not_confirmed: 'auth.emailNotConfirmed',
  user_already_exists: 'auth.emailTaken',
  email_exists: 'auth.emailTaken',
  weak_password: 'auth.weakPassword',
  same_password: 'auth.samePassword',
  email_address_invalid: 'auth.invalidEmail',
  over_email_send_rate_limit: 'auth.tooManyAttempts',
  over_request_rate_limit: 'auth.tooManyAttempts',
} as const;

export type AuthErrorKey = (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS] | 'auth.unknown';

/** Key inside the `errors` messages. */
export function authErrorKey(error: unknown): AuthErrorKey {
  const code = (error as { code?: string } | null)?.code;
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS] ?? 'auth.unknown';
}

/** Accepts only a path on this site, so a link cannot send people elsewhere after sign-in. */
export function safeNextPath(value: string | null): string {
  return value && /^\/(?![/\\])[\w\-./?=&%]*$/.test(value) ? value : '/';
}
