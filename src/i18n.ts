/** Every visible text is a pair of English and German. */
export type Lang = 'en' | 'de';
export interface L { en: string; de: string }
export const l = (en: string, de: string): L => ({ en, de });

export function fmt(v: number, digits = 1, lang: Lang = 'en'): string {
  if (!Number.isFinite(v)) return '–';
  return v.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
