import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';
import { SUBJECTS } from '../core/subjects';

/** 错题 —— Phase 1 占位：六科分类导航（数据/搜索在 Phase 3/7 接入）。 */
export default function MistakesScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>错题</Text>
        <View style={styles.cards}>
          {SUBJECTS.map((s) => (
            <View key={s.id} style={styles.card}>
              <Text style={styles.cardText}>{s.name}</Text>
              <Text style={styles.cardHint}>0 题</Text>
            </View>
          ))}
        </View>
        <Text style={styles.subtitle}>
          科目严格隔离：每道错题只属于一个科目，跨科目统计/组卷暂不开放。
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, gap: SPACING.md },
  title: { fontSize: 26, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 12, color: COLORS.textSecondary },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: SPACING.md,
    width: '48%',
    minWidth: 150,
  },
  cardText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  cardHint: { fontSize: 12, color: COLORS.textSecondary, marginTop: SPACING.xs },
});
