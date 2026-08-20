/**
 * server/src/vision/benchmark/visionBenchmark.ts —— Vision Benchmark 核心（Phase 7.8）。
 *
 * evaluateVisionResult：单用例评估（questionType/污染/answerSource/isSubjective/needsHumanReview）。
 * runBenchmark：批量运行测试集，返回逐用例结果。
 */

import { normalizeVisionOutput } from '../normalize';
import type { VisionOutput } from '../types';
import type {
  BenchmarkRunResult,
  EvaluationResult,
  VisionBenchmarkCase,
} from './benchmarkTypes';

/**
 * 评估单个 Vision 结果（含识别后处理：先 normalize 再评估，验证 Phase 7.8 保护生效）。
 */
export function evaluateVisionResult(
  expected: VisionBenchmarkCase,
  actual: VisionOutput,
): EvaluationResult {
  const errors: string[] = [];

  // 先过 normalize（验证污染检测/空壳保护实际生效）
  const normalized = normalizeVisionOutput(actual);

  // 1. questionType 正确性（选择类：choice/fill_blank/calculation/proof/graph_analysis）
  const expectedType = expected.expectedQuestionType;
  if (expectedType !== 'choice') {
    // 非选择题场景：actual 不应是 choice（数学大题防误判）
    if (normalized.questionType === 'choice') {
      errors.push(`questionType=choice（期望 ${expectedType}）——数学大题被误判为选择题`);
    } else if (normalized.questionType !== expectedType) {
      errors.push(`questionType=${normalized.questionType}（期望 ${expectedType}）`);
    }
  } else {
    // 选择题场景：必须确实是 choice
    if (normalized.questionType !== 'choice') {
      errors.push(`questionType=${normalized.questionType}（期望 choice）`);
    }
  }

  // 2. studentAnswer 污染检测（归一化后为空即视为污染被拦截）
  if (expected.expectedAnswerSource === 'unknown') {
    // 期望空答案：若 normalize 后仍有值 → 污染
    if (normalized.studentAnswer && normalized.studentAnswer.trim().length > 0) {
      errors.push(`studentAnswer="${normalized.studentAnswer}" 应为空（学生未作答）`);
    }
  }

  // 3. answerSource 正确性
  if (
    expected.expectedAnswerSource === 'handwriting' &&
    normalized.answerSource !== 'handwriting'
  ) {
    errors.push(`answerSource=${normalized.answerSource ?? '未设置'}（期望 handwriting）`);
  }

  // 4. isSubjective 正确性
  if (expected.expectedIsSubjective && normalized.isSubjective !== true) {
    // 期望主观题但未标记（宽松：questionType 非 choice 且非 short 也算通过主观意图）
    const typeLooksSubjective = !['choice', 'other'].includes(normalized.questionType);
    if (!typeLooksSubjective) {
      errors.push(`isSubjective=${normalized.isSubjective ?? false}（期望 true，且题型非主观）`);
    }
  }

  // 5. needsHumanReview 合理性：空答案场景应标记人工确认
  if (expected.expectedAnswerSource === 'unknown' && normalized.needsHumanReview !== true) {
    errors.push(`needsHumanReview=${normalized.needsHumanReview}（空答案场景应标记人工确认）`);
  }

  // score：5 个维度，每个错一项扣 0.2
  const score = Math.max(0, 1 - errors.length * 0.2);

  return { pass: errors.length === 0, errors, score };
}

/** 高风险标记：math + choice + (isSubjective 或 structureConfidence<0.7)。 */
export function isHighRisk(v: VisionOutput): boolean {
  if (v.subject !== 'math' || v.questionType !== 'choice') return false;
  if (v.isSubjective === true) return true;
  if (typeof v.structureConfidence === 'number' && v.structureConfidence < 0.7) return true;
  return false;
}

/** 批量运行 Benchmark。 */
export async function runBenchmark(cases: VisionBenchmarkCase[]): Promise<BenchmarkRunResult[]> {
  const results: BenchmarkRunResult[] = [];
  for (const c of cases) {
    const output = c.input.mockVisionOutput ?? {
      questionText: '',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'other',
      formulaText: null,
      visualElements: [],
      confidence: 0,
    };
    const evaluation = evaluateVisionResult(c, output);
    results.push({
      caseId: c.id,
      description: c.description,
      subject: c.subject,
      evaluation,
      actualQuestionType: output.questionType,
      actualAnswerSource: output.answerSource,
      actualIsSubjective: output.isSubjective,
      actualNeedsHumanReview: output.needsHumanReview,
      highRisk: isHighRisk(output),
    });
  }
  return results;
}
