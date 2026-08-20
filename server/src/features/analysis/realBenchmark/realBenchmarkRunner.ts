/**
 * server/src/features/analysis/realBenchmark/realBenchmarkRunner.ts —— 真实 AI 分析 Benchmark 执行器（Phase 8.2/8.3）。
 *
 * 流程：case → 真实调用 DeepSeek Analysis → AnalysisOutput
 *       → errorClassification → knowledgeLink → reviewRecommendation → 评分
 *
 * 独立运行：不修改数据库、不修改用户错题、不影响生产分析流程。
 * API 失败（超时/网络/非法响应）→ 该用例 marked skipped，不计入准确率分母。
 * Phase 8.3：运行前数据集校验（缺失必填字段禁止运行）；证据质量改用 0-100 综合评分。
 */

import type { DeepSeekClient } from '../../../deepseek/client';
import { analyzeFromVisionOutput, type AnalysisOutput } from '../../../deepseek/analysis';
import { clearAnalysisCache } from '../../../deepseek/analysisCache';
import {
  classifyErrorPattern,
  recordClassificationConfusion,
  type ErrorPatternType,
} from '../errorClassification';
import { buildKnowledgeLink } from '../knowledgeLink';
import { generateReviewRecommendation } from '../../recommendation/reviewRecommendation';
import { evaluateEvidenceQuality } from '../errorEvidenceQuality';
import { logAnalysisFailure } from '../analysisFailureLogger';
import { REAL_BENCHMARK_CASES, SUBJECT_ID_TO_NAME } from './realBenchmarkCases';
import { validateRealBenchmarkDataset } from './datasetValidator';
import type { RealBenchmarkCase, RealBenchmarkEvaluation } from './realBenchmarkTypes';
import type { VisionOutput } from '../../../vision/types';

export interface RealBenchmarkRunnerOptions {
  /** DeepSeek Client（真实或测试 mock）。 */
  client: DeepSeekClient;
  /** 用例集（缺省 REAL_BENCHMARK_CASES）。 */
  cases?: RealBenchmarkCase[];
  /** 每次调用前清缓存保证真实调用（默认 true）。 */
  bypassCache?: boolean;
  /** 分类错误时写入失败日志（默认 true）。 */
  logFailures?: boolean;
}

/** 由 case 构造最小 VisionOutput（单题模式，含学生答案与正确答案）。 */
export function buildVisionOutputFromCase(c: RealBenchmarkCase): VisionOutput {
  return {
    questionText: c.questionText,
    options: [],
    studentAnswer: c.studentAnswer,
    studentWork: null,
    correctAnswer: c.correctAnswer ?? null,
    questionType: 'other',
    formulaText: null,
    visualElements: [],
    confidence: 1,
  };
}

/** 知识点匹配：期望知识点与 DeepSeek 返回的 knowledgePoints 之一互相包含。 */
export function matchKnowledgePoint(expected: string, knowledgePoints?: string[]): boolean {
  if (!knowledgePoints || knowledgePoints.length === 0) return false;
  const target = expected.trim();
  if (!target) return false;
  return knowledgePoints.some((kp) => !!kp && (kp.includes(target) || target.includes(kp)));
}

/** 解法完整度评分 0-1。 */
export function scoreSolutionCompleteness(output: AnalysisOutput): number {
  const solution = output.solution?.trim();
  if (solution && solution.length > 0) {
    if (solution.length >= 20) return 1;
    if (solution.length >= 8) return 0.7;
    return 0.5;
  }
  // 无独立 solution，但 analysis 有实质内容
  if (output.analysis && output.analysis.trim().length >= 30) return 0.5;
  return 0;
}

/** 推荐质量评分 0-1（nextTraining + suggestion + recommendationReasonDetail）。 */
export function scoreRecommendationQuality(
  output: AnalysisOutput,
  recommendation: ReturnType<typeof generateReviewRecommendation>,
): number {
  let score = 0;
  if (output.nextTraining && output.nextTraining.trim().length > 0) score += 0.5;
  if (recommendation.suggestion && recommendation.suggestion.trim().length > 0) score += 0.3;
  if (recommendation.recommendationReasonDetail && recommendation.recommendationReasonDetail.trim().length > 0) score += 0.2;
  return score;
}

/** 单 case 评估结果（纯评分，不含矩阵/失败日志副作用）。 */
export interface CaseScoredResult {
  actualErrorType: ErrorPatternType;
  errorTypeCorrect: boolean;
  actualKnowledgePoint: string | null;
  knowledgePointCorrect: boolean;
  /** 证据综合质量 0-100（evaluateEvidenceQuality）。 */
  errorEvidenceQuality: number;
  solutionCompleteness: number;
  recommendationQuality: number;
  errorConfidence: number;
  needsReview: boolean;
  errors: string[];
}

