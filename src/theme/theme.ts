/**
 * src/theme/theme.ts
 * 统一 Light / Dark Theme Tokens。
 * 页面不直接写颜色，统一从 useTheme() 获取。
 */

export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  glass: string;
  glassStrong: string;
  glassLight: string;
  glassHighlight: string;
  glassBorder: string;
  glassBorderSoft: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  secondary: string;
  border: string;
  shadow: string;
  danger: string;
  success: string;
  warning: string;
}

export const lightTheme: ThemeColors = {
  background: '#F5F5F7',
  surface: '#FFFFFF',
  glass: 'rgba(245,245,247,0.96)',
  glassStrong: 'rgba(255,255,255,0.9)',
  glassLight: 'rgba(255,255,255,0.28)',
  glassHighlight: 'rgba(255,255,255,0.92)',
  glassBorder: 'rgba(255,255,255,0.95)',
  glassBorderSoft: 'rgba(255,255,255,0.7)',
  text: '#1C1C1E',
  textSecondary: '#6E6E73',
  textMuted: '#8E8E93',
  primary: '#1C1C1E',
  secondary: '#6E6E73',
  border: 'rgba(0,0,0,0.08)',
  shadow: '#8E8E93',
  danger: '#E5484D',
  success: '#30A46C',
  warning: '#F59E0B',
};

export const darkTheme: ThemeColors = {
  background: '#1C1C1E',
  surface: '#2C2C2E',
  glass: 'rgba(44,44,46,0.96)',
  glassStrong: 'rgba(58,58,60,0.96)',
  glassLight: 'rgba(255,255,255,0.12)',
  glassHighlight: 'rgba(255,255,255,0.16)',
  glassBorder: 'rgba(255,255,255,0.18)',
  glassBorderSoft: 'rgba(255,255,255,0.14)',
  text: '#F5F5F7',
  textSecondary: '#A1A1A6',
  textMuted: '#8E8E93',
  primary: '#F5F5F7',
  secondary: '#A1A1A6',
  border: 'rgba(255,255,255,0.12)',
  shadow: '#000000',
  danger: '#FF6B6B',
  success: '#4CD97B',
  warning: '#FFC940',
};

export const themes: Record<ThemeMode, ThemeColors> = {
  light: lightTheme,
  dark: darkTheme,
};
