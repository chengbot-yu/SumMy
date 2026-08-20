/**
 * server/src/vision/consensus/visionConsensus.ts —— Vision 双 Provider 仲裁（Phase 7.9）。
 *
 * 流程：
 *   图片 → Primary Provider（Qwen）
 *      ├─ 高置信（questionType/structure/studentAnswer 均 >=0.8）→ 直接通过
 *      └─ 低置信 → Secondary Provider（Gemini）→ 比较 → 自动纠错
 *
 * 性能保护：正常只调用一次 Vision；低置信才二次；失败不阻断（用主结果兜底）。
 */

import type { VisionInput, VisionProvider, VisionResult } from '../VisionProvider';
import type { VisionOutput } from '../types';
import type { VisionConsensusResult } from './consensusTypes';
import { applyAutoCorrection, resolveQuestionTypeDisagreement } from './autoCorrection';

/** 高置信阈值。 */
export const HIGH_CONFIDENCE_THRESHOLD = 0.8;

/** Phase 7.10：动态 providerScore 权重（questionType*0.4 + structure*0.3 + studentAnswer*0.3）。 */
export const PROVIDER_SCORE_WEIGHTS = {
  questionType: 0.4,
  structure: 0.3,
  studentAnswer: 0.3,
} as const;

/**
 * 计算 Provider 综合评分（动态加权）。
 * providerScore = questionTypeConfidence*0.4 + structureConfidence*0.3 + studentAnswerConfidence*0.3
 * 缺失的置信度按 confidence 兜底；全部缺失用 vo.confidence。
 */
export function computeProviderConfidence(vo: VisionOutput): number {
  const q = typeof vo.questionTypeConfidence === 'number' ? vo.questionTypeConfidence : vo.confidence;
  const s = typeof vo.structureConfidence === 'number' ? vo.structureConfidence : vo.confidence;
  const a = typeof vo.studentAnswerConfidence === 'number' ? vo.studentAnswerConfidence : vo.confidence;
  const fallback = vo.confidence ?? 0;
  const qv = typeof q === 'number' ? q : fallback;
  const sv = typeof s === 'number' ? s : fallback;
  const av = typeof a === 'number' ? a : fallback;
  return (
    qv * PROVIDER_SCORE_WEIGHTS.questionType +
    sv * PROVIDER_SCORE_WEIGHTS.structure +
    av * PROVIDER_SCORE_WEIGHTS.studentAnswer
  );
}

/** 是否高置信（全部关键置信度 >= 阈值）。 */
export function isHighConfidence(vo: VisionOutput): boolean {
  const check = (v: number | undefined) => typeof v !== 'number' || v >= HIGH_CONFIDENCE_THRESHOLD;
  return (
    check(vo.questionTypeConfidence) &&
    check(vo.structureConfidence) &&
    check(vo.studentAnswerConfidence)
  );
}

/**
 * Phase 9：answerSource === "none"（确认无学生作答）且 confidence >= 0.9 时，
 * 不因答案一致性不足触发人工确认（无作答是正常情况，非识别问题）。
 * unknown 保持原逻辑（仍触发 review）。
 */
export function shouldSkipReviewForNone(vo: VisionOutput): boolean {
  return vo.answerSource === 'none' && typeof vo.confidence === 'number' && vo.confidence >= 0.9;
}

/**
 * 执行双 Provider 共识识别。
 * @param primary 主 Provider
 * @param secondary 副 Provider（可 null，此时只做单模型 + 自动纠错）
 * @param input 图片输入
 */
