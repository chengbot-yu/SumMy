/**
 * server/src/features/analysis/realBenchmark/realBenchmarkReport.ts —— 真实 AI 分析 Benchmark 报告（Phase 8.2/8.3）。
 *
 * Phase 8.3 增强，报告包含：
 *   1. 总体评分（5 项指标）
 *   2. 六科分类统计
 *   3. 错误类型混淆矩阵（由评估结果构建，独立于内存矩阵）
 *   4. Evidence 质量平均分（0-100）
 *   5. 低质量分析案例（Evidence < 60）
 *   6. Prompt 优化建议（基于指标与混淆矩阵推导）
 */

import type {
  RealBenchmarkEvaluation,
  RealBenchmarkMetrics,
  RealBenchmarkReport,
  RealBenchmarkSubjectStat,
} from './realBenchmarkTypes';
import type { ConfusionEntry } from '../benchmark/shared';
import { pct } from '../benchmark/shared';

/** 汇总指标（skipped 不计入准确率分母）。 */
export function summarizeRealBenchmark(evals: RealBenchmarkEvaluation[]): RealBenchmarkMetrics {
  const completed = evals.filter((e) => !e.skipped);
  const total = evals.length;
  const skipped = total - completed.length;
  const avg = (fn: (e: RealBenchmarkEvaluation) => number): number =>
    completed.length === 0 ? 0 : completed.reduce((s, e) => s + fn(e), 0) / completed.length;

  return {
    total,
    completed: completed.length,
    skipped,
    errorTypeAccuracy: completed.length === 0 ? 0 : completed.filter((e) => e.errorTypeCorrect).length / completed.length,
    knowledgePointAccuracy: completed.length === 0 ? 0 : completed.filter((e) => e.knowledgePointCorrect).length / completed.length,
    avgErrorEvidenceQuality: avg((e) => e.errorEvidenceQuality),
    avgSolutionCompleteness: avg((e) => e.solutionCompleteness),
    avgRecommendationQuality: avg((e) => e.recommendationQuality),
  };
}

