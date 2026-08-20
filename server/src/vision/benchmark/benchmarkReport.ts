/**
 * server/src/vision/benchmark/benchmarkReport.ts —— Vision Benchmark 报告（Phase 7.8）。
 *
 * 汇总运行结果，输出准确率报告（含分类统计 + HIGH RISK 标记）。
 * 只评估不修改结果。
 */

import type {
  BenchmarkCategoryStats,
  BenchmarkRunResult,
  ConsensusAccuracyStats,
} from './benchmarkTypes';

export interface VisionBenchmarkReport {
  total: number;
  passed: number;
  failed: number;
  accuracy: number; // 0-1
  categories: BenchmarkCategoryStats;
  consensusAccuracy?: ConsensusAccuracyStats;
  highRiskCases: Array<{ caseId: string; description: string }>;
  failures: Array<{ caseId: string; description: string; errors: string[] }>;
}

/** 生成 Benchmark 报告。 */
export function generateBenchmarkReport(
  results: BenchmarkRunResult[],
  options?: { singleModelAccuracy?: number },
): VisionBenchmarkReport {
  const total = results.length;
  const passed = results.filter((r) => r.evaluation.pass).length;
  const failed = total - passed;

  // questionType accuracy：非选择类用例期望非 choice 且匹配；选择类期望 choice
  const qTypeCorrect = results.filter((r) => {
    const expected = r.actualQuestionType;
    // 简化：pass 的用例已含 questionType 检查，这里按评估结果近似
    return r.evaluation.errors.every((e) => !e.startsWith('questionType'));
  }).length;

  // answerSource accuracy
  const asCorrect = results.filter((r) => {
    const expectedSource = r.actualAnswerSource;
    // 期望 handwriting 且实际 handwriting 算正确；期望 unknown 且为空答案算正确
    return r.evaluation.errors.every((e) => !e.startsWith('answerSource'));
  }).length;

  // studentAnswer 污染用例数（error 含 "应为空" 或 "污染"）
  const contamination = results.filter((r) =>
    r.evaluation.errors.some((e) => e.includes('污染') || e.includes('应为空')),
  ).length;

  // subjective detection：isSubjective 相关错误数
  const subjectiveErrors = results.filter((r) =>
    r.evaluation.errors.some((e) => e.startsWith('isSubjective')),
  ).length;
  const subjectiveCorrect = total - subjectiveErrors;

  const highRiskCases = results
    .filter((r) => r.highRisk)
    .map((r) => ({ caseId: r.caseId, description: r.description }));

  const failures = results
    .filter((r) => !r.evaluation.pass)
    .map((r) => ({ caseId: r.caseId, description: r.description, errors: r.evaluation.errors }));

  const categories: BenchmarkCategoryStats = {
    questionTypeAccuracy: total > 0 ? qTypeCorrect / total : 0,
    answerSourceAccuracy: total > 0 ? asCorrect / total : 0,
    studentAnswerContamination: contamination,
    subjectiveDetectionAccuracy: total > 0 ? subjectiveCorrect / total : 0,
  };

  // Phase 7.9：共识准确率（若提供单模型基线）
  const consensusAccuracy: ConsensusAccuracyStats | undefined =
    options?.singleModelAccuracy !== undefined
      ? {
          singleModelAccuracy: options.singleModelAccuracy,
          consensusAccuracy: total > 0 ? passed / total : 0,
          improvement: (total > 0 ? passed / total : 0) - options.singleModelAccuracy,
        }
      : undefined;

  return {
    total,
    passed,
    failed,
    accuracy: total > 0 ? passed / total : 0,
    categories,
    ...(consensusAccuracy ? { consensusAccuracy } : {}),
    highRiskCases,
    failures,
  };
}

/** 格式化报告为可读文本（CLI 输出用）。 */
export function formatBenchmarkReport(report: VisionBenchmarkReport): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const lines = [
    '===== Vision Benchmark Report =====',
    `总测试: ${report.total}`,
    `通过: ${report.passed}`,
    `失败: ${report.failed}`,
    `准确率: ${pct(report.accuracy)}`,
    '',
    '分类:',
    `  questionType accuracy: ${pct(report.categories.questionTypeAccuracy)}`,
    `  answerSource accuracy: ${pct(report.categories.answerSourceAccuracy)}`,
    `  studentAnswer contamination: ${report.categories.studentAnswerContamination} cases`,
    `  subjective detection: ${pct(report.categories.subjectiveDetectionAccuracy)}`,
  ];
  if (report.highRiskCases.length > 0) {
    lines.push('');
    lines.push(`HIGH RISK cases: ${report.highRiskCases.length}`);
    for (const h of report.highRiskCases) {
      lines.push(`  [HIGH RISK] ${h.caseId}: ${h.description}`);
    }
  }
  if (report.consensusAccuracy) {
    lines.push('');
    lines.push('共识准确率 (Phase 7.9):');
    lines.push(`  单模型: ${pct(report.consensusAccuracy.singleModelAccuracy)}`);
    lines.push(`  共识后: ${pct(report.consensusAccuracy.consensusAccuracy)}`);
    lines.push(`  提升: ${(report.consensusAccuracy.improvement * 100).toFixed(1)}%`);
  }
  if (report.failures.length > 0) {
    lines.push('');
    lines.push('失败明细:');
    for (const f of report.failures) {
      lines.push(`  ${f.caseId}: ${f.description}`);
      for (const e of f.errors) lines.push(`    - ${e}`);
    }
  }
  lines.push('================================');
  return lines.join('\n');
}
