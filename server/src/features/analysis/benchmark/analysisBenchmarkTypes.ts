/**
 * server/src/features/analysis/benchmark/analysisBenchmarkTypes.ts —— AI 分析 Benchmark 类型（Phase 8.1）。
 */

export interface AnalysisBenchmarkCase {
  id: string;
  description: string;
  subject: string;
  questionText: string;
  studentAnswer: string;
  correctAnswer?: string | null;
  expectedErrorType: string;
  expectedKnowledgePoint: string;
  /** DeepSeek 风格分析信号（可选，模拟真实 AI 分析输出，供三层分类使用）。 */
  analysis?: string;
  structuredKnowledgePoints?: Array<{ name?: string; category?: string; confidence?: number }>;
  errorPatterns?: string[];
}

export interface AnalysisEvaluation {
  caseId: string;
  subject: string;
  expectedErrorType: string;
  actualErrorType: string;
  errorTypeCorrect: boolean;
  knowledgePointMatch: boolean;
  solutionQuality: number;     // 0-1
  avoidMethodQuality: number;  // 0-1
  recommendationQuality: number; // 0-1
  errors: string[];
}

export interface AnalysisBenchmarkMetrics {
  total: number;
  errorTypeAccuracy: number;
  knowledgePointAccuracy: number;
  avgSolutionQuality: number;
  avgAvoidMethodQuality: number;
  avgRecommendationQuality: number;
}

import type { SubjectStat, ConfusionEntry } from './shared';

/** 六科分类统计（单条）与混淆矩阵条目：共享定义（见 shared.ts）。 */
export type { SubjectStat, ConfusionEntry } from './shared';

/** 高风险案例（分类错误等需人工关注的案例）。 */
export interface HighRiskCase {
  caseId: string;
  description: string;
  subject: string;
  expected: string;
  actual: string;
}

/** 完整 Benchmark 报告。 */
export interface AnalysisBenchmarkReport {
  total: number;
  metrics: AnalysisBenchmarkMetrics;
  subjectStats: SubjectStat[];
  confusionMatrix: ConfusionEntry[];
  highRiskCases: HighRiskCase[];
  suggestions: string[];
}
