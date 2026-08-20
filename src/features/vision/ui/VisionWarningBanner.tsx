/**
 * features/vision/ui/VisionWarningBanner.tsx —— 识别质量警告横幅（Phase 7.6）。
 *
 * 展示质量等级 + 原因列表 + 数学主观题提示。
 * 纯展示组件，学科无关。
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, SPACING } from '../../../theme/colors';

interface Props {
  level: string;
  reasons: string[];
  mathSubjectiveHint?: string | null;
}

export function VisionWarningBanner({ level, reasons, mathSubjectiveHint }: Props) {
  const color = level === 'good' ? COLORS.success : level === 'warning' ? COLORS.warning : COLORS.danger;
  const hasContent = reasons.length > 0 || !!mathSubjectiveHint;

  if (!hasContent) return null;

  return (
    <View style={[styles.banner, { borderColor: color }]}>
      {reasons.length > 0 ? (
        <>
          <Text style={[styles.title, { color }]}>识别质量：{level}</Text>
          {reasons.map((r, i) => (
            <Text key={i} style={styles.reason}>• {r}</Text>
          ))}
        </>
      ) : null}
      {mathSubjectiveHint ? (
        <Text style={styles.hint}>⚠ {mathSubjectiveHint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  title: { fontSize: 15, fontWeight: '700' },
  reason: { fontSize: 13, color: COLORS.textSecondary },
  hint: { fontSize: 13, color: COLORS.warning, fontWeight: '600' },
});
