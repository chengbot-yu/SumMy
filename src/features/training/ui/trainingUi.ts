/**
 * features/training/ui/trainingUi.ts —— 训练 UI 展示映射（Phase 7.2）。
 *
 * 任务类型 → 显示名/目标描述（保持枚举不变，仅展示层映射）。
 * 科目名称统一走 core/subjectNames.ts。
 */

import type { TrainingTaskType } from '../trainingTypes';

/** 任务类型 → 显示名。 */
export const TASK_TYPE_LABEL: Record<TrainingTaskType, string> = {
  review_wrong_question: '错题复习',
  similar_question: '类似题训练',
  challenge_question: '挑战提升',
};

/** 任务类型 → 训练目标描述（详情弹窗用）。 */
export const TASK_TYPE_GOAL: Record<TrainingTaskType, string> = {
  review_wrong_question: '重新掌握基础方法',
  similar_question: '迁移应用，巩固同类题解法',
  challenge_question: '挑战更高难度，深化理解',
};

/** 任务类型 → 建议时长（分钟，展示用）。 */
export const TASK_TYPE_DURATION: Record<TrainingTaskType, number> = {
  review_wrong_question: 20,
  similar_question: 25,
  challenge_question: 30,
};

/** 优先级 → 中文标签。 */
export const PRIORITY_LABEL: Record<string, string> = {
  high: '高优先级',
  medium: '中优先级',
  low: '低优先级',
};

/** 优先级 → 颜色。 */
export const PRIORITY_COLOR: Record<string, string> = {
  high: '#E5484D',
  medium: '#FFB224',
  low: '#30A46C',
};
