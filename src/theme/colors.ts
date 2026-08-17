/**
 * theme/colors.ts —— 基础主题（简洁、清晰、适合学生长期使用）。
 * 安全区/刘海适配由 react-native-safe-area-context 统一处理。
 */
export const COLORS = {
  primary: '#2E6BE6',
  primarySoft: '#EAF1FE',
  background: '#F5F6F8',
  surface: '#FFFFFF',
  text: '#1C1E21',
  textSecondary: '#6A7076',
  border: '#E3E5E8',
  danger: '#E5484D',
  success: '#30A46C',
  warning: '#FFB224',
  tabActive: '#2E6BE6',
  tabInactive: '#9AA0A6',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;
