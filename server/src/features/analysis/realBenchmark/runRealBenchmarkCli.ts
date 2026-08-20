/**
 * server/src/features/analysis/realBenchmark/runRealBenchmarkCli.ts —— 真实 AI 分析 Benchmark CLI（Phase 8.2/8.3）。
 *
 * 运行方式：
 *   npm run benchmark:analysis:real                        # 内置用例
 *   npm run benchmark:analysis:real -- --dataset <path>    # 使用真实错题数据集（JSON 数组）
 *   npm run benchmark:analysis:real -- --compare           # 额外运行 Prompt A/B 对比
 *
 * 真实调用 DeepSeek（API Key 只读 DEEPSEEK_API_KEY 环境变量），独立运行：
 *   - 不修改数据库 / 用户错题
 *   - 数据集校验失败 → 禁止运行（缺失必填字段即中止）
 *   - 每次运行前清空混淆矩阵与失败记录（不残留上一次数据）
 *
 * 产出：
 *   - server/REAL_AI_ANALYSIS_REPORT.md       （Phase 8.3 六段式报告）
 *   - server/ERROR_CLASSIFICATION_MATRIX.md   （混淆矩阵）
 *   - server/ANALYSIS_FAILURES.json           （失败案例记录，无隐私）
 *   - server/PROMPT_COMPARE_REPORT.md         （--compare 时，Prompt A/B 对比）
 */

import * as fs from 'fs';
import * as path from 'path';
import { DeepSeekClient } from '../../../deepseek/client';
import { runRealBenchmark } from './realBenchmarkRunner';
import { generateRealBenchmarkReport, formatRealBenchmarkReport } from './realBenchmarkReport';
import { runPromptComparison, formatPromptComparisonReport } from './promptCompare';
import { validateRealBenchmarkDataset } from './datasetValidator';
import {
  clearClassificationConfusion,
  formatClassificationMatrix,
} from '../errorClassification';
import {
  clearAnalysisFailures,
  writeAnalysisFailures,
} from '../analysisFailureLogger';
import { REAL_BENCHMARK_CASES } from './realBenchmarkCases';
import type { RealBenchmarkCase } from './realBenchmarkTypes';

function parseArgs(argv: string[]): { datasetPath?: string; compare: boolean } {
  let datasetPath: string | undefined;
  let compare = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dataset') {
      datasetPath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--dataset=')) {
      datasetPath = arg.slice('--dataset='.length);
    } else if (arg === '--compare') {
      compare = true;
    }
  }
  return { datasetPath, compare };
}

/** 读取数据集：--dataset 指定时读外部 JSON，否则用内置用例。校验失败禁止运行。 */
function loadCases(datasetPath: string | undefined): RealBenchmarkCase[] {
  let raw: unknown;
  if (datasetPath) {
    if (!fs.existsSync(datasetPath)) {
      console.error(`[RealBenchmark] 数据集文件不存在：${datasetPath}`);
      process.exit(1);
    }
    try {
      raw = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
    } catch (err) {
      console.error(`[RealBenchmark] 数据集 JSON 解析失败：${err instanceof Error ? err.message : err}`);
      process.exit(1);
    }
  } else {
    raw = REAL_BENCHMARK_CASES;
  }

  const dataset = validateRealBenchmarkDataset(raw);
  if (!dataset.valid) {
    console.error('[RealBenchmark] 数据集校验失败，禁止运行：');
    for (const e of dataset.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  return dataset.validCases;
}

async function main(): Promise<void> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    console.error('[RealBenchmark] 缺少 DEEPSEEK_API_KEY 环境变量，无法运行真实 Benchmark。');
    process.exit(1);
  }

  const { datasetPath, compare } = parseArgs(process.argv.slice(2));
  const cases = loadCases(datasetPath);

  // 每次运行从干净状态开始（不残留上一次数据）
  clearClassificationConfusion();
  clearAnalysisFailures();

  const client = new DeepSeekClient({ apiKey });
  console.log(`[RealBenchmark] 开始运行（真实调用 DeepSeek，${cases.length} 用例${datasetPath ? `，数据集 ${datasetPath}` : ''}）...`);

  const evals = await runRealBenchmark({ client, cases });
  const report = generateRealBenchmarkReport(evals);

  const serverDir = path.join(__dirname, '..', '..', '..', '..');
  const reportPath = path.join(serverDir, 'REAL_AI_ANALYSIS_REPORT.md');
  const matrixPath = path.join(serverDir, 'ERROR_CLASSIFICATION_MATRIX.md');
  const failuresPath = path.join(serverDir, 'ANALYSIS_FAILURES.json');

  fs.writeFileSync(reportPath, formatRealBenchmarkReport(report), 'utf8');
  fs.writeFileSync(matrixPath, formatClassificationMatrix(), 'utf8');
  const failureCount = writeAnalysisFailures(failuresPath);

  console.log(`[RealBenchmark] 完成：${report.metrics.total} 用例（完成 ${report.metrics.completed} / 跳过 ${report.metrics.skipped}）`);
  console.log(`[RealBenchmark] 错误类型准确率：${Math.round(report.metrics.errorTypeAccuracy * 100)}%`);
  console.log(`[RealBenchmark] Evidence 平均分：${Math.round(report.metrics.avgErrorEvidenceQuality)}/100`);
  console.log(`[RealBenchmark] 报告：${reportPath}`);
  console.log(`[RealBenchmark] 混淆矩阵：${matrixPath}`);
  console.log(`[RealBenchmark] 失败记录：${failureCount} 条 → ${failuresPath}`);

  if (compare) {
    console.log('[RealBenchmark] 运行 Prompt A/B 对比（v1 vs v2）...');
    const compareReport = await runPromptComparison({ client, cases });
    const comparePath = path.join(serverDir, 'PROMPT_COMPARE_REPORT.md');
    fs.writeFileSync(comparePath, formatPromptComparisonReport(compareReport), 'utf8');
    console.log(`[RealBenchmark] Prompt 对比：v1 胜 ${compareReport.v1Wins} / v2 胜 ${compareReport.v2Wins} / 平 ${compareReport.ties}`);
    console.log(`[RealBenchmark] Prompt 对比报告：${comparePath}`);
  }
}

main().catch((err: unknown) => {
  console.error('[RealBenchmark] 运行失败:', err instanceof Error ? err.message : err);
  process.exit(1);
});
