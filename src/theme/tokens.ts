export type ColorSchemeName = 'light' | 'dark';

export type AppColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceStrong: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  secondary: string;
  secondarySoft: string;
  onSecondary: string;
  accent: string;
  accentSoft: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  border: string;
  borderStrong: string;
  chord: string;
  chordMuted: string;
  danger: string;
  dangerSurface: string;
  onDanger: string;
  warning: string;
  warningSurface: string;
  success: string;
  successSoft: string;
  onSuccess: string;
  overlay: string;
  tabBar: string;
  input: string;
};

export const lightColors: AppColors = {
  background: '#F5F8F7',
  surface: '#FFFFFF',
  surfaceMuted: '#EBF1EE',
  surfaceStrong: '#DDE8E3',
  primary: '#008A72',
  primaryPressed: '#00735F',
  onPrimary: '#FFFFFF',
  secondary: '#00A987',
  secondarySoft: '#E2F8F3',
  onSecondary: '#17211D',
  accent: '#007A65',
  accentSoft: '#E0F6EF',
  text: '#17211D',
  textMuted: '#64726B',
  textSubtle: '#8D9993',
  border: '#DEE7E2',
  borderStrong: '#C9D8D1',
  chord: '#17211D',
  chordMuted: '#64726B',
  danger: '#C62828',
  dangerSurface: '#FDECEC',
  onDanger: '#FFFFFF',
  warning: '#B77900',
  warningSurface: '#FEF3C7',
  success: '#2E7D32',
  successSoft: '#E7F5E9',
  onSuccess: '#FFFFFF',
  overlay: 'rgba(23, 33, 29, 0.5)',
  tabBar: '#FFFFFF',
  input: '#F5F8F7',
};

export const darkColors: AppColors = {
  background: '#101513',
  surface: '#191F1C',
  surfaceMuted: '#242B27',
  surfaceStrong: '#2E3732',
  primary: '#00C9A5',
  primaryPressed: '#00B394',
  onPrimary: '#101513',
  secondary: '#65D5BD',
  secondarySoft: '#183A31',
  onSecondary: '#101513',
  accent: '#00C9A5',
  accentSoft: '#183A31',
  text: '#F2F5F3',
  textMuted: '#9BA7A1',
  textSubtle: '#6D7A74',
  border: '#333D38',
  borderStrong: '#44514B',
  chord: '#F2F5F3',
  chordMuted: '#9BA7A1',
  danger: '#FF6B6B',
  dangerSurface: '#3A1F1F',
  onDanger: '#101513',
  warning: '#FBBF24',
  warningSurface: '#3A2A12',
  success: '#6EE7A0',
  successSoft: '#193324',
  onSuccess: '#101513',
  overlay: 'rgba(0, 0, 0, 0.7)',
  tabBar: '#191F1C',
  input: '#242B27',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  display: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700' as const,
    letterSpacing: -0.8,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700' as const,
    letterSpacing: -0.4,
  },
  heading: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '400' as const,
  },
  bodyStrong: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600' as const,
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
  },
  smallStrong: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600' as const,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600' as const,
    letterSpacing: 0.6,
  },
  tabular: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600' as const,
    fontVariant: ['tabular-nums'] as const,
  },
} as const;

export type ThemeMode = 'system' | 'light' | 'dark';
