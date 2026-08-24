/**
 * server/src/__tests__/golden-intake.test.ts —— Phase 9.8.5 Intake Pipeline 测试。
 *
 * 覆盖：
 *   - 新增合法 case
 *   - 缺少标注 JSON
 *   - 图片缺失
 *   - 非法分类
 *   - coverage 变化
 */

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadGoldenDataset } from '../vision/benchmark/goldenDataset';
import { loadCoveragePlan } from '../vision/benchmark/goldenCoverage';
import { checkGoldenIntake } from '../vision/benchmark/goldenIntake';

function makeIntakeDir(): string {
  return mkdtempSync(join(tmpdir(), 'golden-intake-'));
}

function writeImage(dir: string, name: string): void {
  writeFileSync(join(dir, name), Buffer.from('dummy image'), 'utf8');
}

function writeCaseJson(dir: string, name: string, caseObj: Record<string, unknown>): void {
  writeFileSync(join(dir, name), JSON.stringify(caseObj), 'utf8');
}

describe('checkGoldenIntake', () => {
  test('新增合法 case：报告 newCaseCount 且覆盖率提升', () => {
    const dir = makeIntakeDir();
    writeImage(dir, 'chinese-classical-001.jpg');
    writeCaseJson(dir, 'chinese-classical-001.json', {
      id: 'chinese-classical-001',
      imagePath: join(dir, 'chinese-classical-001.jpg'),
      subject: 'chinese',
      questionType: 'classical_chinese',
      category: 'chinese-classical',
      questionCount: 1,
      expectsQuestionText: true,
      expectsAnswer: true,
      notes: '语文文言文',
    });

    const result = checkGoldenIntake(loadGoldenDataset(), loadCoveragePlan(), dir);
    expect(result.validIntakeCases).toHaveLength(1);
    expect(result.newCaseCount).toBe(1);
    expect(result.newQuestionTypes).toContain('classical_chinese');
    expect(result.coverageDelta).toBeGreaterThan(0);
    expect(result.checks[0].valid).toBe(true);
  });

  test('缺少标注 JSON：明确报错', () => {
    const dir = makeIntakeDir();
    writeImage(dir, 'math-choice-001.jpg');

    const result = checkGoldenIntake(loadGoldenDataset(), loadCoveragePlan(), dir);
    expect(result.validIntakeCases).toHaveLength(0);
    expect(result.checks[0].errors).toContain('缺少对应标注 JSON');
    expect(result.checks[0].valid).toBe(false);
  });

  test('图片缺失：JSON 引用不存在的图片 → 校验失败', () => {
    const dir = makeIntakeDir();
    writeCaseJson(dir, 'missing-001.json', {
      id: 'missing-001',
      imagePath: join(dir, 'missing-001.jpg'),
      subject: 'math',
      questionType: 'choice',
      expectsQuestionText: true,
      expectsAnswer: false,
    });

    const result = checkGoldenIntake(loadGoldenDataset(), loadCoveragePlan(), dir);
    expect(result.validIntakeCases).toHaveLength(0);
    expect(result.checks[0].errors.some((e) => e.includes('图片不存在'))).toBe(true);
  });

  test('非法分类：subject/questionType 非法 → 校验失败', () => {
    const dir = makeIntakeDir();
    writeImage(dir, 'bad-001.jpg');
    writeCaseJson(dir, 'bad-001.json', {
      id: 'bad-001',
      imagePath: join(dir, 'bad-001.jpg'),
      subject: 'not-a-subject',
      questionType: 'not-a-type',
      expectsQuestionText: true,
      expectsAnswer: false,
    });

    const result = checkGoldenIntake(loadGoldenDataset(), loadCoveragePlan(), dir);
    expect(result.validIntakeCases).toHaveLength(0);
    expect(result.checks[0].errors.some((e) => e.includes('subject 非法'))).toBe(true);
    expect(result.checks[0].errors.some((e) => e.includes('questionType 非法'))).toBe(true);
  });

  test('coverage 变化：新增 japanese/choice 后覆盖率提升', () => {
    const dir = makeIntakeDir();
    writeImage(dir, 'jp-choice-001.jpg');
    writeCaseJson(dir, 'jp-choice-001.json', {
      id: 'jp-choice-001',
      imagePath: join(dir, 'jp-choice-001.jpg'),
      subject: 'japanese',
      questionType: 'choice',
      expectsQuestionText: true,
      expectsAnswer: true,
    });

    const dataset = loadGoldenDataset();
    const plan = loadCoveragePlan();
    const before = 5 / 11;
    const result = checkGoldenIntake(dataset, plan, dir);
    expect(result.projectedCoverage.categoryCoverageRate).toBeCloseTo(6 / 11);
    expect(result.coverageDelta).toBeCloseTo(6 / 11 - before);
    expect(result.projectedCoverage.coveredCategories).toContain('japanese/choice');
  });
});
