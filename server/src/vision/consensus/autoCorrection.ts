/**
 * server/src/vision/consensus/autoCorrection.ts —— Vision 自动纠错（Phase 7.9）。
 *
 * 3 条规则：
 *   规则1：math + choice + isSubjective → 修正 questionType=calculation
 *   规则2：studentAnswer 为 A/B/C/D/AA 且无 handwriting/printed_choice 证据 → 清空
 *   规则3：两个 Provider questionType 不一致 → 标记 needsHumanReview + 选高置信结果
 *
 * 纯函数，不修改入参，返回纠错记录与修正后结果。
 */

import type { VisionOutput } from '../types';
import { detectSuspiciousStudentAnswer } from '../studentAnswerGuard';
import type { AutoCorrectionRecord, ProviderResult } from './consensusTypes';

/** 规则1：math + choice + isSubjective → calculation。 */
export function correctMathSubjectiveMisclassification(vo: VisionOutput): { corrected: VisionOutput; reasons: string[] } {
  const reasons: string[] = [];
  let output = vo;
  if (output.subject === 'math' && output.questionType === 'choice' && output.isSubjective === true) {
    output = { ...output, questionType: 'calculation' };
    reasons.push('规则1：数学主观题被误判为选择题，自动修正为 calculation');
  }
  return { corrected: output, reasons };
}

/** 规则2：字母答案无 handwriting/printed_choice 证据 → 清空。 */
export function correctSuspiciousStudentAnswer(vo: VisionOutput): { corrected: VisionOutput; reasons: string[] } {
  const reasons: string[] = [];
  let output = vo;
  const hasEvidence =
    output.answerSource === 'handwriting' || output.answerSource === 'printed_choice';
  const suspicious = detectSuspiciousStudentAnswer(output.studentAnswer, !!hasEvidence);
  if (suspicious.suspicious) {
    output = {
      ...output,
      studentAnswer: '',
      answerSource: 'unknown',
      studentAnswerConfidence: 0,
      needsHumanReview: true,
    };
    reasons.push(suspicious.reason ?? '规则2：字母答案无选择证据，已清空');
  }
  return { corrected: output, reasons };
}

/** 规则3：两 Provider questionType 不一致 → 选高置信 + 标记人工确认。 */
export function resolveQuestionTypeDisagreement(
  a: ProviderResult,
  b: ProviderResult,
): { selected: ProviderResult; needsHumanReview: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (a.result.questionType === b.result.questionType) {
    return { selected: a, needsHumanReview: false, reasons };
  }
  // 数学主观题优先（规则1 的共识版）：任一方是主观题型且另一方是 choice → 选主观
  const subjectiveTypes = ['calculation', 'proof', 'graph_analysis', 'fill_blank'];
  const aSubjective = subjectiveTypes.includes(a.result.questionType);
  const bSubjective = subjectiveTypes.includes(b.result.questionType);
  if (aSubjective !== bSubjective) {
    const winner = aSubjective ? a : b;
    reasons.push(`规则3：题型不一致（${a.result.questionType} vs ${b.result.questionType}），优先主观题型 ${winner.result.questionType}`);
    return { selected: winner, needsHumanReview: true, reasons };
  }
  // 否则选置信度更高的
  const winner = a.confidence >= b.confidence ? a : b;
  reasons.push(`规则3：题型不一致，选择置信度更高的 ${winner.provider} (${winner.result.questionType})`);
  return { selected: winner, needsHumanReview: true, reasons };
}

/** 综合执行全部纠错规则。 */
export function applyAutoCorrection(vo: VisionOutput): { corrected: VisionOutput; record: AutoCorrectionRecord } {
  let output = vo;
  const reasons: string[] = [];

  const r1 = correctMathSubjectiveMisclassification(output);
  output = r1.corrected;
  reasons.push(...r1.reasons);

  const r2 = correctSuspiciousStudentAnswer(output);
  output = r2.corrected;
  reasons.push(...r2.reasons);

  return {
    corrected: output,
    record: { corrected: reasons.length > 0, reasons },
  };
}
