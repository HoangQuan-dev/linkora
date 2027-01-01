import { expect, it } from 'vitest';
import { authErrorKey, safeNextPath } from './auth';

it('only follows paths inside this site', () => {
  expect(safeNextPath('/auth/update-password')).toBe('/auth/update-password');
  for (const unsafe of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example']) {
    expect(safeNextPath(unsafe)).toBe('/');
  }
});

it('maps sign-in errors to message keys', () => {
  expect(authErrorKey({ code: 'invalid_credentials' })).toBe('auth.invalidCredentials');
  expect(authErrorKey({ code: 'email_not_confirmed' })).toBe('auth.emailNotConfirmed');
  expect(authErrorKey({ code: 'unexpected_failure', message: 'not_invited' })).toBe('auth.notInvited');
  expect(authErrorKey(new Error('x'))).toBe('auth.unknown');
  expect(authErrorKey(null)).toBe('auth.unknown');
});