/** 对已获得的 AnalysisOutput 评分（runner 与 Prompt 对比共用，六科统一）。 */
export function evaluateCaseWithOutput(c: RealBenchmarkCase, output: AnalysisOutput): CaseScoredResult {
  const classification = classifyErrorPattern({
    subject: c.subject,
    questionText: c.questionText,
    studentAnswer: c.studentAnswer,
    correctAnswer: c.correctAnswer,
    analysis: output.analysis,
    structuredKnowledgePoints: output.structuredKnowledgePoints,
    errorPatterns: output.errorPatterns,
  });

  // 证据综合质量（0-100，<60 needsReview）
  const evidenceEval = evaluateEvidenceQuality({
    errorEvidence: output.errorEvidence,
    avoidMethod: output.avoidMethod,
    studentAnswer: c.studentAnswer,
  });

  // 知识关联 / 复习建议（流程验证）
  buildKnowledgeLink({ knowledgePoint: c.expectedKnowledgePoint, errorCount: 1, lastErrorTime: null });
  const recommendation = generateReviewRecommendation({
    knowledgePoint: c.expectedKnowledgePoint,
    mastery: 0.5,
    wrongCount: 1,
    totalAttempts: 1,
    lastWrongDaysAgo: 1,
  });

  const errorTypeCorrect = classification.type === c.expectedErrorType;
  const knowledgePointCorrect = matchKnowledgePoint(c.expectedKnowledgePoint, output.knowledgePoints);

  return {
    actualErrorType: classification.type,
    errorTypeCorrect,
    actualKnowledgePoint: output.knowledgePoints?.[0] ?? null,
    knowledgePointCorrect,
    errorEvidenceQuality: evidenceEval.score,
    solutionCompleteness: scoreSolutionCompleteness(output),
    recommendationQuality: scoreRecommendationQuality(output, recommendation),
    errorConfidence: classification.errorConfidence ?? 0,
    needsReview: evidenceEval.needsReview || classification.needsReview === true,
    errors: errorTypeCorrect ? [] : [`errorType=${classification.type}（期望 ${c.expectedErrorType}）`],
  };
}

/** 执行完整 Benchmark。返回评估列表（永不 throw；API 失败转为 skipped）。 */
export async function runRealBenchmark(options: RealBenchmarkRunnerOptions): Promise<RealBenchmarkEvaluation[]> {
  const { client } = options;
  const cases = options.cases ?? REAL_BENCHMARK_CASES;
  const bypassCache = options.bypassCache ?? true;
  const logFailures = options.logFailures ?? true;

  // Phase 8.3：数据集校验——缺失必填字段禁止运行
  const dataset = validateRealBenchmarkDataset(cases);
  if (!dataset.valid) {
    throw new Error(`INVALID_DATASET: ${dataset.errors.join('; ')}`);
  }
  const validCases = dataset.validCases;

  const evaluations: RealBenchmarkEvaluation[] = [];

  for (const c of validCases) {
    const subjectName = SUBJECT_ID_TO_NAME[c.subject] ?? c.subject;
    try {
      // 保证真实调用（不命中旧缓存）
      if (bypassCache) clearAnalysisCache();

      const result = await analyzeFromVisionOutput(client, {
        visionOutput: buildVisionOutputFromCase(c),
        subjectName,
      });
      const scored = evaluateCaseWithOutput(c, result.output);

      // 任务3（Phase 8.2）：混淆矩阵跟踪
      recordClassificationConfusion(c.expectedErrorType, scored.actualErrorType);

      // 任务2（Phase 8.2）：真实失败案例记录（只记分类失败，不含用户数据）
      if (logFailures && !scored.errorTypeCorrect) {
        logAnalysisFailure({
          caseId: c.id,
          expected: c.expectedErrorType,
          actual: scored.actualErrorType,
          errorType: scored.actualErrorType,
          confidence: scored.errorConfidence,
          timestamp: new Date().toISOString(),
        });
      }

      evaluations.push({
        caseId: c.id,
        subject: c.subject,
        skipped: false,
        expectedErrorType: c.expectedErrorType,
        actualErrorType: scored.actualErrorType,
        errorTypeCorrect: scored.errorTypeCorrect,
        expectedKnowledgePoint: c.expectedKnowledgePoint,
        actualKnowledgePoint: scored.actualKnowledgePoint,
        knowledgePointCorrect: scored.knowledgePointCorrect,
        errorEvidenceQuality: scored.errorEvidenceQuality,
        solutionCompleteness: scored.solutionCompleteness,
        recommendationQuality: scored.recommendationQuality,
        errorConfidence: scored.errorConfidence,
        needsReview: scored.needsReview,
        errors: scored.errors,
      });
    } catch (err: unknown) {
      // DeepSeekClient 抛 DeepSeekError 纯对象 {code, message}，需兼容 Error 实例与对象
      const code = err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
      const message = err instanceof Error
        ? err.message
        : (err && typeof err === 'object' && 'message' in err
            ? String((err as { message?: unknown }).message ?? '')
            : String(err));
      const skipReason = [code, message].filter(Boolean).join(': ') || 'unknown error';

      // API 失败：跳过该用例，不污染数据、不影响其他用例
      evaluations.push({
        caseId: c.id,
        subject: c.subject,
        skipped: true,
        skipReason,
        expectedErrorType: c.expectedErrorType,
        actualErrorType: 'SKIPPED',
        errorTypeCorrect: false,
        expectedKnowledgePoint: c.expectedKnowledgePoint,
        actualKnowledgePoint: null,
        knowledgePointCorrect: false,
        errorEvidenceQuality: 0,
        solutionCompleteness: 0,
        recommendationQuality: 0,
        errorConfidence: undefined,
        needsReview: true,
        errors: [`skipped: ${skipReason}`],
      });
    }
  }

  return evaluations;
}
