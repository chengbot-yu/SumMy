/**
 * features/vision/visionMetrics.ts —— Vision 识别指标（Phase 7.5）。
 *
 * 内存统计（不落库）：总次数/成功/超时/低置信度/人工确认。
 * 单例服务，App 生命周期内有效。
 */

import type { VisionMetrics } from './visionTypes';

const emptyMetrics = (): VisionMetrics => ({
  total: 0,
  success: 0,
  timeout: 0,
  lowConfidence: 0,
  humanReviewNeeded: 0,
});

/** 内存指标（模块级单例）。 */
let metrics: VisionMetrics = emptyMetrics();

/** 记录一次 Vision 识别结果。 */
export function recordVisionResult(entry: {
  success: boolean;
  timedOut?: boolean;
  confidence?: number;
  needsHumanReview?: boolean;
}): VisionMetrics {
  metrics.total += 1;
  if (entry.success) metrics.success += 1;
  if (entry.timedOut) metrics.timeout += 1;
  if (typeof entry.confidence === 'number' && entry.confidence < 0.6) metrics.lowConfidence += 1;
  if (entry.needsHumanReview) metrics.humanReviewNeeded += 1;
  return { ...metrics };
}

/** 读取当前指标快照。 */
export function getVisionMetrics(): VisionMetrics {
  return { ...metrics };
}

/** 重置指标（测试用）。 */
export function resetVisionMetrics(): void {
  metrics = emptyMetrics();
}
