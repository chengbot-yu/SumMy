/**
 * server/src/vision/benchmark/goldenReportWriter.ts —— Phase 9.8.2 Golden Benchmark 报告与快照能力。
 *
 * 职责：
 *   - 生成统一 Markdown 报告到 docs/reports/
 *   - 保存 JSON 结果快照到 test-assets/vision/reports/
 *   - 支持历史快照读取，便于后续优化前后对比
 *
 * 不修改 Vision Provider / Prompt / normalize / quality 逻辑。
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { GoldenReliabilityMetrics } from './goldenBenchmarkTypes';

/** 报告输出目录。 */
export const DEFAULT_REPORT_DIR = join(process.cwd(), 'docs', 'reports');

/** 快照输出目录。 */
export const DEFAULT_SNAPSHOT_DIR = join(
  process.cwd(),
  'test-assets',
  'vision',
  'reports',
);

export interface GoldenReportOptions {
  generatedAt?: string;
  datasetCount?: number;
  command?: string;
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** 构建统一 Markdown 报告。 */
export function buildGoldenMarkdownReport(
  metrics: GoldenReliabilityMetrics,
  options: GoldenReportOptions = {},
): string {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const datasetCount = options.datasetCount ?? metrics.total;
  const command = options.command ?? 'npx tsx server/src/vision/benchmark/runGoldenBenchmarkCli.ts';

  const lines = [
    '# Vision Benchmark Result',
    '',
    '> 自动生成报告，用于 Golden Dataset 可靠性回归。',
    '',
    '## 基本信息',
    '',
    `- 测试时间：${generatedAt}`,
    `- Dataset 数量：${datasetCount}`,
    `- 命令：\`${command}\``,
    '',
    '## 总体指标',
    '',
    '| 指标 | 结果 |',
    '| --- | --- |',
    `| subject accuracy | ${pct(metrics.subjectAccuracy)} |`,
    `| questionType accuracy | ${pct(metrics.questionTypeAccuracy)} |`,
    `| questionText availability | ${pct(metrics.questionTextAvailability)} |`,
    `| answer extraction rate | ${pct(metrics.answerExtractionRate)} (${metrics.answerExtractionDenominator} 个期望答案用例) |`,
    '',
  ];

  if (metrics.subjectStats.length > 0) {
    lines.push('## 分科目统计', '', '| 科目 | 总数 | subject | questionType | questionText | answer |', '| --- | --- | --- | --- | --- | --- |');
    for (const s of metrics.subjectStats) {
      lines.push(
        `| ${s.subject} | ${s.total} | ${pct(s.subjectAccuracy)} | ` +
        `${pct(s.questionTypeAccuracy)} | ${pct(s.questionTextAvailability)} | ` +
        `${pct(s.answerExtractionRate)} (${s.answerExtractionDenominator}) |`,
      );
    }
    lines.push('');
  }

  const failures = metrics.evaluations.filter((e) => e.errors.length > 0);
  lines.push('## 失败案例列表', '');
  if (failures.length === 0) {
    lines.push('无失败案例。', '');
  } else {
    lines.push('| caseId | 错误 |', '| --- | --- |');
    for (const f of failures) {
      lines.push(`| ${f.caseId} | ${f.errors.join('; ')} |`);
    }
    lines.push('');
  }

  lines.push('---', '> 本报告由 Golden Benchmark 自动生成，仅供回归验证使用。');
  return lines.join('\n');
}

/** 写入 Markdown 报告，返回文件路径。 */
export function writeGoldenMarkdownReport(
  metrics: GoldenReliabilityMetrics,
  options: GoldenReportOptions = {},
  outputDir: string = DEFAULT_REPORT_DIR,
): string {
  mkdirSync(outputDir, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const filePath = join(outputDir, `VISION_BENCHMARK_RESULT_${date}.md`);
  writeFileSync(filePath, buildGoldenMarkdownReport(metrics, options), 'utf8');
  return filePath;
}

/** 写入 JSON 结果快照，返回文件路径。 */
export function writeGoldenBenchmarkSnapshot(
  metrics: GoldenReliabilityMetrics,
  options: GoldenReportOptions = {},
  snapshotDir: string = DEFAULT_SNAPSHOT_DIR,
): string {
  mkdirSync(snapshotDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = join(snapshotDir, `VISION_BENCHMARK_SNAPSHOT_${ts}.json`);
  writeFileSync(
    filePath,
    JSON.stringify(
      {
        generatedAt: options.generatedAt ?? new Date().toISOString(),
        datasetCount: options.datasetCount ?? metrics.total,
        metrics,
      },
      null,
      2,
    ),
    'utf8',
  );
  return filePath;
}

/** 列出历史快照文件（按文件名排序）。 */
export function listBenchmarkSnapshots(snapshotDir: string = DEFAULT_SNAPSHOT_DIR): string[] {
  if (!existsSync(snapshotDir)) return [];
  return readdirSync(snapshotDir)
    .filter((f) => f.startsWith('VISION_BENCHMARK_SNAPSHOT_') && f.endsWith('.json'))
    .sort();
}

/** 读取最新历史快照；无快照时返回 null。 */
export function readLatestBenchmarkSnapshot(
  snapshotDir: string = DEFAULT_SNAPSHOT_DIR,
): { filename: string; metrics: GoldenReliabilityMetrics } | null {
  const files = listBenchmarkSnapshots(snapshotDir);
  if (files.length === 0) return null;

  const filename = files[files.length - 1];
  const raw = JSON.parse(readFileSync(join(snapshotDir, filename), 'utf8')) as {
    metrics: GoldenReliabilityMetrics;
  };
  return { filename, metrics: raw.metrics };
}
