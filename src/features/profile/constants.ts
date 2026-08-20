/**
 * features/profile/constants.ts —— 学习画像计算常量（Phase 6.5）。
 *
 * 所有可调参数集中于此，便于后续调优与测试。
 */

/** 掌握度算法权重（Phase 6.3 设计）。 */
export const MASTERY_WEIGHTS = {
  correctRate: 0.5,
  recentPerformance: 0.3,
  forgettingCurve: 0.2,
} as const;

/** 遗忘曲线半衰期（天）：30 天后遗忘因子降至约 0.37。 */
export const FORGETTING_HALF_LIFE_DAYS = 30;

/** 近期表现窗口：最近 N 次作答加权。 */
export const RECENT_WINDOW = 5;

/** 难度修正系数：difficultyAdjust = 1 + (0.5 - avgDifficulty) * 0.2。 */
export const DIFFICULTY_ADJUST_STRENGTH = 0.2;

/** 重复错误惩罚基数：repeatPenalty = 0.9^(wrongCount-1)。 */
export const REPEAT_PENALTY_BASE = 0.9;

/** 掌握度钳制范围。 */
export const MASTERY_MIN = 0.05;
export const MASTERY_MAX = 0.98;

/** 趋势阈值。 */
export const TREND_STRONG = 0.8;
export const TREND_MEDIUM = 0.5;

/** 薄弱知识点阈值（mastery 低于此值视为薄弱）。 */
export const WEAK_POINT_THRESHOLD = 0.5;

/** 全量错题查询上限（单科，画像计算用）。 */
export const PROFILE_FETCH_LIMIT = 10000;
