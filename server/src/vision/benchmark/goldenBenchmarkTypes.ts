/**
 * server/src/vision/benchmark/goldenBenchmarkTypes.ts —— Phase 9.8 Golden Dataset 类型。
 *
 * 只定义评估所需类型，不修改任何 Vision Provider / Prompt 逻辑。
 */

/** Golden 单条用例（与 test-assets/vision/golden/dataset.json 对齐）。 */
export interface GoldenVisionCase {
  id: string;
  imagePath: string;
  subject: string;
  questionType: string;
  expectsQuestionText: boolean;
  expectsAnswer: boolean;
  /** 可选分类，如 math-choice / japanese-reading，便于覆盖度规划。 */
  category?: string;
  /** 可选：图片内题目数量，必须为正整数。 */
  questionCount?: number;
  notes?: string;
}

/** Golden 数据集。 */
export interface GoldenDataset {
  schemaVersion: string;
  description?: string;
  cases: GoldenVisionCase[];
}

/** 单条 Golden 评估结果。 */
export interface GoldenCaseEvaluation {
  caseId: string;
  imagePath: string;
  expectedSubject: string;
  expectedQuestionType: string;
  expectsQuestionText: boolean;
  expectsAnswer: boolean;
  actualSubject: string | undefined;
  actualQuestionType: string;
  questionTextAvailable: boolean;
  answerExtracted: boolean;
  subjectCorrect: boolean;
  questionTypeCorrect: boolean;
  errors: string[];
}

/** 单科目 Golden 可靠性指标。 */
export interface GoldenReliabilitySubjectStat {
  subject: string;
  total: number;
  subjectAccuracy: number;
  questionTypeAccuracy: number;
  questionTextAvailability: number;
  answerExtractionRate: number;
  answerExtractionDenominator: number;
}

/** Golden 批量可靠性指标。 */
export interface GoldenReliabilityMetrics {
  total: number;
  subjectAccuracy: number;
  questionTypeAccuracy: number;
  questionTextAvailability: number;
  answerExtractionRate: number;
  answerExtractionDenominator: number;
  subjectStats: GoldenReliabilitySubjectStat[];
  evaluations: GoldenCaseEvaluation[];
}
