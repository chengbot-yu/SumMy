/**
 * server/src/vision/analysisInputValidation.ts —— DeepSeek 分析前保护（Phase 7.10）。
 *
 * 进入 DeepSeek 前检查 Vision 结果风险，追加 analysisWarnings（不阻断）。
 */

import type { VisionOutput } from './types';
import { detectSuspiciousStudentAnswer } from './studentAnswerGuard';

export interface AnalysisInputValidationResult {
  warnings: string[];
  safe: boolean;
}

/**
 * 分析前校验：
 * - math + choice + isSubjective → 风险警告
 * - studentAnswer 疑似污染 → 风险警告
 * 不阻断，只标记。
 */
export function validateAnalysisInput(vo: VisionOutput): AnalysisInputValidationResult {
  const warnings: string[] = [];

  if (vo.subject === 'math' && vo.questionType === 'choice' && vo.isSubjective === true) {
    warnings.push('视觉识别存在风险：数学主观题被识别为选择题，请检查人工确认结果');
  }

  const hasEvidence =
    vo.answerSource === 'handwriting' || vo.answerSource === 'printed_choice';
  const suspicious = detectSuspiciousStudentAnswer(vo.studentAnswer, !!hasEvidence);
  if (suspicious.suspicious) {
    warnings.push('视觉识别存在风险：学生答案疑似为选项标签污染，请检查人工确认结果');
  }

  if (vo.needsHumanReview === true) {
    warnings.push('视觉识别存在风险，请检查人工确认结果');
  }

  return { warnings, safe: warnings.length === 0 };
}
