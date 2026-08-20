/**
 * features/training/ui/TrainingTaskCard.tsx —— 单个训练任务卡片（Phase 7.2）。
 *
 * 展示任务类型/时长/数量 + 完成状态（pending/doing/completed 切换）。
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TrainingTaskType } from '../trainingTypes';
import { TASK_TYPE_DURATION, TASK_TYPE_LABEL } from './trainingUi';
import { COLORS, SPACING } from '../../../theme/colors';

interface Props {
  taskKey: string;
  type: TrainingTaskType;
  knowledgePoint: string;
  count: number;
  status: 'pending' | 'doing' | 'completed';
  onToggle: () => void;
  onPress: () => void;
}

/** 状态 → 展示文案。 */
const STATUS_TEXT: Record<string, string> = {
  pending: '未开始',
  doing: '进行中',
  completed: '已完成',
};

export function TrainingTaskCard({ type, knowledgePoint, count, status, onToggle, onPress }: Props) {
  const label = TASK_TYPE_LABEL[type] ?? type;
  const duration = TASK_TYPE_DURATION[type] ?? 20;
  const done = status === 'completed';

  return (
    <View style={styles.row}>
      <Pressable style={[styles.checkbox, done && styles.checkboxDone]} onPress={onToggle} hitSlop={8}>
        <Text style={styles.checkText}>{done ? '✓' : ''}</Text>
      </Pressable>

      <Pressable style={styles.body} onPress={onPress}>
        <View style={styles.titleRow}>
          <Text style={[styles.taskLabel, done && styles.doneText]}>{label}</Text>
          <Text style={styles.meta}>· {duration}分钟 · {count}个</Text>
        </View>
        <Text style={styles.kp} numberOfLines={1}>{knowledgePoint}</Text>
        <Text style={[styles.status, done && styles.statusDone]}>
          {STATUS_TEXT[status] ?? '未开始'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: SPACING.sm,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxDone: { backgroundColor: COLORS.success, borderColor: COLORS.success },
  checkText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  body: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  taskLabel: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.textSecondary },
  kp: { fontSize: 13, color: COLORS.textSecondary },
  status: { fontSize: 11, color: COLORS.primary, fontWeight: '600' },
  statusDone: { color: COLORS.success },
  doneText: { color: COLORS.textSecondary, textDecorationLine: 'line-through' },
});
