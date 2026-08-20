/**
 * server/src/vision/visionQuality.ts —— Vision 识别质量评分（Phase 7.5）。
 *
 * 在 Vision 输出后、DeepSeek 分析前调用，量化识别可靠性。
 * 学科无关：对所有科目统一评分，无单科分支。
 */

import type { VisionOutput } from './types';

/** 质量等级。 */
export type VisionQualityLevel = 'good' | 'warning' | 'poor';

/** 质量评分结果。 */
export interface VisionQuality {
  score: number;
  level: VisionQualityLevel;
  reasons: string[];
}

/** 分析前质量阈值：score >= 此值视为可接受，低于则标记 needsHumanReview。 */
export const QUALITY_ACCEPT_THRESHOLD = 0.6;

/**
 * 不依赖明确学生答案的主观题型（studentAnswer 为空不扣分）。
 * 这些题型本身可能没有短答案（如证明/作文/材料分析），
 * studentAnswer 缺失不代表识别质量低。
 */
const SUBJECTIVE_TYPES: readonly string[] = ['math_subjective', 'proof', 'composition', 'reading_answer'];

/** 等级阈值。 */
const GOOD_THRESHOLD = 0.8;
const WARNING_THRESHOLD = 0.5;

/**
 * 计算 Vision 识别质量评分（0-1，clamp）。
 *
 * 加分：
 *   studentAnswerConfidence >= 0.8            +0.3
 *   answerSource === 'handwriting'            +0.3
 *   questionText 完整存在                     +0.2
 *   questionType 明确                         +0.2
 * 扣分：
 *   studentAnswer 为空                        -0.2
 *   answerSource === 'unknown'                -0.3
 *   needsHumanReview === true                 -0.3
 */
export function calculateVisionQuality(vo: VisionOutput): VisionQuality {
  const reasons: string[] = [];
  let score = 0;

  // 加分项
  if (typeof vo.studentAnswerConfidence === 'number' && vo.studentAnswerConfidence >= 0.8) {
    score += 0.3;
    reasons.push('学生答案置信度高');
  }
  if (vo.answerSource === 'handwriting') {
    score += 0.3;
    reasons.push('答案来源为学生手写');
  }
  if (vo.questionText && vo.questionText.trim().length > 0) {
    score += 0.2;
    reasons.push('题干完整');
  }
  if (vo.questionType && vo.questionType !== 'other') {
    score += 0.2;
    reasons.push('题型明确');
  }

  // 扣分项
  // 主观题型（math_subjective/proof/composition/reading_answer）允许无学生答案，
  // 不因 studentAnswer 为空扣分；计算题在确认无作答（answerSource=none）时同样不扣；
  // 依赖明确答案的题型（choice/fill_blank 等）仍扣分；unknown 来源保持风险扣分。
  if (!vo.studentAnswer || vo.studentAnswer.trim().length === 0) {
    const isSubjective = SUBJECTIVE_TYPES.includes(vo.questionType);
    const isNoneCalculation = vo.questionType === 'calculation' && vo.answerSource === 'none';
    if (!isSubjective && !isNoneCalculation) {
      score -= 0.2;
      reasons.push('学生答案为空');
    }
  }
  if (vo.answerSource === 'unknown') {
    score -= 0.3;
    reasons.push('答案来源未知');
  }
  if (vo.needsHumanReview === true) {
    score -= 0.3;
    reasons.push('需要人工确认');
  }

  // clamp 0-1
  score = Math.min(1, Math.max(0, score));

  let level: VisionQualityLevel;
  if (score >= GOOD_THRESHOLD) {
    level = 'good';
  } else if (score >= WARNING_THRESHOLD) {
    level = 'warning';
  } else {
    level = 'poor';
  }

  return { score, level, reasons };
}

/** 质量是否可接受（>= 阈值）。 */
export function isVisionQualityAcceptable(quality: VisionQuality): boolean {
  return quality.score >= QUALITY_ACCEPT_THRESHOLD;
}
