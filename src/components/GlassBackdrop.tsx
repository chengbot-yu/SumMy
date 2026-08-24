/**
 * src/components/GlassBackdrop.tsx
 * SumMy 全局背景层。
 */

import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface GlassBackdropProps {
  style?: StyleProp<ViewStyle>;
}

export function GlassBackdrop({ style }: GlassBackdropProps) {
  const { theme } = useTheme();
  return (
    <View pointerEvents="none" style={[styles.root, style]}>
      <View style={[styles.base, { backgroundColor: theme.background }]} />
      <View style={styles.softFogTop} />
      <View style={styles.softFogBottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  base: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  softFogTop: {
    position: 'absolute',
    top: -200,
    left: -100,
    width: 600,
    height: 600,
    borderRadius: 300,
    backgroundColor: 'transparent',
  },
  softFogBottom: {
    position: 'absolute',
    bottom: -220,
    right: -120,
    width: 560,
    height: 560,
    borderRadius: 280,
    backgroundColor: 'transparent',
  },
});
