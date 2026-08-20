/**
 * features/planner/plannerConstants.ts —— 学习计划常量（Phase 6.7）。
 *
 * 所有可调参数集中于此，便于调优与测试。
 */

import type { TrainingPriority, TrainingTaskType } from '../training/trainingTypes';

/** 每日计划默认总时长（分钟）。 */
export const DAILY_BUDGET_MINUTES = 60;

/** 各优先级时间占比（high 50% / medium 30% / low 20%）。 */
export const PRIORITY_WEIGHTS: Record<TrainingPriority, number> = {
  high: 0.5,
  medium: 0.3,
  low: 0.2,
};

/** 训练任务 → 计划任务时长（分钟）。 */
export const TASK_DURATION: Record<TrainingTaskType, number> = {
  review_wrong_question: 20,
  similar_question: 25,
  challenge_question: 30,
};

/** 训练任务 → 计划任务描述。 */
export const TASK_DESCRIPTION: Record<TrainingTaskType, string> = {
  review_wrong_question: '重新整理错题',
  similar_question: '完成类似题训练',
  challenge_question: '挑战提高',
};

/** 周计划天数。 */
export const WEEK_PLAN_DAYS = 7;

/** 同一知识点连续安排的最大天数（周计划约束：不连续重复超过 2 天）。 */
export const MAX_CONSECUTIVE_DAYS = 2;

/** 每科每天最多任务数。 */
export const MAX_TASKS_PER_GOAL = 2;
