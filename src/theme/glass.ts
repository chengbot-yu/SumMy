/**
 * src/theme/glass.ts —— Phase 15.2
 * 全局 Glass Design System Tokens。
 */

export const glassColors = {
  background: '#F5F5F7',
  backgroundAlt: '#E8E8E8',
  glass: 'rgba(245,245,247,0.96)',
  glassLight: 'rgba(255,255,255,0.28)',
  glassStrong: 'rgba(255,255,255,0.9)',
  glassHighlight: 'rgba(255,255,255,0.92)',
  glassIcon: 'rgba(255,255,255,0.28)',
  glassInput: 'rgba(255,255,255,0.28)',
  glassChip: 'rgba(255,255,255,0.62)',
  glassButton: 'rgba(255,255,255,0.62)',
  glassButtonStrong: 'rgba(255,255,255,0.82)',
  glassBorder: 'rgba(255,255,255,0.95)',
  glassBorderSoft: 'rgba(255,255,255,0.7)',
  glassBorderActive: 'rgba(0,0,0,0.12)',
  glassBadge: 'rgba(255,255,255,0.06)',
  glassBadgeBorder: 'rgba(255,255,255,0.14)',
  glassShadow: '#8E8E93',
  primary: '#1C1C1E',
  secondary: '#6E6E73',
  success: '#30A46C',
  warning: '#F59E0B',
  danger: '#E5484D',
  textPrimary: '#1C1C1E',
  textSecondary: '#6E6E73',
  textMuted: '#8E8E93',
};

export const typography = {
  displayLarge: { fontSize: 30, lineHeight: 38, fontWeight: '800' as const, letterSpacing: 0.5 },
  displayMedium: { fontSize: 26, lineHeight: 34, fontWeight: '800' as const, letterSpacing: 0.4 },
  headingLarge: { fontSize: 26, lineHeight: 34, fontWeight: '800' as const, letterSpacing: 0.5 },
  headingMedium: { fontSize: 20, lineHeight: 28, fontWeight: '700' as const, letterSpacing: 0.3 },
  title: { fontSize: 18, lineHeight: 26, fontWeight: '700' as const, letterSpacing: 0.3 },
  bodyLarge: { fontSize: 16, lineHeight: 24, fontWeight: '500' as const, letterSpacing: 0.2 },
  bodyMedium: { fontSize: 14, lineHeight: 22, fontWeight: '400' as const, letterSpacing: 0.2 },
  caption: { fontSize: 12, lineHeight: 18, fontWeight: '400' as const, letterSpacing: 0.4 },
  label: { fontSize: 11, lineHeight: 16, fontWeight: '700' as const, letterSpacing: 1.2 },
};

export const glassCardStyle = {
  backgroundColor: glassColors.glass,
  borderRadius: 32,
  borderWidth: 1,
  borderColor: glassColors.glassBorder,
  shadowColor: glassColors.glassShadow,
  shadowOpacity: 0.14,
  shadowRadius: 28,
  shadowOffset: { width: 0, height: 14 },
  elevation: 8,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;
