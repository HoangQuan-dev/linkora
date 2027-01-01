export const LOCALES = ['vi', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = 'linkora-locale';

const isLocale = (value: string | undefined): value is Locale => LOCALES.includes(value as Locale);

export function resolveLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  // Browsers list languages in order of preference
  const preferred = acceptLanguage?.split(',').map((item) => item.trim().slice(0, 2).toLowerCase()).find(isLocale);
  return preferred ?? 'en';
}
