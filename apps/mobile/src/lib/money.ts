const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string) {
  let f = formatters.get(currency);
  if (!f) {
    f = new Intl.NumberFormat(undefined, { style: 'currency', currency });
    formatters.set(currency, f);
  }
  return f;
}

/** Minor units (cents) → localized currency string. */
export function formatMinor(minor: number, currency = 'USD') {
  return formatter(currency).format(minor / 100);
}

/** Parses a user-entered major-unit amount ("12.34") into minor units. */
export function parseMinor(value: string): number | null {
  const trimmed = value.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const minor = Math.round(Number(trimmed) * 100);
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}
