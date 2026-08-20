/**
 * server/src/features/analysis/benchmark/runAnalysisBenchmarkCli.ts —— AI 分析 Benchmark CLI（Phase 8.1）。
 *
 * 运行方式：npm run benchmark:analysis
 * 评估 ANALYSIS_BENCHMARK_CASES（六科 + 错误类型覆盖），生成 AI_ANALYSIS_REPORT.md。
 * 只读规则分类评估，不调用真实 DeepSeek，不修改任何实际错题数据。
 */

import * as fs from 'fs';
import * as path from 'path';
import { ANALYSIS_BENCHMARK_CASES } from './analysisBenchmarkCases';
import { evaluateAnalysisCase } from './analysisBenchmark';
import { generateAnalysisReport, formatAnalysisReport } from './analysisBenchmarkReport';

function main(): void {
  const descriptions: Record<string, string> = {};
  const evals = ANALYSIS_BENCHMARK_CASES.map((c) => {
    descriptions[c.id] = c.description;
    return evaluateAnalysisCase(c);
  });

  const report = generateAnalysisReport(evals, descriptions);
  const body = formatAnalysisReport(report);

  const header = [
    `> 生成时间：${new Date().toISOString()}`,
    `> 生成方式：规则分类评估（未调用真实 DeepSeek，未修改任何错题数据）`,
    '',
  ].join('\n');

  const outPath = path.join(__dirname, '..', '..', '..', '..', 'AI_ANALYSIS_REPORT.md');
  fs.writeFileSync(outPath, `${header}${body}`, 'utf8');

  // 同时输出到控制台摘要
  console.log(`AI Analysis Benchmark 完成：${report.total} 用例，错误类型准确率 ${Math.round(report.metrics.errorTypeAccuracy * 100)}%`);
  console.log(`报告已写入：${outPath}`);
}

main();
