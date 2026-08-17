import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';

/** 试卷 —— Phase 1 占位：创建试卷 / 我的试卷 / 答题记录（Phase 8-9 接入）。 */
export default function ExamsScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>试卷</Text>
        <Text style={styles.subtitle}>组卷系统在 Phase 8 接入，先在生成逻辑上保证单科隔离。</Text>
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>创建试卷</Text>
        </View>
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>我的试卷</Text>
        </View>
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>答题记录</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, gap: SPACING.md },
  title: { fontSize: 26, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: SPACING.sm },
  placeholder: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 70,
  },
  placeholderText: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
});
