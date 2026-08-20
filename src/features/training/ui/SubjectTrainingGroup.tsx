/**
 * features/training/ui/SubjectTrainingGroup.tsx —— 单科训练卡片组（Phase 7.2）。
 *
 * 展示一个科目的知识点 + 训练任务列表（每个任务可切换完成状态）。
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SubjectTrainingPlan, TrainingTaskType } from '../trainingTypes';
import { TrainingTaskCard } from './TrainingTaskCard';
import { subjectDisplayName } from '../../../core/subjectNames';
import { PRIORITY_COLOR, PRIORITY_LABEL } from './trainingUi';
import { COLORS, SPACING } from '../../../theme/colors';

interface Props {
  subject: SubjectTrainingPlan;
  statuses: Record<string, string>;
  onToggleTask: (key: string) => void;
  onOpenTask: (taskKey: string, taskType: TrainingTaskType) => void;
}

/** 生成稳定任务标识。 */
export function taskKey(subjectId: string, taskType: string, knowledgePoint: string): string {
  return `${taskType}::${knowledgePoint}::${subjectId}`;
}

export function SubjectTrainingGroup({ subject, statuses, onToggleTask, onOpenTask }: Props) {
  const priorityColor = PRIORITY_COLOR[subject.priority] ?? COLORS.textSecondary;
  const priorityLabel = PRIORITY_LABEL[subject.priority] ?? subject.priority;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.subjectRow}>
          <Text style={styles.subjectName}>{subjectDisplayName(subject.subjectId)}</Text>
          <View style={[styles.priorityBadge, { backgroundColor: priorityColor }]}>
            <Text style={styles.priorityText}>{priorityLabel}</Text>
          </View>
        </View>
        <Text style={styles.reason} numberOfLines={2}>{subject.reason}</Text>
      </View>

      <View style={styles.tasks}>
        {subject.tasks.map((task) => {
          const key = taskKey(subject.subjectId, task.type, task.knowledgePoint);
          const status = (statuses[key] ?? 'pending') as 'pending' | 'doing' | 'completed';
          return (
            <TrainingTaskCard
              key={key}
              taskKey={key}
              type={task.type}
              knowledgePoint={task.knowledgePoint}
              count={task.count}
              status={status}
              onToggle={() => onToggleTask(key)}
              onPress={() => onOpenTask(key, task.type)}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  cardHeader: { gap: SPACING.xs },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  subjectName: { fontSize: 17, fontWeight: '700', color: COLORS.text, flexShrink: 1 },
  priorityBadge: {
    borderRadius: 10,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  priorityText: { color: '#FFF', fontSize: 11, fontWeight: '600' },
  reason: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 18 },
  tasks: { gap: SPACING.xs, marginTop: SPACING.xs },
});
