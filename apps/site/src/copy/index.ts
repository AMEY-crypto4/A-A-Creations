// Copy registry. English today; add './hi/index.ts' or './mr/index.ts' with the same exports to
// translate the site, then pass the locale to copyFor().
import * as en from './en/index.ts';

export const locales = { en } as const;
export type Locale = keyof typeof locales;
export const defaultLocale: Locale = 'en';

export function copyFor(locale: Locale = defaultLocale) {
  return locales[locale];
}
