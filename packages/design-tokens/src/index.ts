export const colors = {
  brand: {
    50: '#f0fdfa',
    100: '#ccfbf1',
    200: '#99f6e4',
    300: '#5eead4',
    400: '#2dd4bf',
    500: '#14b8a6',
    600: '#0d9488',
    700: '#0f766e',
    800: '#115e59',
    900: '#134e4a',
  },
  neutral: {
    0: '#ffffff',
    50: '#fafaf9',
    100: '#f5f5f4',
    200: '#e7e5e4',
    300: '#d6d3d1',
    400: '#a8a29e',
    500: '#78716c',
    600: '#57534e',
    700: '#44403c',
    800: '#292524',
    900: '#1c1917',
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
