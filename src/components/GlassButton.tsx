/**
 * src/components/GlassButton.tsx
 * 玻璃按钮。
 */

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { AnimatedPressable, type AnimatedPressableProps } from './AnimatedPressable';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme/glass';

export interface GlassButtonProps extends AnimatedPressableProps {
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost';
}

export function GlassButton({ label, variant = 'secondary', disabled, style, ...rest }: GlassButtonProps) {
  const { theme } = useTheme();
  const backgroundColor =
    variant === 'primary'
      ? theme.glassStrong
      : variant === 'ghost'
        ? theme.glassLight
        : theme.glass;

  const shadowOpacity = variant === 'primary' ? 0.12 : 0.06;

  return (
    <AnimatedPressable
      style={[
        styles.base,
        {
          backgroundColor,
          borderColor: theme.glassBorder,
          shadowColor: theme.shadow,
          shadowOpacity,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
      disabled={disabled}
      {...rest}
    >
      <Text style={[typography.label, { color: theme.text }]}>{label}</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 28,
    borderWidth: 0.5,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
});