export async function runVisionConsensus(
  primary: VisionProvider,
  secondary: VisionProvider | null,
  input: VisionInput,
): Promise<VisionConsensusResult> {
  const reason: string[] = [];

  // 第一次：Primary
  let primaryResult: VisionResult;
  try {
    primaryResult = await primary.recognize(input);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // 主失败：若有副则用副，否则返回安全结果
    reason.push(`Primary ${primary.name} 失败: ${msg.slice(0, 100)}`);
    if (secondary) {
      try {
        const secondaryResult = await secondary.recognize(input);
        const corrected = applyAutoCorrection(secondaryResult.output);
        return {
          finalResult: corrected.corrected,
          providers: [{ provider: secondary.name, result: secondaryResult.output, confidence: computeProviderConfidence(secondaryResult.output) }],
          agreementScore: 0,
          needsHumanReview: true,
          reason: [...reason, '主模型失败，使用副模型结果'],
        };
      } catch (secondaryErr) {
        const sMsg = secondaryErr instanceof Error ? secondaryErr.message : String(secondaryErr);
        reason.push(`Secondary ${secondary.name} 也失败: ${sMsg.slice(0, 100)}`);
      }
    }
    return {
      finalResult: {
        questionText: '', options: [], studentAnswer: '', studentWork: null,
        correctAnswer: null, questionType: 'other', formulaText: null,
        visualElements: [], confidence: 0, answerSource: 'unknown',
        studentAnswerConfidence: 0, needsHumanReview: true,
        recognitionWarnings: ['主副模型均失败，需要人工确认'],
      },
      providers: [],
      agreementScore: 0,
      needsHumanReview: true,
      reason,
    };
  }

  const primaryConfidence = computeProviderConfidence(primaryResult.output);

  // 高置信 → 直接通过（自动纠错仍应用）
  if (isHighConfidence(primaryResult.output)) {
    const corrected = applyAutoCorrection(primaryResult.output);
    return {
      finalResult: corrected.corrected,
      providers: [{ provider: primary.name, result: primaryResult.output, confidence: primaryConfidence }],
      agreementScore: 1,
      needsHumanReview: false,
      reason: [...reason, `Primary ${primary.name} 高置信，直接通过`],
    };
  }

  // 低置信 → 第二次：Secondary
  reason.push(`Primary ${primary.name} 置信度 ${primaryConfidence.toFixed(2)} 偏低，触发副模型`);
  if (!secondary) {
    // 无副模型：应用自动纠错 + 标记人工确认
    // Phase 9：answerSource=none 且高置信时（确认无作答）不因答案一致性不足标记人工确认
    const corrected = applyAutoCorrection(primaryResult.output);
    const needsReview = shouldSkipReviewForNone(corrected.corrected)
      ? corrected.corrected.needsHumanReview === true
      : true;
    return {
      finalResult: { ...corrected.corrected, needsHumanReview: needsReview },
      providers: [{ provider: primary.name, result: primaryResult.output, confidence: primaryConfidence }],
      agreementScore: 0.5,
      needsHumanReview: needsReview,
      reason: [...reason, shouldSkipReviewForNone(corrected.corrected) ? 'answerSource=none 高置信，不做人工确认' : '无副模型可用，标记人工确认'],
    };
  }

  let secondaryResult: VisionResult;
  try {
    secondaryResult = await secondary.recognize(input);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    reason.push(`Secondary ${secondary.name} 失败: ${msg.slice(0, 100)}，使用主结果`);
    const corrected = applyAutoCorrection(primaryResult.output);
    const needsReview = shouldSkipReviewForNone(corrected.corrected)
      ? corrected.corrected.needsHumanReview === true
      : true;
    return {
      finalResult: { ...corrected.corrected, needsHumanReview: needsReview },
      providers: [{ provider: primary.name, result: primaryResult.output, confidence: primaryConfidence }],
      agreementScore: 0.3,
      needsHumanReview: needsReview,
      reason,
    };
  }

  const secondaryConfidence = computeProviderConfidence(secondaryResult.output);

  // 比较两结果
  const disagreement = resolveQuestionTypeDisagreement(
    { provider: primary.name, result: primaryResult.output, confidence: primaryConfidence },
    { provider: secondary.name, result: secondaryResult.output, confidence: secondaryConfidence },
  );

  // Phase 7.9：studentAnswer 合并 —— 选 handwriting/printed_choice 证据更充分的结果
  const a = { provider: primary.name, result: primaryResult.output, confidence: primaryConfidence };
  const b = { provider: secondary.name, result: secondaryResult.output, confidence: secondaryConfidence };
  const ansA = a.result.studentAnswer ?? '';
  const ansB = b.result.studentAnswer ?? '';
  let selectedOutput: VisionOutput = disagreement.selected.result;
  if (ansA !== ansB) {
    const sourceRank: Record<string, number> = { handwriting: 3, printed_choice: 2, unknown: 1 };
    const rankA = sourceRank[a.result.answerSource ?? 'unknown'] ?? 1;
    const rankB = sourceRank[b.result.answerSource ?? 'unknown'] ?? 1;
    const chosen = rankB > rankA ? b : a;
    if (chosen.result.studentAnswer) {
      selectedOutput = { ...selectedOutput, studentAnswer: chosen.result.studentAnswer, answerSource: chosen.result.answerSource ?? selectedOutput.answerSource };
      reason.push(`studentAnswer 不一致，选择 ${chosen.provider} 的 "${chosen.result.studentAnswer}"（来源 ${chosen.result.answerSource ?? 'unknown'}）`);
    }
  }
  const corrected = applyAutoCorrection(selectedOutput);
  // Phase 9：answerSource=none 高置信时不因答案一致性不足（disagreement）强制人工确认
  const skipNoneReview = shouldSkipReviewForNone(primaryResult.output);
  const finalResult: VisionOutput = {
    ...corrected.corrected,
    needsHumanReview: skipNoneReview
      ? corrected.corrected.needsHumanReview === true
      : disagreement.needsHumanReview || corrected.corrected.needsHumanReview === true,
  };

  // 合并 recognitionWarnings
  finalResult.recognitionWarnings = [
    ...(finalResult.recognitionWarnings ?? []),
    ...disagreement.reasons,
    ...corrected.record.reasons,
  ];

  const agreementScore =
    primaryResult.output.questionType === secondaryResult.output.questionType ? 1 : 0.5;

  return {
    finalResult,
    providers: [
      { provider: primary.name, result: primaryResult.output, confidence: primaryConfidence },
      { provider: secondary.name, result: secondaryResult.output, confidence: secondaryConfidence },
    ],
    agreementScore,
    needsHumanReview: finalResult.needsHumanReview === true,
    reason,
  };
}
