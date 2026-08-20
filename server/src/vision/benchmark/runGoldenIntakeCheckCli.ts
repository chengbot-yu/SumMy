/**
 * server/src/vision/benchmark/runGoldenIntakeCheckCli.ts —— Phase 9.8.5 Intake Check CLI。
 *
 * 用法：npx tsx server/src/vision/benchmark/runGoldenIntakeCheckCli.ts
 * 扫描 test-assets/vision/golden/intake/，检查新增图片、标注 JSON、合法性与覆盖变化。
 * 只报告，不修改任何数据。
 */

import { loadGoldenDataset } from './goldenDataset';
import { loadCoveragePlan } from './goldenCoverage';
import { checkGoldenIntake, formatIntakeCheckReport } from './goldenIntake';

function main(): void {
  const dataset = loadGoldenDataset();
  const plan = loadCoveragePlan();
  const result = checkGoldenIntake(dataset, plan);
  console.log(formatIntakeCheckReport(result));
}

main();
