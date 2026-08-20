/**
 * features/training/question/answerTypes.ts —— 训练答题类型定义（Phase 7.3）。
 *
 * 训练闭环：AI 出题 → 用户作答 → 记录结果 → 更新掌握度。
 * 学科无关。
 */

/** 答题状态。 */
export type AnswerPhase = 'answering' | 'submitted' | 'generating' | 'error';

/** 用户作答结果。 */
export interface AnswerSubmission {
  /** 用户选择的选项 label（选择题）或输入文本（填空/简答）。 */
  answer: string;
  /** 是否与正确答案匹配。 */
  isCorrect: boolean;
  submittedAt: string;
}
