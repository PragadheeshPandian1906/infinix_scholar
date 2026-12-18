export const Colors = {
  primary: '#1E3A8A',
  primaryLight: '#EFF6FF',
  primaryMuted: '#3B82F6',
  secondary: '#0D9488',
  secondaryLight: '#CCFBF1',
  accent: '#D97706',
  accentLight: '#FEF3C7',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F5F9',
  border: '#E2E8F0',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  success: '#15803D',
  successLight: '#DCFCE7',
  warning: '#B45309',
  warningLight: '#FEF3C7',
  danger: '#B91C1C',
  dangerLight: '#FEE2E2',
  white: '#FFFFFF',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
};

export const Typography = {
  h1: { fontSize: 24, fontWeight: '700' as const, color: Colors.text },
  h2: { fontSize: 19, fontWeight: '700' as const, color: Colors.text },
  h3: { fontSize: 16, fontWeight: '600' as const, color: Colors.text },
  body: { fontSize: 14, color: Colors.text, lineHeight: 20 },
  caption: { fontSize: 12, color: Colors.textSecondary, lineHeight: 16 },
};
