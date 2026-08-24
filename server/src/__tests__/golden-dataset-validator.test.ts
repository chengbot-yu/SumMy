/**
 * server/src/__tests__/golden-dataset-validator.test.ts —— Phase 9.8.3 Dataset 完整性校验测试。
 *
 * 覆盖：
 *   - 正常 dataset
 *   - 缺少图片
 *   - 缺少 JSON 文件
 *   - 字段错误（subject / questionType / questionCount / 缺失字段）
 *   - 空 dataset
 *   - 重复 id
 */

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadGoldenDataset } from '../vision/benchmark/goldenDataset';
import {
  validateGoldenDataset,
  validateGoldenDatasetFile,
} from '../vision/benchmark/goldenDatasetValidator';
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

function makeDataset(cases: GoldenVisionCase[]): GoldenDataset {
  return { schemaVersion: '1.0', cases };
}

describe('validateGoldenDataset', () => {
  test('正常 dataset 通过', () => {
    const result = validateGoldenDataset(loadGoldenDataset());
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.caseCount).toBe(13);
  });

  test('缺少图片时明确报错', () => {
    const dir = mkdtempSync(join(tmpdir(), 'golden-validator-'));
    const result = validateGoldenDataset(
      makeDataset([makeCase({ imagePath: 'missing.jpg' })]),
      { baseDir: dir },
    );
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('图片不存在'))).toBe(true);
  });

  test('subject 非法时明确报错', () => {
    const result = validateGoldenDataset(makeDataset([makeCase({ subject: 'unknown-subject' })]));
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('subject 非法'))).toBe(true);
  });

  test('questionType 非法时明确报错', () => {
    const result = validateGoldenDataset(makeDataset([makeCase({ questionType: 'not-a-type' })]));
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('questionType 非法'))).toBe(true);
  });

  test('questionCount 非正整数时明确报错', () => {
    const result = validateGoldenDataset(makeDataset([makeCase({ questionCount: 0 })]));
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('questionCount'))).toBe(true);
  });

  test('缺失必填字段时明确报错', () => {
    const bad = makeCase() as Partial<GoldenVisionCase>;
    delete bad.subject;
    const result = validateGoldenDataset(makeDataset([bad as GoldenVisionCase]));
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('subject 缺失'))).toBe(true);
  });

  test('空 dataset 结构合法但给出 warning', () => {
    const result = validateGoldenDataset(makeDataset([]));
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('没有 case'))).toBe(true);
  });

  test('重复 id 明确报错', () => {
    const result = validateGoldenDataset(makeDataset([
      makeCase(),
      makeCase(),
    ]));
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('id 重复'))).toBe(true);
  });
});

describe('validateGoldenDatasetFile', () => {
  test('文件不存在时返回错误', () => {
    const result = validateGoldenDatasetFile('E:/__not_exist__/golden.json');
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('文件不存在');
  });

  test('JSON 解析失败时返回错误', () => {
    const dir = mkdtempSync(join(tmpdir(), 'golden-json-'));
    const badPath = join(dir, 'bad.json');
    writeFileSync(badPath, '{broken json', 'utf8');
    const result = validateGoldenDatasetFile(badPath);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('JSON 解析失败');
  });
});
