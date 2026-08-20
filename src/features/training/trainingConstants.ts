/**
 * features/training/trainingConstants.ts —— 自适应训练常量（Phase 6.6）。
 *
 * 所有可调参数集中于此，便于调优与测试。
 */

/** weakScore 权重（Phase 6.6 设计）。 */
export const WEAK_SCORE_WEIGHTS = {
  mastery: 0.5,       // (1-mastery)
  wrongFrequency: 0.2, // 错误频率
  recentWrong: 0.2,    // 近期错误
  forgettingRisk: 0.1, // 遗忘风险（长期未复习）
} as const;

/** 训练类型分界。 */
export const REVIEW_THRESHOLD = 0.4;   // mastery < 0.4 → 复习错题
export const CHALLENGE_THRESHOLD = 0.7; // mastery >= 0.7 → 挑战题
// 0.4 <= mastery < 0.7 → 相似题

/** 每个知识点推荐任务数量。 */
export const DEFAULT_TASK_COUNT = 3;

/** 每个知识点复习错题数（基础薄弱时）。 */
export const REVIEW_WRONG_COUNT = 5;

/** 每科最多推荐知识点数。 */
export const MAX_KNOWLEDGE_POINTS_PER_SUBJECT = 3;

/** 全科训练计划最多科目数。 */
export const MAX_SUBJECTS_IN_PLAN = 3;

/** 近期错误窗口（天）：lastWrongAt 在此窗口内视为"近期错误"。 */
export const RECENT_WRONG_WINDOW_DAYS = 7;

/** 遗忘风险阈值（天）：超过此天数未涉及视为"长期未复习"。 */
export const FORGETTING_RISK_DAYS = 30;
