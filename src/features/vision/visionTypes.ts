/**
 * features/vision/visionTypes.ts —— Vision 质量控制类型（Phase 7.5）。
 *
 * 客户端 Vision 可靠性类型：质量评分 / 人工确认 / 指标统计。
 * 与 server 端 visionQuality.ts 对齐（客户端供未来 UI 使用）。
 */

/** 质量等级。 */
export type VisionQualityLevel = 'good' | 'warning' | 'poor';

/** 质量评分结果。 */
export interface VisionQuality {
  score: number;
  level: VisionQualityLevel;
  reasons: string[];
}

/** 人工确认结果（用户修正识别内容）。 */
export interface VisionReviewResult {
  confirmed: boolean;
  editedStudentAnswer?: string;
  editedQuestionType?: string;
  editedSubject?: string;
}

/** Vision 识别指标（内存统计，不落库）。 */
export interface VisionMetrics {
  total: number;
  success: number;
  timeout: number;
  lowConfidence: number;
  humanReviewNeeded: number;
}
