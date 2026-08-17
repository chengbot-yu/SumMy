import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';

/** 上传 —— Phase 1 占位：拍照 / 相册入口（相机与相册在 Phase 2 接入）。 */
export default function UploadScreen() {
  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>上传错题</Text>
        <Text style={styles.subtitle}>支持拍照与相册多选，一次可加入处理队列（Phase 2 接入）。</Text>
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>拍照</Text>
        </View>
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>相册（多选）</Text>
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
    minHeight: 90,
  },
  placeholderText: { color: COLORS.primary, fontSize: 16, fontWeight: '600' },
});
