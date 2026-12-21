export const colors = {
  brand: {
    50: '#eef2ff',
    100: '#e0e7ff',
    200: '#c7d2fe',
    300: '#a5b4fc',
    400: '#818cf8',
    500: '#6366f1',
    600: '#4f46e5',
    700: '#4338ca',
    800: '#3730a3',
    900: '#312e81',
  },
  neutral: {
    0: '#ffffff',
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    500: '#64748b',
    600: '#475569',
    700: '#334155',
    800: '#1e293b',
    900: '#0f172a',
  },
  success: '#16a34a',
  warning: '#d97706',
  danger: '#dc2626',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, '2xl': 32, '3xl': 48 } as const;

export const radii = { sm: 4, md: 10, lg: 12, xl: 16, full: 9999 } as const;

export const breakpoints = {
  mobile: 360,
  largeMobile: 431,
  tablet: 768,
  desktop: 1024,
  wide: 1440,
} as const;

export const motion = { fast: 120, standard: 200 } as const;

export const fontSizes = { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30 } as const;

export const fontWeights = { regular: '400', medium: '500', semibold: '600', bold: '700' } as const;

/** Accent colour each product uses on top of the shared foundations. */
export const productAccents = {
  kakeibuddy: '#0f766e',
  'kakeibuddy-local': '#0f766e',
} as const;

export type ProductAccent = keyof typeof productAccents;

/** Level 3 product themes — mirrors the [data-product] CSS overrides. */
export const productThemes = {
  kakeibuddy: { primary: '#0F766E', accent: '#14B8A6' },
  'kakeibuddy-local': { primary: '#0F766E', accent: '#14B8A6' },
} as const;

export type ProductId = keyof typeof productThemes;
