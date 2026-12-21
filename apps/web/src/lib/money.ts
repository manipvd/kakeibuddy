import { storedLocale } from './preferences';

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string) {
  const locale = storedLocale();
  const key = `${locale ?? ''}:${currency}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { style: 'currency', currency });
    formatters.set(key, f);
  }
  return f;
}

/** Minor units (cents) → localized currency string. */
export function formatMinor(minor: number, currency = 'USD') {
  return formatter(currency).format(minor / 100);
}

/** Parses a user-entered major-unit amount ("12.34") into minor units. Returns null when invalid. */
export function parseMinor(value: string): number | null {
  const trimmed = value.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const minor = Math.round(Number(trimmed) * 100);
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** Minor units → editable major-unit string ("1234.5" → "12.35"). */
export function minorToInput(minor: number) {
  return (minor / 100).toFixed(2).replace(/\.00$/, '');
}
