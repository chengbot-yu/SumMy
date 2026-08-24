/**
 * server/src/__tests__/golden-coverage.test.ts —— Phase 9.8.4 Golden Coverage 测试。
 *
 * 覆盖：
 *   - 当前 dataset coverage 统计
 *   - 空 dataset
 *   - 缺失类别
 *   - 完整 dataset（全部覆盖）
 *   - Markdown 报告生成
 */

import { loadGoldenDataset } from '../vision/benchmark/goldenDataset';
import {
  loadCoveragePlan,
  computeGoldenCoverage,
  buildGoldenCoverageMarkdown,
  type GoldenCoveragePlan,
} from '../vision/benchmark/goldenCoverage';
import type { GoldenDataset, GoldenVisionCase } from '../vision/benchmark/goldenBenchmarkTypes';

function makeCase(overrides: Partial<GoldenVisionCase> = {}): GoldenVisionCase {
  return {
    id: 'test-case',
    imagePath: 'test-assets/vision/choice-test.jpg',
    subject: 'math',
    questionType: 'choice',
    expectsQuestionText: true,
    expectsAnswer: false,
    ...overrides,
  };
}

function makeFullPlan(): GoldenCoveragePlan {
  return {
    schemaVersion: '1.0',
    targetCaseCount: 2,
    coverage: [
      { subject: 'math', type: 'choice', status: 'covered', caseId: 'math-choice-test' },
      { subject: 'japanese', type: 'reading', status: 'covered', caseId: 'japanese-reading-test' },
    ],
  };
}

describe('computeGoldenCoverage', () => {
  test('当前 dataset 覆盖统计正确', () => {
    const dataset = loadGoldenDataset();
    const plan = loadCoveragePlan();
    const stats = computeGoldenCoverage(dataset, plan);

    expect(stats.totalCases).toBe(13);
    expect(stats.subjectCounts).toEqual({ japanese: 6, math: 7 });
    expect(stats.questionTypeCounts.choice).toBe(1);
    expect(stats.questionTypeCounts.proof).toBe(1);
    expect(stats.questionTypeCounts.cloze).toBe(2);
    expect(stats.questionTypeCounts.reading).toBe(4);
    expect(stats.questionTypeCounts.fill_blank).toBe(5);
    expect(stats.annotationCompleteness).toBe(1);
    expect(stats.imageExistenceRate).toBe(1);
    expect(stats.categoryCoverageRate).toBeCloseTo(5 / 11);
    expect(stats.coveredCategories).toContain('math/choice');
    expect(stats.coveredCategories).toContain('math/fill_blank');
    expect(stats.missingCategories).toContain('japanese/choice');
  });

  test('空 dataset 统计为 0 且保留缺失类别', () => {
    const empty: GoldenDataset = { schemaVersion: '1.0', cases: [] };
    const plan = loadCoveragePlan();
    const stats = computeGoldenCoverage(empty, plan);

    expect(stats.totalCases).toBe(0);
    expect(stats.subjectCounts).toEqual({});
    expect(stats.annotationCompleteness).toBe(0);
    expect(stats.imageExistenceRate).toBe(0);
    expect(stats.missingCategories.length).toBeGreaterThan(0);
  });

  test('缺失类别列表来自 coverage-plan', () => {
    const dataset = loadGoldenDataset();
    const plan = loadCoveragePlan();
    const stats = computeGoldenCoverage(dataset, plan);

    expect(stats.missingCategories).toContain('japanese/choice');
    expect(stats.missingCategories).toContain('chinese/reading');
    expect(stats.missingCategories).toContain('english/choice');
    expect(stats.missingCategories).toContain('japanese/handwriting');
  });

  test('完整 dataset：类别覆盖率为 100%', () => {
    const dataset: GoldenDataset = {
      schemaVersion: '1.0',
      cases: [
        makeCase({ id: 'math-choice-test', subject: 'math', questionType: 'choice' }),
        makeCase({ id: 'japanese-reading-test', subject: 'japanese', questionType: 'cloze' }),
      ],
    };
    const stats = computeGoldenCoverage(dataset, makeFullPlan());
    expect(stats.categoryCoverageRate).toBe(1);
    expect(stats.coveredCategories).toEqual(['japanese/reading', 'math/choice']);
    expect(stats.missingCategories).toEqual([]);
  });
});

describe('buildGoldenCoverageMarkdown', () => {
  test('报告包含必需章节', () => {
    const dataset = loadGoldenDataset();
    const plan = loadCoveragePlan();
    const stats = computeGoldenCoverage(dataset, plan);
    const markdown = buildGoldenCoverageMarkdown(stats);

    expect(markdown).toContain('# Golden Dataset Coverage Report');
    expect(markdown).toContain('当前 case 数量');
    expect(markdown).toContain('目标 case 数量');
    expect(markdown).toContain('科目分布');
    expect(markdown).toContain('题型分布');
    expect(markdown).toContain('已覆盖类别');
    expect(markdown).toContain('缺失类别');
  });
});
