import { storedLocale } from './preferences';

/** ISO timestamp → localized date, honoring the kbuddy:locale preference. */
export function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString(storedLocale());
}

/** ISO timestamp → localized date + time, honoring the kbuddy:locale preference. */
export function formatDateTime(value: string | Date) {
  return new Date(value).toLocaleString(storedLocale());
}
