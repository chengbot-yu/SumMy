/**
 * server/src/features/recommendation/reviewRecommendation.ts —— 错题复习建议（Phase 8.4）。
 *
 * 从 knowledge_profile / wrong_questions / training_attempts 生成复习建议。
 * 只读数据，不修改。六科统一。
 */

export type RecommendationPriority = 'high' | 'medium' | 'low';
export type RecommendedAction = 'similar_question' | 'review_wrong_question' | 'challenge_question';

export interface ReviewRecommendation {
  knowledgePoint: string;
  priority: RecommendationPriority;
  reason: string;
  suggestion: string;
  recommendedAction: RecommendedAction;
  /** Phase 8.1：推荐原因详情（解释为什么这样推荐）。 */
  recommendationReasonDetail?: string;
}

/** 输入：单个知识点画像 + 训练统计。 */
export interface RecommendationInput {
  knowledgePoint: string;
  mastery: number;
  wrongCount: number;
  totalAttempts: number;
  consecutiveWrong?: number;   // 连续错误次数（training_attempts 推断）
  lastWrongDaysAgo?: number;   // 最近错误距今天数
}

/** 生成单个知识点复习建议（纯函数）。 */
export function generateReviewRecommendation(input: RecommendationInput): ReviewRecommendation {
  const { knowledgePoint, mastery, wrongCount, consecutiveWrong = 0, lastWrongDaysAgo } = input;

  // 连续错误 ≥3 → high
  if (consecutiveWrong >= 3) {
    return {
      knowledgePoint,
      priority: 'high',
      reason: `该知识点连续 ${consecutiveWrong} 次错误`,
      suggestion: `重新学习「${knowledgePoint}」基础概念`,
      recommendedAction: 'review_wrong_question',
      recommendationReasonDetail: `该知识点近期连续 ${consecutiveWrong} 次错误，属于高频失分点，建议优先重新学习基础概念并复盘错题，避免错误固化。`,
    };
  }
  // mastery < 0.4 或错误 ≥3 → high
  if (mastery < 0.4 || wrongCount >= 3) {
    return {
      knowledgePoint,
      priority: 'high',
      reason: `掌握度 ${mastery.toFixed(2)}，累计错误 ${wrongCount} 次`,
      suggestion: `强化「${knowledgePoint}」基础练习`,
      recommendedAction: 'similar_question',
      recommendationReasonDetail: `掌握度仅 ${mastery.toFixed(2)}（低于 0.4）且累计错误 ${wrongCount} 次，说明基础尚未巩固，建议通过同类题强化训练提升掌握度。`,
    };
  }
  // 近期错误（7天内）→ medium
  if (lastWrongDaysAgo !== undefined && lastWrongDaysAgo <= 7) {
    return {
      knowledgePoint,
      priority: 'medium',
      reason: '近期仍出现错误',
      suggestion: `复习「${knowledgePoint}」后练习同类题`,
      recommendedAction: 'similar_question',
      recommendationReasonDetail: `最近 7 天内仍有错误（约 ${lastWrongDaysAgo} 天前），记忆尚未稳定，建议及时复习并通过同类题巩固。`,
    };
  }
  // 掌握较好 → low（保持复习）
  return {
    knowledgePoint,
    priority: 'low',
    reason: '掌握度尚可，保持低频复习',
    suggestion: `周期性回顾「${knowledgePoint}」`,
    recommendedAction: 'challenge_question',
    recommendationReasonDetail: `掌握度 ${mastery.toFixed(2)} 较好且近期无高频错误，建议保持低频回顾并用挑战题检验掌握程度。`,
  };
}

/** 批量生成（按 priority 排序：high > medium > low）。 */
export function generateReviewRecommendations(inputs: RecommendationInput[]): ReviewRecommendation[] {
  const rank: Record<RecommendationPriority, number> = { high: 0, medium: 1, low: 2 };
  return inputs
    .map(generateReviewRecommendation)
    .sort((a, b) => rank[a.priority] - rank[b.priority]);
}
