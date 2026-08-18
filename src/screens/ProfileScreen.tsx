import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';
import { APP_NAME, APP_VERSION, DB_VERSION } from '../core/version';
import { testAiConnection } from '../api/ai';

/** 我的 —— Phase 1：设置入口占位 + 版本号展示 + Phase 4 AI 测试入口。 */
export default function ProfileScreen() {
  const [testing, setTesting] = useState(false);

  const handleApiTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const result = await testAiConnection('请返回一个简短的测试结果');
      if (result.success) {
        Alert.alert(
          'AI 连接测试成功',
          `模型：${result.data?.model ?? 'unknown'}\n\n${result.data?.content ?? '无内容'}`,
        );
      } else {
        Alert.alert('AI 连接测试失败', result.error?.message ?? '未知错误');
      }
    } catch {
      Alert.alert('AI 连接测试失败', '网络连接异常');
    } finally {
      setTesting(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>我的</Text>

        <View style={styles.group}>
          <Pressable style={styles.row} onPress={handleApiTest} disabled={testing}>
            <Text style={styles.rowText}>
              {testing ? '测试中...' : 'API设置（Phase 4）'}
            </Text>
            <Text style={styles.rowHint}>→</Text>
          </Pressable>
          <View style={styles.row}>
            <Text style={styles.rowText}>数据管理（Phase 3+）</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowText}>数据备份（Phase 3+）</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowText}>隐私</Text>
          </View>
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
  rowHint: { fontSize: 15, color: COLORS.textSecondary },
});
