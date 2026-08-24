/**
 * src/components/GlassToast.tsx
 * 统一 Glass Toast：毛玻璃背景、圆角、border、shadow、fade + scale。
 */

import React, { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface GlassToastProps {
  visible: boolean;
  message: string;
  onHide: () => void;
  duration?: number;
}

export function GlassToast({ visible, message, onHide, duration = 1800 }: GlassToastProps) {
  const { theme } = useTheme();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 8, useNativeDriver: true }),
      ]).start();
      const timer = setTimeout(() => {
        Animated.parallel([
          Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 0.96, duration: 160, useNativeDriver: true }),
        ]).start(() => onHide());
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [visible, duration, onHide, opacity, scale]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onHide}>
      <Animated.View style={[styles.overlay, { opacity }]}>
        <Animated.View
          style={[
            styles.toast,
            {
              backgroundColor: theme.glassStrong,
              borderColor: theme.glassBorder,
              shadowColor: theme.shadow,
              transform: [{ scale }],
            },
          ]}
        >
          <Text style={[styles.text, { color: theme.text }]}>{message}</Text>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  toast: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 16,
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
