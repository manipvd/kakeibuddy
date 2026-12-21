'use client';

import type { KakeiboPillar } from '@kbuddy/types';
import { usePreference } from './use-preference';

export const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

export const LOCALES = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
  { code: 'zh', name: 'Chinese', nativeName: '简体中文', flag: '🇨🇳' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '🇰🇷' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸' },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦' },
] as const;

export const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$', flag: '🇺🇸' },
  { code: 'EUR', name: 'Euro', symbol: '€', flag: '🇪🇺' },
  { code: 'GBP', name: 'British Pound', symbol: '£', flag: '🇬🇧' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', flag: '🇯🇵' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', flag: '🇮🇳' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', flag: '🇨🇦' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', flag: '🇦🇺' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', flag: '🇨🇭' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', flag: '🇨🇳' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', flag: '🇭🇰' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', flag: '🇸🇬' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', flag: '🇳🇿' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', flag: '🇰🇷' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', flag: '🇹🇭' },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', flag: '🇲🇾' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', flag: '🇵🇭' },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', flag: '🇮🇩' },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', flag: '🇻🇳' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', flag: '🇦🇪' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', flag: '🇸🇦' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', flag: '🇿🇦' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', flag: '🇧🇷' },
  { code: 'MXN', name: 'Mexican Peso', symbol: '$', flag: '🇲🇽' },
] as const;

export const PILLAR_META: Record<KakeiboPillar, { label: string; ja: string }> = {
  needs: { label: 'Needs', ja: '生活必需' },
  wants: { label: 'Wants', ja: '娯楽' },
  cultural: { label: 'Cultural', ja: '文化' },
  unexpected: { label: 'Unexpected', ja: '予想外' },
};

export function pillarLabel(pillar: KakeiboPillar, showJapanese: boolean) {
  const meta = PILLAR_META[pillar];
  return showJapanese ? `${meta.label} ${meta.ja}` : meta.label;
}

/** 'kbuddy:theme' — 'light' | 'dark' | 'system' (empty legacy value also means system). */
export function useThemePreference() {
  const [theme, setTheme] = usePreference('kbuddy:theme', 'system');
  const value = theme === 'dark' || theme === 'light' ? theme : 'system';
  return [value, setTheme] as const;
}

/** 'kbuddy:locale' — BCP-47 tag used for number/date formatting and stored on the profile. */
export function useLocalePreference() {
  return usePreference('kbuddy:locale', '');
}

/** 'kbuddy:kakeibo-ja' — '1' shows Japanese pillar labels next to English ones. */
export function useKakeiboJapanese() {
  const [value, setValue] = usePreference('kbuddy:kakeibo-ja', '');
  return [value === '1', (on: boolean) => setValue(on ? '1' : '')] as const;
}

/** Per-workspace base currency — the default for new accounts, goals and budgets. */
export function useBaseCurrency(organizationId: string, workspaceId: string) {
  return usePreference(`kbuddy:base-currency:${organizationId}:${workspaceId}`, '');
}

/** The stored locale preference, readable outside React (formatters). */
export function storedLocale(): string | undefined {
  try {
    return localStorage.getItem('kbuddy:locale') || undefined;
  } catch {
    return undefined;
  }
}
