/**
 * server/src/vision/benchmark/goldenBenchmark.ts —— Phase 9.8 Golden Benchmark 评估核心。
 *
 * 新增指标：
 *   - subject accuracy
 *   - questionType accuracy
 *   - questionText availability
 *   - answer extraction rate
 *
 * 纯函数，不修改 VisionOutput / Provider / Prompt。
 */

import type { VisionOutput } from '../types';
import type {
  GoldenCaseEvaluation,
  GoldenReliabilityMetrics,
  GoldenReliabilitySubjectStat,
  GoldenVisionCase,
} from './goldenBenchmarkTypes';

/** 判断是否提取到学生答案（单题 studentAnswer 或多题 studentAnswers）。 */
export function hasExtractedAnswer(output: VisionOutput): boolean {
  const single = typeof output.studentAnswer === 'string' && output.studentAnswer.trim().length > 0;
  const multi = Array.isArray(output.studentAnswers) && output.studentAnswers.length > 0;
  return single || multi;
}

/** 单条 Golden 用例评估。 */
export function evaluateGoldenCase(
  golden: GoldenVisionCase,
  actual: VisionOutput,
): GoldenCaseEvaluation {
  const actualSubject = actual.subject;
  const actualQuestionType = actual.questionType;
  const questionTextAvailable = !!actual.questionText && actual.questionText.trim().length > 0;
  const answerExtracted = hasExtractedAnswer(actual);

  const subjectCorrect = actualSubject === golden.subject;
  const questionTypeCorrect = actualQuestionType === golden.questionType;

  const errors: string[] = [];
  if (!subjectCorrect) {
    errors.push(`subject=${actualSubject ?? '未设置'}（期望 ${golden.subject}）`);
  }
  if (!questionTypeCorrect) {
    errors.push(`questionType=${actualQuestionType}（期望 ${golden.questionType}）`);
  }
  if (golden.expectsQuestionText && !questionTextAvailable) {
    errors.push('questionText 为空');
  }
  if (golden.expectsAnswer && !answerExtracted) {
    errors.push('未提取到学生答案');
  }

  return {
    caseId: golden.id,
    imagePath: golden.imagePath,
    expectedSubject: golden.subject,
    expectedQuestionType: golden.questionType,
    expectsQuestionText: golden.expectsQuestionText,
    expectsAnswer: golden.expectsAnswer,
    actualSubject,
    actualQuestionType,
    questionTextAvailable,
    answerExtracted,
    subjectCorrect,
    questionTypeCorrect,
    errors,
  };
}

/** 汇总一组评估为单科目/整体指标（内部复用）。 */
function summarizeEvaluations(
  evaluations: GoldenCaseEvaluation[],
): Omit<GoldenReliabilityMetrics, 'subjectStats' | 'evaluations'> {
  const total = evaluations.length;

  const subjectCorrect = evaluations.filter((e) => e.subjectCorrect).length;
  const questionTypeCorrect = evaluations.filter((e) => e.questionTypeCorrect).length;
  const questionTextAvailable = evaluations.filter((e) => e.questionTextAvailable).length;

  const answerCases = evaluations.filter((e) => e.expectsAnswer);
  const answerExtracted = answerCases.filter((e) => e.answerExtracted).length;

  return {
    total,
    subjectAccuracy: total === 0 ? 0 : subjectCorrect / total,
    questionTypeAccuracy: total === 0 ? 0 : questionTypeCorrect / total,
    questionTextAvailability: total === 0 ? 0 : questionTextAvailable / total,
    answerExtractionRate: answerCases.length === 0 ? 0 : answerExtracted / answerCases.length,
    answerExtractionDenominator: answerCases.length,
  };
}

/** 按科目汇总 Golden 可靠性指标。 */
export function summarizeGoldenReliabilityBySubject(
  evaluations: GoldenCaseEvaluation[],
): GoldenReliabilitySubjectStat[] {
  const bySubject = new Map<string, GoldenCaseEvaluation[]>();
  for (const e of evaluations) {
    const list = bySubject.get(e.expectedSubject) ?? [];
    list.push(e);
    bySubject.set(e.expectedSubject, list);
  }

  const stats: GoldenReliabilitySubjectStat[] = [];
  for (const [subject, list] of bySubject) {
    const s = summarizeEvaluations(list);
    stats.push({ subject, ...s });
  }

  stats.sort((a, b) => a.subject.localeCompare(b.subject));
  return stats;
}

/** 汇总 Golden 批量指标。 */
export function summarizeGoldenReliability(
  evaluations: GoldenCaseEvaluation[],
): GoldenReliabilityMetrics {
  return {
    ...summarizeEvaluations(evaluations),
    subjectStats: summarizeGoldenReliabilityBySubject(evaluations),
    evaluations,
  };
}

/** 格式化 Golden Reliability 报告文本。 */
export function formatGoldenReliabilityReport(metrics: GoldenReliabilityMetrics): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const lines = [
    '===== Golden Vision Reliability Report =====',
    `总图片: ${metrics.total}`,
    `subject accuracy: ${pct(metrics.subjectAccuracy)}`,
    `questionType accuracy: ${pct(metrics.questionTypeAccuracy)}`,
    `questionText availability: ${pct(metrics.questionTextAvailability)}`,
    `answer extraction rate: ${pct(metrics.answerExtractionRate)} (${metrics.answerExtractionDenominator} 个期望答案用例)`,
  ];

  if (metrics.subjectStats.length > 0) {
    lines.push('', '分科目:');
    for (const s of metrics.subjectStats) {
      lines.push(
        `  ${s.subject}: total=${s.total} subject=${pct(s.subjectAccuracy)} ` +
        `questionType=${pct(s.questionTypeAccuracy)} questionText=${pct(s.questionTextAvailability)} ` +
        `answer=${pct(s.answerExtractionRate)} (${s.answerExtractionDenominator})`,
      );
    }
  }

  lines.push('', '逐条结果:');

  for (const e of metrics.evaluations) {
    lines.push(
      `  ${e.caseId}: subject=${e.subjectCorrect ? 'OK' : 'FAIL'} ` +
      `questionType=${e.questionTypeCorrect ? 'OK' : 'FAIL'} ` +
      `questionText=${e.questionTextAvailable ? 'OK' : 'EMPTY'} ` +
      `answer=${e.answerExtracted ? 'OK' : e.expectsAnswer ? 'MISSING' : 'N/A'}`,
    );
    for (const err of e.errors) {
      lines.push(`    - ${err}`);
    }
  }

  lines.push('=============================================');
  return lines.join('\n');
}
