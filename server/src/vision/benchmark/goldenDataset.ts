/**
 * server/src/vision/benchmark/goldenDataset.ts —— Phase 9.8 Golden Dataset 加载器。
 *
 * 读取 test-assets/vision/golden/dataset.json，供 Benchmark 与测试使用。
 * 不修改任何 Vision 调用逻辑。
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GoldenDataset, GoldenVisionCase } from './goldenBenchmarkTypes';

/** Golden Dataset 默认路径（相对项目根目录）。 */
export const GOLDEN_DATASET_PATH = join(
  process.cwd(),
  'test-assets',
  'vision',
  'golden',
  'dataset.json',
);

/** 从磁盘加载 Golden Dataset；缺失或格式非法时抛错。 */
export function loadGoldenDataset(path: string = GOLDEN_DATASET_PATH): GoldenDataset {
  if (!existsSync(path)) {
    throw new Error(`Golden dataset not found: ${path}`);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`Golden dataset JSON parse failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  const dataset = raw as GoldenDataset;
  if (!dataset || typeof dataset !== 'object' || !Array.isArray(dataset.cases)) {
    throw new Error('Golden dataset must be an object with a cases array');
  }

  for (const c of dataset.cases) {
    if (!isGoldenVisionCase(c)) {
      throw new Error(`Invalid golden case: ${JSON.stringify(c)}`);
    }
  }

  return dataset;
}

function isGoldenVisionCase(value: unknown): value is GoldenVisionCase {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    typeof c.imagePath === 'string' &&
    typeof c.subject === 'string' &&
    typeof c.questionType === 'string' &&
    typeof c.expectsQuestionText === 'boolean' &&
    typeof c.expectsAnswer === 'boolean'
  );
}
