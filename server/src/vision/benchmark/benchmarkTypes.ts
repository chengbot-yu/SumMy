/**
 * server/src/vision/benchmark/benchmarkTypes.ts —— Vision Benchmark 类型（Phase 7.8）。
 *
 * 自动化评估框架：用模拟/真实样本验证 Vision 识别正确性，
 * 重点验证 Phase 7.7 的数学主观题源头优化是否有效。
 */

import type { VisionOutput } from '../types';

/** 期望题型。 */
export type ExpectedQuestionType =
  | 'choice'
  | 'fill_blank'
  | 'calculation'
  | 'proof'
  | 'graph_analysis';

/** 期望答案来源。 */
export type ExpectedAnswerSource = 'handwriting' | 'printed_choice' | 'none' | 'unknown';

/** 单个 Benchmark 用例。 */
export interface VisionBenchmarkCase {
  id: string;
  description: string;
  subject: string;
  expectedQuestionType: ExpectedQuestionType;
  expectedAnswerSource: ExpectedAnswerSource;
  expectedIsSubjective: boolean;
  input: {
    /** 真实图片路径（可选；有则调用真实 Vision Provider）。 */
    image?: string;
    /** 模拟 VisionOutput（无图片时用此评估识别后处理链路）。 */
    mockVisionOutput?: VisionOutput;
  };
}

/** 评估结果。 */
export interface EvaluationResult {
  pass: boolean;
  errors: string[];
  score: number;
}

/** 单用例运行结果。 */
export interface BenchmarkRunResult {
  caseId: string;
  description: string;
  subject: string;
  evaluation: EvaluationResult;
  actualQuestionType: string;
  actualAnswerSource?: string;
  actualIsSubjective?: boolean;
  actualNeedsHumanReview?: boolean;
  highRisk: boolean;
}

/** 分类准确率统计。 */
export interface BenchmarkCategoryStats {
  questionTypeAccuracy: number; // 0-1
  answerSourceAccuracy: number;  // 0-1
  studentAnswerContamination: number; // 污染用例数
  subjectiveDetectionAccuracy: number; // 0-1
}

/** Phase 7.9：共识准确率（单模型 vs 双模型对比）。 */
export interface ConsensusAccuracyStats {
  singleModelAccuracy: number; // 0-1（仅主模型）
  consensusAccuracy: number;   // 0-1（共识后）
  improvement: number;         // 提升量（consensus - single）
}

/** Phase 7.10：真实图片评估（单张）。 */
export interface RealVisionEvaluation {
  imageName: string;
  expected: {
    subject: string;
    questionType: string;
    isSubjective: boolean;
    answerSource: string;
  };
  actual: {
    questionType: string;
    studentAnswer: string;
    answerSource: string;
    confidence: number;
  };
  errors: string[];
  score: number;
}

/** Phase 7.10：真实图片批量指标。 */
export interface RealBenchmarkMetrics {
  total: number;
  questionTypeAccuracy: number;      // 0-1
  studentAnswerAccuracy: number;     // 0-1
  answerSourceAccuracy: number;      // 0-1
  falseChoiceRate: number;           // 0-1：实际 choice 但期望非 choice
  falseStudentAnswerPollutionRate: number; // 0-1：答案污染（期望空但实际有）
}
