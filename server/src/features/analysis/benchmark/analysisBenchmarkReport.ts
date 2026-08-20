/**
 * server/src/features/analysis/benchmark/analysisBenchmarkReport.ts —— AI 分析 Benchmark 报告（Phase 8.1）。
 *
 * 生成完整报告：总准确率 / 六科分类统计 / 错误类型混淆矩阵 / 高风险案例 / 改进建议。
 */

import {
  buildConfusionMatrix,
  buildHighRiskCases,
  buildSubjectStats,
  deriveSuggestions,
  summarizeAnalysisBenchmark,
} from './analysisBenchmark';
import type {
  AnalysisBenchmarkReport,
  AnalysisEvaluation,
} from './analysisBenchmarkTypes';
import { pct } from './shared';

/** 生成完整报告（含六科统计、混淆矩阵、高风险案例、改进建议）。 */
export function generateAnalysisReport(evals: AnalysisEvaluation[], descriptions: Record<string, string>): AnalysisBenchmarkReport {
  const metrics = summarizeAnalysisBenchmark(evals);
  const subjectStats = buildSubjectStats(evals);
  const confusionMatrix = buildConfusionMatrix(evals);
  const highRiskCases = buildHighRiskCases(evals).map((c) => ({
    ...c,
    description: descriptions[c.caseId] ?? c.caseId,
  }));
  const suggestions = deriveSuggestions(evals, metrics);
  return { total: evals.length, metrics, subjectStats, confusionMatrix, highRiskCases, suggestions };
}

/** 格式化报告（Markdown 文本）。 */
export function formatAnalysisReport(report: AnalysisBenchmarkReport): string {
  const lines = [
    '# AI 分析 Benchmark 报告（Phase 8.1）',
    '',
    `- 总用例：${report.total}`,
    '',
    '## 总体准确率',
    '',
    `| 指标 | 数值 |`,
    `| --- | --- |`,
    `| 错误类型准确率 | ${pct(report.metrics.errorTypeAccuracy)} |`,
    `| 知识点准确率 | ${pct(report.metrics.knowledgePointAccuracy)} |`,
    `| 解析质量（平均） | ${pct(report.metrics.avgSolutionQuality)} |`,
    `| 避免方法质量（平均） | ${pct(report.metrics.avgAvoidMethodQuality)} |`,
    `| 推荐质量（平均） | ${pct(report.metrics.avgRecommendationQuality)} |`,
    '',
    '## 六科分类统计',
    '',
    '| 学科 | 用例数 | 正确 | 准确率 |',
    '| --- | --- | --- | --- |',
  ];
  for (const s of report.subjectStats) {
    lines.push(`| ${s.subject} | ${s.total} | ${s.correct} | ${pct(s.accuracy)} |`);
  }

  lines.push('', '## 错误类型混淆矩阵（期望 → 实际）', '', '| 期望类型 | 实际类型 | 次数 |', '| --- | --- | --- |');
  for (const m of report.confusionMatrix) {
    lines.push(`| ${m.expected} | ${m.actual} | ${m.count} |`);
  }

  lines.push('', '## 高风险案例（需人工复核）', '');
  if (report.highRiskCases.length === 0) {
    lines.push('无。');
  } else {
    lines.push('| 案例 | 描述 | 学科 | 期望类型 | 实际类型 |', '| --- | --- | --- | --- | --- |');
    for (const h of report.highRiskCases) {
      lines.push(`| ${h.caseId} | ${h.description} | ${h.subject} | ${h.expected} | ${h.actual} |`);
    }
  }

  lines.push('', '## 改进建议', '');
  for (const s of report.suggestions) {
    lines.push(`- ${s}`);
  }
  lines.push('');
  return lines.join('\n');
}
