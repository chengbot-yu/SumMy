/**
 * server/src/vision/benchmark/runGoldenBenchmarkCli.ts —— Phase 9.8 Golden Dataset 真实评估 CLI。
 *
 * 用法：npx tsx server/src/vision/benchmark/runGoldenBenchmarkCli.ts
 * 读取 test-assets/vision/golden/dataset.json → 真实调用 Vision Provider → 输出可靠性指标。
 *
 * 不修改 Vision Provider / Prompt / DeepSeek / 数据库 / UI。
 */

import dotenv from 'dotenv';

dotenv.config({ path: './server/.env' });
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createVisionProvider } from '../VisionProviderFactory';
import { normalizeVisionOutput } from '../normalize';
import type { VisionOutput } from '../types';
import { loadGoldenDataset } from './goldenDataset';
import { validateGoldenDatasetFile } from './goldenDatasetValidator';
import { evaluateGoldenCase, summarizeGoldenReliability, formatGoldenReliabilityReport } from './goldenBenchmark';
import { writeGoldenMarkdownReport, writeGoldenBenchmarkSnapshot } from './goldenReportWriter';
import type { GoldenCaseEvaluation } from './goldenBenchmarkTypes';

function emptyOutput(): VisionOutput {
  return {
    questionText: '',
    options: [],
    studentAnswer: null,
    studentWork: null,
    correctAnswer: null,
    questionType: 'other',
    formulaText: null,
    visualElements: [],
    confidence: 0,
  };
}

async function main(): Promise<void> {
  const dataset = loadGoldenDataset();
  const validation = validateGoldenDatasetFile();
  if (!validation.valid) {
    console.error('[Golden] Dataset validation failed:');
    for (const e of validation.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  for (const w of validation.warnings) {
    console.warn(`[Golden] Dataset warning: ${w}`);
  }

  const provider = createVisionProvider();
  const evaluations: GoldenCaseEvaluation[] = [];

  console.log(`[Golden] 开始评估 ${dataset.cases.length} 张真实图片...`);

  for (const c of dataset.cases) {
    const imagePath = join(process.cwd(), c.imagePath);
    console.log(`[Golden] 处理 ${c.id} (${c.imagePath}) ...`);

    try {
      const base64 = readFileSync(imagePath).toString('base64');
      const visionResult = await provider.recognize({
        imageBase64: base64,
        mimeType: 'image/jpeg',
        subjectName: '考试科目',
      });
      const normalized = normalizeVisionOutput(visionResult.output);
      evaluations.push(evaluateGoldenCase(c, normalized));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const failed = evaluateGoldenCase(c, emptyOutput());
      failed.errors.push(`识别失败: ${msg}`);
      evaluations.push(failed);
    }
  }

  const metrics = summarizeGoldenReliability(evaluations);
  console.log(formatGoldenReliabilityReport(metrics));

  const reportPath = writeGoldenMarkdownReport(metrics, {
    datasetCount: dataset.cases.length,
    command: 'npx tsx server/src/vision/benchmark/runGoldenBenchmarkCli.ts',
  });
  const snapshotPath = writeGoldenBenchmarkSnapshot(metrics, {
    datasetCount: dataset.cases.length,
  });
  console.log(`[Golden] Markdown 报告：${reportPath}`);
  console.log(`[Golden] JSON 快照：${snapshotPath}`);
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error('[Golden] 运行失败:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
