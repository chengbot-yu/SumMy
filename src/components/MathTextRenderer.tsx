/**
 * src/components/MathTextRenderer.tsx —— Phase 12.8
 * 统一数学/文本渲染入口：LaTeX → 可读 Unicode。
 */

import React, { type ReactNode } from 'react';
import { Text, type TextProps, type StyleProp, type TextStyle } from 'react-native';
import { convertLatexToUnicode } from '../utils/mathText';

export interface MathTextRendererProps extends TextProps {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
}

export function MathTextRenderer({ children, style, ...rest }: MathTextRendererProps) {
  const text = convertLatexToUnicode(String(children ?? ''));
  return (
    <Text style={[{ lineHeight: 22 }, style]} {...rest}>
      {text}
    </Text>
  );
}
