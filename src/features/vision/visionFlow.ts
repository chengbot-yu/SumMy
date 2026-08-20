/**
 * features/vision/visionFlow.ts —— Vision 分析流程状态管理（Phase 7.11）。
 *
 * 纯函数：判断是否进入人工确认 / 状态机。
 * 页面调用这些函数，不自行管理复杂流程。
 */

import type { AnalyzeResult } from '../../api/ai';

/** 分析阶段。 */
export type AnalysisStage =
  | 'idle'
  | 'vision_recognizing'   // 1. 图片识别中
  | 'review_required'      // 2. 识别结果确认
  | 'ai_analyzing'         // 3. AI 分析中
  | 'saving'               // 4. 保存错题
  | 'profile_updating'     // 5. 知识画像更新
  | 'completed'
  | 'error';

/** AnalysisContext：防止重复调用 Vision。 */
export interface AnalysisContext {
  visionCompleted: boolean;
  reviewed: boolean;
}

export function createAnalysisContext(): AnalysisContext {
  return { visionCompleted: false, reviewed: false };
}

/** 判断是否需要进入人工确认。 */
export function shouldEnterReview(result: AnalyzeResult | null): boolean {
  if (!result?.success || !result.data) return false;

  const vr = result.data.visionResult as Record<string, unknown> | undefined;
  const needsReview = vr?.needsHumanReview === true;

  const quality = (result.data as Record<string, unknown>).visionQuality as
    | { level?: string }
    | undefined;
  const poorQuality = quality?.level === 'poor';

  const warnings = (result.data as Record<string, unknown>).analysisWarnings as
    | string[]
    | undefined;
  const hasWarnings = Array.isArray(warnings) && warnings.length > 0;

  return needsReview || poorQuality || hasWarnings;
}

/** 分析完成后是否应进入 Review 分支。 */
export function shouldRunReviewFlow(result: AnalyzeResult | null): boolean {
  return shouldEnterReview(result);
}

/** 构建 VisionReviewPayload（供 VisionReviewScreen）。 */
export function buildReviewPayload(
  result: AnalyzeResult,
): {
  questionText: string;
  studentAnswer: string;
  correctAnswer: string;
  subject: string;
  questionType: string;
  answerSource: string;
  qualityLevel: string;
  qualityReasons: string[];
} {
  const vr = (result.data?.visionResult ?? {}) as Record<string, unknown>;
  const quality = (result.data as Record<string, unknown>).visionQuality as
    | { level?: string; reasons?: string[] }
    | undefined;

  return {
    questionText: typeof vr.questionText === 'string' ? vr.questionText : '',
    studentAnswer: typeof vr.studentAnswer === 'string' ? vr.studentAnswer : '',
    correctAnswer: typeof vr.correctAnswer === 'string' ? vr.correctAnswer : '',
    subject: typeof vr.subject === 'string' ? vr.subject : '',
    questionType: typeof vr.questionType === 'string' ? vr.questionType : '',
    answerSource: typeof vr.answerSource === 'string' ? vr.answerSource : 'unknown',
    qualityLevel: quality?.level ?? 'unknown',
    qualityReasons: Array.isArray(quality?.reasons) ? (quality?.reasons as string[]) : [],
  };
}

/** 从 Review 确认结果构造 reviewedVisionResult（补全 Vision 结构）。 */
export function buildReviewedVisionResult(
  original: Record<string, unknown>,
  review: {
    questionText: string;
    studentAnswer: string;
    correctAnswer: string | null;
    subject: string;
    questionType: string;
  },
): Record<string, unknown> {
  return {
    ...original,
    questionText: review.questionText,
    studentAnswer: review.studentAnswer,
    correctAnswer: review.correctAnswer,
    subject: review.subject,
    questionType: review.questionType,
    needsHumanReview: false, // 人工已确认
  };
}
