/**
 * server/src/__tests__/golden-report-writer.test.ts —— Phase 9.8.2 报告与快照测试。
 *
 * 覆盖：
 *   - Markdown 报告生成
 *   - 空数据报告
 *   - 报告写入
 *   - 快照写入/列表/最新读取
 *   - 无历史快照处理
 */

import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildGoldenMarkdownReport,
  writeGoldenMarkdownReport,
  writeGoldenBenchmarkSnapshot,
  listBenchmarkSnapshots,
  readLatestBenchmarkSnapshot,
} from '../vision/benchmark/goldenReportWriter';
import {
  summarizeGoldenReliability,
  evaluateGoldenCase,
} from '../vision/benchmark/goldenBenchmark';
import type { GoldenVisionCase } from '../vision/benchmark/goldenBenchmarkTypes';
import type { VisionOutput } from '../vision/types';

function makeVO(overrides: Partial<VisionOutput> = {}): VisionOutput {
  return {
    questionText: '',
    options: [],
    studentAnswer: null,
    studentWork: null,
    correctAnswer: null,
    questionType: 'other',
    formulaText: null,
    visualElements: [],
    confidence: 0.9,
    ...overrides,
  };
}

const CASE: GoldenVisionCase = {
  id: 'math-choice-test',
  imagePath: 'test-assets/vision/choice-test.jpg',
  subject: 'math',
  questionType: 'choice',
  expectsQuestionText: true,
  expectsAnswer: false,
};

function sampleMetrics() {
  const evals = [
    evaluateGoldenCase(CASE, makeVO({
      subject: 'math',
      questionType: 'choice',
      questionText: '题干',
    })),
    evaluateGoldenCase(CASE, makeVO({
      subject: 'japanese',
      questionType: 'other',
      questionText: '',
    })),
  ];
  return summarizeGoldenReliability(evals);
}

describe('Golden Report Writer', () => {
  test('buildGoldenMarkdownReport 包含所有必需章节', () => {
    const report = buildGoldenMarkdownReport(sampleMetrics(), {
      generatedAt: '2026-01-01T00:00:00.000Z',
      datasetCount: 2,
    });
    expect(report).toContain('# Vision Benchmark Result');
    expect(report).toContain('测试时间：2026-01-01T00:00:00.000Z');
    expect(report).toContain('Dataset 数量：2');
    expect(report).toContain('subject accuracy');
    expect(report).toContain('questionType accuracy');
    expect(report).toContain('questionText availability');
    expect(report).toContain('answer extraction rate');
    expect(report).toContain('分科目统计');
    expect(report).toContain('失败案例列表');
  });

  test('空数据报告可正常生成', () => {
    const empty = summarizeGoldenReliability([]);
    const report = buildGoldenMarkdownReport(empty, { datasetCount: 0 });
    expect(report).toContain('subject accuracy');
    expect(report).toContain('无失败案例');
  });

  test('writeGoldenMarkdownReport 写入文件', () => {
    const dir = mkdtempSync(join(tmpdir(), 'golden-report-'));
    const filePath = writeGoldenMarkdownReport(sampleMetrics(), { datasetCount: 2 }, dir);
    expect(existsSync(filePath)).toBe(true);
    expect(readFileSync(filePath, 'utf8')).toContain('# Vision Benchmark Result');
  });

  test('快照写入、列表与最新读取', () => {
    const dir = mkdtempSync(join(tmpdir(), 'golden-snapshot-'));
    const metrics = sampleMetrics();
    const snapshotPath = writeGoldenBenchmarkSnapshot(metrics, { datasetCount: 2 }, dir);

    const files = listBenchmarkSnapshots(dir);
    expect(files).toHaveLength(1);
    expect(files[0]).toContain('VISION_BENCHMARK_SNAPSHOT_');

    const latest = readLatestBenchmarkSnapshot(dir);
    expect(latest).not.toBeNull();
    expect(latest?.filename).toBe(files[0]);
    expect(latest?.metrics.total).toBe(2);
    expect(existsSync(snapshotPath)).toBe(true);
  });

  test('无历史快照时返回 null', () => {
    const dir = mkdtempSync(join(tmpdir(), 'golden-empty-snapshot-'));
    expect(readdirSync(dir)).toHaveLength(0);
    expect(listBenchmarkSnapshots(dir)).toEqual([]);
    expect(readLatestBenchmarkSnapshot(dir)).toBeNull();
  });
});
