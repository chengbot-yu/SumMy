/**
 * src/components/GlassCard.tsx
 * 单层玻璃卡片。
 */

import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  active?: boolean;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
}

export function GlassCard({ children, style, active, pointerEvents }: GlassCardProps) {
  const { theme } = useTheme();
  return (
    <View
      pointerEvents={pointerEvents}
      style={[
        styles.base,
        {
          backgroundColor: theme.glass,
          borderColor: active ? theme.border : theme.glassBorder,
          shadowColor: theme.shadow,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 32,
    borderWidth: 1,
    shadowOpacity: 0.14,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
});
