/**
 * src/components/AnimatedPressable.tsx —— Phase 15.2
 * 点击缩放 + spring 回弹。
 */

import React, { useRef } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

export interface AnimatedPressableProps extends PressableProps {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function AnimatedPressable({ style, children, onPressIn, onPressOut, disabled, ...rest }: AnimatedPressableProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const handlePressIn = (e: Parameters<NonNullable<PressableProps['onPressIn']>>[0]) => {
    Animated.parallel([
      Animated.timing(scale, { toValue: 0.96, duration: 120, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.85, duration: 120, useNativeDriver: true }),
    ]).start();
    onPressIn?.(e);
  };

  const handlePressOut = (e: Parameters<NonNullable<PressableProps['onPressOut']>>[0]) => {
    Animated.parallel([
      Animated.timing(scale, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: disabled ? 0.5 : 1, duration: 180, useNativeDriver: true }),
    ]).start();
    onPressOut?.(e);
  };

  return (
    <Animated.View style={[{ transform: [{ scale }], opacity }, style]}>
      <Pressable {...rest} disabled={disabled} onPressIn={handlePressIn} onPressOut={handlePressOut}>
        {children}
      </Pressable>
    </Animated.View>
  );
}
