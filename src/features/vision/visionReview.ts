/**
 * features/vision/visionReview.ts —— 人工确认服务（Phase 7.5）。
 *
 * 未来支持用户修正：学生答案 / 题型 / 学科。
 * 当前只实现类型 + 基础 service（纯函数），不开发完整页面。
 *
 * 学科无关：editedSubject 任意字符串透传。
 */

import type { VisionReviewResult } from './visionTypes';

/** 将人工确认结果应用到 VisionOutput（纯函数，不修改入参）。 */
export function applyVisionReview(
  base: {
    studentAnswer: string | null;
    questionType: string;
    subject?: string;
    needsHumanReview?: boolean;
  },
  review: VisionReviewResult,
): {
  studentAnswer: string | null;
  questionType: string;
  subject?: string;
  needsHumanReview: boolean;
} {
  return {
    studentAnswer:
      review.editedStudentAnswer !== undefined ? review.editedStudentAnswer : base.studentAnswer,
    questionType: review.editedQuestionType ?? base.questionType,
    subject: review.editedSubject ?? base.subject,
    // 人工确认后清除待确认标记
    needsHumanReview: review.confirmed ? false : (base.needsHumanReview ?? true),
  };
}

/** 基础人工确认记录（未来可持久化，当前仅内存/日志）。 */
export function createReviewRecord(
  questionId: string,
  review: VisionReviewResult,
): { questionId: string; reviewedAt: string; result: VisionReviewResult } {
  return {
    questionId,
    reviewedAt: new Date().toISOString(),
    result: review,
  };
}
