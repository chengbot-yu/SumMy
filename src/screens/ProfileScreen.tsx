import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';
import { APP_NAME, APP_VERSION, DB_VERSION } from '../core/version';

/** 我的 —— Phase 1：设置入口占位 + 版本号展示。 */
export default function ProfileScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>我的</Text>

        <View style={styles.group}>
          {[
            'API设置（Phase 4）',
            '数据管理（Phase 3+）',
            '数据备份（Phase 3+）',
            '隐私',
          ].map((item) => (
            <View key={item} style={styles.row}>
              <Text style={styles.rowText}>{item}</Text>
            </View>
          ))}
        </View>

        <View style={styles.group}>
          <View style={styles.row}>
            <Text style={styles.rowText}>应用名称</Text>
            <Text style={styles.rowValue}>{APP_NAME}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowText}>版本</Text>
            <Text style={styles.rowValue}>{APP_VERSION}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowText}>数据库结构版本</Text>
            <Text style={styles.rowValue}>{DB_VERSION}</Text>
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
  group: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingHorizontal: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  rowText: { fontSize: 15, color: COLORS.text },
  rowValue: { fontSize: 15, color: COLORS.textSecondary },
});