/** 六科分类统计。 */
export function buildRealBenchmarkSubjectStats(evals: RealBenchmarkEvaluation[]): RealBenchmarkSubjectStat[] {
  const bySubject = new Map<string, RealBenchmarkEvaluation[]>();
  for (const e of evals) {
    if (e.skipped) continue;
    const list = bySubject.get(e.subject) ?? [];
    list.push(e);
    bySubject.set(e.subject, list);
  }
  return [...bySubject.entries()]
    .map(([subject, list]) => ({
      subject,
      total: list.length,
      correct: list.filter((e) => e.errorTypeCorrect).length,
      accuracy: list.filter((e) => e.errorTypeCorrect).length / list.length,
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

/** 由评估结果构建错误类型混淆矩阵（共享 ConfusionEntry，见 ../benchmark/shared.ts）。 */
export function buildReportConfusionMatrix(evals: RealBenchmarkEvaluation[]): ConfusionEntry[] {
  const map = new Map<string, number>();
  for (const e of evals) {
    if (e.skipped) continue;
    const key = `${e.expectedErrorType}->${e.actualErrorType}`;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([key, count]) => {
      const [expected, actual] = key.split('->');
      return { expected, actual, count };
    })
    .sort((a, b) => a.expected.localeCompare(b.expected) || a.actual.localeCompare(b.actual));
}

/** 低质量分析案例（Evidence < 60，含分类错误但证据不足的）。 */
export interface LowQualityCase {
  caseId: string;
  subject: string;
  evidenceScore: number;
  errorTypeCorrect: boolean;
}

export function buildLowQualityCases(evals: RealBenchmarkEvaluation[]): LowQualityCase[] {
  return evals
    .filter((e) => !e.skipped && e.errorEvidenceQuality < 60)
    .map((e) => ({
      caseId: e.caseId,
      subject: e.subject,
      evidenceScore: e.errorEvidenceQuality,
      errorTypeCorrect: e.errorTypeCorrect,
    }))
    .sort((a, b) => a.evidenceScore - b.evidenceScore);
}

/** Prompt 优化建议（基于指标与混淆矩阵推导，规则化、六科统一）。 */
export function derivePromptSuggestions(evals: RealBenchmarkEvaluation[], metrics: RealBenchmarkMetrics): string[] {
  const suggestions: string[] = [];
  const completed = evals.filter((e) => !e.skipped);
  if (completed.length === 0) {
    suggestions.push('无有效评估数据，无法给出建议。');
    return suggestions;
  }

  if (metrics.errorTypeAccuracy < 0.8) {
    suggestions.push('错误类型准确率偏低，建议在 Prompt 中强化"根据错误原因归类错误类型"的指令，并补充各类型判定示例。');
  } else {
    suggestions.push('错误类型准确率良好，保持现有 Prompt 结构。');
  }

  if (metrics.avgErrorEvidenceQuality < 60) {
    suggestions.push('Evidence 质量平均分偏低（<60），建议 Prompt 要求：errorEvidence 必须逐字引用学生答案/解题过程原文，location 具体到步骤，reason 说明具体原因（禁止"因为粗心"/"知识点不足"）。');
  } else if (metrics.avgErrorEvidenceQuality < 80) {
    suggestions.push('Evidence 质量中等，建议 Prompt 补充"evidence 必须与题干中的学生答案逐字对应"的示例。');
  }

  if (metrics.avgSolutionCompleteness < 0.8) {
    suggestions.push('解法完整度偏低，建议 Prompt 要求 solution 分步骤输出（第1步/第2步…），并注明每一步的依据。');
  }

  if (metrics.avgRecommendationQuality < 0.8) {
    suggestions.push('推荐质量偏低，建议 Prompt 要求 nextTraining 与 avoidMethod 给出可执行的具体操作（禁止"多练习"/"认真学习"）。');
  }

  // 混淆矩阵：最常见错配
  const matrix = buildReportConfusionMatrix(evals);
  const offDiag = matrix.filter((m) => m.expected !== m.actual).sort((a, b) => b.count - a.count);
  if (offDiag.length > 0) {
    const top = offDiag[0];
    suggestions.push(`最常见分类错配：${top.expected} 被识别为 ${top.actual}（${top.count} 例），建议检查该类型的关键词信号与判定阈值。`);
  }

  return suggestions;
}

/** 生成完整报告。 */
export function generateRealBenchmarkReport(evals: RealBenchmarkEvaluation[]): RealBenchmarkReport {
  return {
    generatedAt: new Date().toISOString(),
    metrics: summarizeRealBenchmark(evals),
    subjectStats: buildRealBenchmarkSubjectStats(evals),
    evaluations: evals,
  };
}

/** 格式化报告（Markdown）。 */
export function formatRealBenchmarkReport(report: RealBenchmarkReport): string {
  const m = report.metrics;
  const confusion = buildReportConfusionMatrix(report.evaluations);
  const lowQuality = buildLowQualityCases(report.evaluations);
  const suggestions = derivePromptSuggestions(report.evaluations, m);

  const lines = [
    '# 真实 AI 分析 Benchmark 报告（Phase 8.3）',
    '',
    `> 生成时间：${report.generatedAt}`,
    `> 生成方式：真实调用 DeepSeek Analysis（独立运行，未修改数据库/用户错题）`,
    '',
    `- 总用例：${m.total}（完成 ${m.completed} / 跳过 ${m.skipped}）`,
    '',
    '## 1. 总体评分',
    '',
    '| 指标 | 数值 |',
    '| --- | --- |',
    `| 错误类型准确率 | ${pct(m.errorTypeAccuracy)} |`,
    `| 知识点准确率 | ${pct(m.knowledgePointAccuracy)} |`,
    `| 错误证据质量（平均，0-100） | ${Math.round(m.avgErrorEvidenceQuality)}/100 |`,
    `| 解法完整度（平均） | ${pct(m.avgSolutionCompleteness)} |`,
    `| 推荐质量（平均） | ${pct(m.avgRecommendationQuality)} |`,
    '',
    '## 2. 六科分类统计',
    '',
    '| 学科 | 用例数 | 正确 | 准确率 |',
    '| --- | --- | --- | --- |',
  ];
  for (const s of report.subjectStats) {
    lines.push(`| ${s.subject} | ${s.total} | ${s.correct} | ${pct(s.accuracy)} |`);
  }

  lines.push('', '## 3. 错误类型混淆矩阵（期望 → 实际）', '', '| 期望类型 | 实际类型 | 次数 |', '| --- | --- | --- |');
  if (confusion.length === 0) {
    lines.push('（无数据）');
  } else {
    for (const e of confusion) {
      lines.push(`| ${e.expected} | ${e.actual} | ${e.count} |`);
    }
  }

  lines.push('', '## 4. Evidence 质量平均分', '', `平均分：**${Math.round(m.avgErrorEvidenceQuality)}/100**（<60 需人工复核）`);

  lines.push('', '## 5. 低质量分析案例（Evidence < 60）', '');
  if (lowQuality.length === 0) {
    lines.push('无。');
  } else {
    lines.push('| 用例 | 学科 | Evidence 分 | 分类是否正确 |', '| --- | --- | --- | --- |');
    for (const l of lowQuality) {
      lines.push(`| ${l.caseId} | ${l.subject} | ${l.evidenceScore}/100 | ${l.errorTypeCorrect ? '是' : '否'} |`);
    }
  }

  lines.push('', '## 6. Prompt 优化建议', '');
  for (const s of suggestions) {
    lines.push(`- ${s}`);
  }

  lines.push('', '## 高风险/失败案例', '');
  const failures = report.evaluations.filter((e) => e.skipped || !e.errorTypeCorrect);
  if (failures.length === 0) {
    lines.push('无。');
  } else {
    lines.push('| 用例 | 学科 | 状态 | 期望类型 | 实际类型 | 说明 |', '| --- | --- | --- | --- | --- | --- |');
    for (const f of failures) {
      lines.push(`| ${f.caseId} | ${f.subject} | ${f.skipped ? '跳过' : '分类错误'} | ${f.expectedErrorType} | ${f.actualErrorType} | ${(f.skipReason ?? f.errors[0] ?? '').slice(0, 60)} |`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
