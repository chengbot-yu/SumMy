/**
 * server/src/vision/benchmark/runGoldenCoverageCli.ts —— Phase 9.8.4 Golden Coverage 报告 CLI。
 *
 * 用法：npx tsx server/src/vision/benchmark/runGoldenCoverageCli.ts
 * 读取 dataset.json + coverage-plan.json，生成 docs/PHASE9.8.4_GOLDEN_COVERAGE_REPORT.md。
 */

import { loadGoldenDataset } from './goldenDataset';
import { loadCoveragePlan, writeGoldenCoverageReport, computeGoldenCoverage, buildGoldenCoverageMarkdown } from './goldenCoverage';

async function main(): Promise<void> {
  const dataset = loadGoldenDataset();
  const plan = loadCoveragePlan();
  const stats = computeGoldenCoverage(dataset, plan);
  console.log(buildGoldenCoverageMarkdown(stats));
  const reportPath = writeGoldenCoverageReport(dataset, plan);
  console.log(`[GoldenCoverage] 报告已生成：${reportPath}`);
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error('[GoldenCoverage] 运行失败:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
