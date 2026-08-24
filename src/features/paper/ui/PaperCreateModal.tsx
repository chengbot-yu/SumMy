/**
 * features/paper/ui/PaperCreateModal.tsx —— 创建试卷弹窗（Phase 9.5 最小闭环）。
 *
 * 参数：科目（固定当前科）/ 题量 / 排序方式 → createPaperAndPdf → 生成 PDF。
 * 成功：提示生成成功，提供「打开 PDF」「分享 PDF」。
 * 失败：显示明确错误（如「没有足够错题」「PDF 生成失败」）。
 * 仅保证可用，无动画/复杂设计。
 */

import React, { useState } from 'react';
import { Alert, Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { COLORS, SPACING } from '../../../theme/colors';
import { glassColors } from '../../../theme/glass';
import { createPaperAndPdf, validateQuestionCount } from '../paperFlow';
import type { PaperSortMode } from '../paperGenerator';
import type { SubjectId } from '../../../core/subjects';

interface Props {
  visible: boolean;
  subjectId: SubjectId;
  subjectName: string;
  selectedIds: string[];
  onClose: () => void;
  /** 生成成功后回调（如刷新/退出选择模式）。 */
  onDone?: () => void;
}

const SORT_OPTIONS: Array<{ value: PaperSortMode; label: string }> = [
  { value: 'recent', label: '最近错误' },
  { value: 'difficulty', label: '按难度' },
  { value: 'random', label: '随机' },
];

export default function PaperCreateModal({ visible, subjectId, subjectName, selectedIds, onClose, onDone }: Props) {
  const [countText, setCountText] = useState('10');
  const [sortMode, setSortMode] = useState<PaperSortMode>('recent');
  const [busy, setBusy] = useState(false);

  const handleCreate = async () => {
    const count = parseInt(countText.trim(), 10);
    const err = validateQuestionCount(count);
    if (err) {
      Alert.alert('参数错误', err);
      return;
    }
    setBusy(true);
    try {
      const result = await createPaperAndPdf({
        subject: subjectId,
        questionCount: count,
        selectedQuestionIds: selectedIds,
        sortMode,
        aiGenerate: false,
      });
      Alert.alert(
        '生成成功',
        `已生成「${result.paper.title}」，共 ${result.selectedCount} 题。`,
        [
          { text: '取消', style: 'cancel' },
          {
            text: '打开 PDF',
            onPress: () => {
              Linking.openURL(result.pdf.uri).catch(() => Alert.alert('打开失败', '无法打开 PDF 文件，请使用「分享 PDF」。'));
            },
          },
          {
            text: '分享 PDF',
            onPress: () => {
              Sharing.shareAsync(result.pdf.uri, { mimeType: 'application/pdf' }).catch(() => Alert.alert('分享失败', '无法打开分享面板'));
            },
          },
          { text: '完成', onPress: onDone },
        ],
      );
    } catch (e) {
      Alert.alert('生成失败', e instanceof Error ? e.message : '未知错误');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>创建试卷</Text>
          <Text style={styles.subtitle}>{subjectName} · 已选 {selectedIds.length} 题</Text>

          <Text style={styles.label}>题量</Text>
          <TextInput
            style={styles.input}
            value={countText}
            onChangeText={setCountText}
            keyboardType="number-pad"
            placeholder="最多 50"
          />

          <Text style={styles.label}>排序方式</Text>
          <View style={styles.sortRow}>
            {SORT_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                style={[styles.sortBtn, sortMode === opt.value && styles.sortBtnActive]}
                onPress={() => setSortMode(opt.value)}
              >
                <Text style={[styles.sortText, sortMode === opt.value && styles.sortTextActive]}>{opt.label}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.actions}>
            <Pressable style={[styles.btn, styles.cancelBtn]} onPress={onClose} disabled={busy}>
              <Text style={styles.cancelText}>取消</Text>
            </Pressable>
            <Pressable style={[styles.btn, styles.createBtn]} onPress={handleCreate} disabled={busy}>
              <Text style={styles.createText}>{busy ? '生成中...' : '生成试卷'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: SPACING.lg },
  card: { backgroundColor: glassColors.glassStrong, borderWidth: 0.5, borderColor: glassColors.glassBorder, borderRadius: 28, padding: SPACING.lg, gap: SPACING.sm, shadowColor: glassColors.glassShadow, shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginBottom: SPACING.xs },
  label: { fontSize: 13, color: COLORS.textSecondary, marginTop: SPACING.xs },
  input: {
    borderWidth: 0.5, borderColor: glassColors.glassBorder, borderRadius: 18,
    paddingHorizontal: SPACING.sm, paddingVertical: 8, fontSize: 15, color: COLORS.text,
  },
  sortRow: { flexDirection: 'row', gap: SPACING.xs },
  sortBtn: { paddingHorizontal: SPACING.md, paddingVertical: 8, borderRadius: 18, backgroundColor: glassColors.glassLight },
  sortBtnActive: { backgroundColor: glassColors.glassStrong },
  sortText: { fontSize: 13, color: COLORS.text },
  sortTextActive: { color: COLORS.text, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACING.sm, marginTop: SPACING.md },
  btn: { paddingHorizontal: SPACING.lg, paddingVertical: 10, borderRadius: 18 },
  cancelBtn: { backgroundColor: glassColors.glassLight },
  createBtn: { backgroundColor: glassColors.glassStrong, borderWidth: 0.5, borderColor: glassColors.glassBorder },
  cancelText: { color: COLORS.text },
  createText: { color: COLORS.text, fontWeight: '600' },
});
