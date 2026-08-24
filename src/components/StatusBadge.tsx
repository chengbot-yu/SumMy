/**
 * src/components/StatusBadge.tsx —— 统一状态标签。
 */

import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export interface StatusBadgeProps {
  label: string;
  active?: boolean;
}

export function StatusBadge({ label, active }: StatusBadgeProps) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: active ? 'rgba(34,197,94,0.18)' : theme.glassLight,
        borderWidth: 1,
        borderColor: active ? 'rgba(34,197,94,0.6)' : theme.glassBorderSoft,
      }}
    >
      <Text style={{ color: active ? theme.success : theme.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>
        {label}
      </Text>
    </View>
  );
}
