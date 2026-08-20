import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';
import { SUBJECTS } from '../core/subjects';

/**
 * 首页 —— 产品定位：AI 错题整理 + 自动组卷 + A4 打印试卷生成工具。
 * 核心流程：拍照上传错题 → AI 识别整理 → 保存 → 选择错题 → 生成试卷 → 打印。
 */
export default function HomeScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>AI 错题打印</Text>
        <Text style={styles.subtitle}>
          拍照整理错题，自动生成可打印的 A4 试卷。
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>使用流程</Text>
          <Text style={styles.step}>1. 上传错题照片 → AI 识别整理</Text>
          <Text style={styles.step}>2. 在「错题」中选择题目</Text>
          <Text style={styles.step}>3. 「试卷」中生成试卷并打印</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>快速上传</Text>
          <View style={styles.chips}>
            {SUBJECTS.map((s) => (
              <View key={s.id} style={styles.chip}>
                <Text style={styles.chipText}>{s.name}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, gap: SPACING.md },
  title: { fontSize: 26, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: SPACING.sm },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: SPACING.md,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', color: COLORS.text, marginBottom: SPACING.sm },
  step: { fontSize: 14, color: COLORS.textSecondary, marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 16,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  chipText: { color: COLORS.primary, fontSize: 12 },
});
