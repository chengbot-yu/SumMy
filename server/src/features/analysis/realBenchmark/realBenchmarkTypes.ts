/**
 * server/src/features/analysis/realBenchmark/realBenchmarkTypes.ts —— 真实 AI 分析 Benchmark 类型（Phase 8.2）。
 */

import type { ErrorPatternType } from '../errorClassification';
import type { SubjectStat } from '../benchmark/shared';

/** 真实 Benchmark 用例（只含题目与期望，不含任何用户数据）。 */
export interface RealBenchmarkCase {
  id: string;
  subject: string;                 // 六科 id（math/chinese/foreign/politics/history/geography）
  questionText: string;
  studentAnswer: string;
  correctAnswer?: string | null;
  expectedErrorType: ErrorPatternType;
  expectedKnowledgePoint: string;
}

/** 单用例评估结果。 */
export interface RealBenchmarkEvaluation {
  caseId: string;
  subject: string;
  /** API 失败时为 true（跳过，不计入准确率分母，不污染数据）。 */
  skipped: boolean;
  skipReason?: string;
  expectedErrorType: string;
  actualErrorType: string;
  errorTypeCorrect: boolean;
  expectedKnowledgePoint: string;
  actualKnowledgePoint: string | null;
  knowledgePointCorrect: boolean;
  /** errorEvidence 综合质量 0-100（Phase 8.3 evaluateEvidenceQuality；<60 需人工复核）。 */
  errorEvidenceQuality: number;
  /** 解法完整度 0-1。 */
  solutionCompleteness: number;
  /** 推荐质量 0-1。 */
  recommendationQuality: number;
  /** 分类置信度（经证据质量调整后，可缺省）。 */
  errorConfidence: number | undefined;
  needsReview: boolean;
  errors: string[];
}

/** 汇总指标（skipped 不计入准确率分母）。 */
export interface RealBenchmarkMetrics {
  total: number;
  completed: number;
  skipped: number;
  errorTypeAccuracy: number;        // 0-1
  knowledgePointAccuracy: number;   // 0-1
  avgErrorEvidenceQuality: number;
  avgSolutionCompleteness: number;
  avgRecommendationQuality: number;
}

/** 六科分类统计（共享定义，见 ../benchmark/shared.ts；保留别名以兼容现有引用）。 */
export type RealBenchmarkSubjectStat = SubjectStat;

/** 完整报告。 */
export interface RealBenchmarkReport {
  generatedAt: string;
  metrics: RealBenchmarkMetrics;
  subjectStats: RealBenchmarkSubjectStat[];
  evaluations: RealBenchmarkEvaluation[];
}
