/**
 * src/ai/goldenDatasetIntake.ts
 * 仅用于开发测试的 Golden Dataset 人工采集辅助工具。
 * 不进入 App 运行流程。
 */

import { access, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export interface GoldenDatasetIntakeReport {
  totalImages: number;
  labeled: number;
  pending: number;
  missing: string[];
}

export async function runGoldenDatasetIntake(benchmarkDir: string): Promise<GoldenDatasetIntakeReport> {
  const imagesDir = join(benchmarkDir, 'images');

  let imagePaths: string[] = [];
  try {
    const entries = await readdir(imagesDir, { recursive: true });
    imagePaths = entries
      .filter((p) => {
        const parts = p.toLowerCase().split('.');
        const ext = parts.length > 1 ? parts.pop() : '';
        return IMAGE_EXTENSIONS.has(`.${ext}`);
      })
      .map((p) => `images/${p.replace(/\\/g, '/')}`);
  } catch {
    imagePaths = [];
  }

  const datasetPath = join(benchmarkDir, 'dataset.json');
  let cases: unknown[] = [];
  try {
    const parsed = JSON.parse(await readFile(datasetPath, 'utf8'));
    if (!Array.isArray(parsed)) {
      throw new Error('dataset.json 顶层必须是数组');
    }
    cases = parsed;
  } catch {
    cases = [];
  }

  const caseImageSet = new Set<string>();
  for (const c of cases) {
    const image = (c as Record<string, unknown>)?.image;
    if (typeof image === 'string' && image.trim()) {
      caseImageSet.add(image.replace(/\\/g, '/'));
    }
  }

  const labeled = imagePaths.filter((p) => caseImageSet.has(p)).length;
  const pending = imagePaths.length - labeled;

  const missing: string[] = [];
  for (const image of caseImageSet) {
    try {
      await access(join(benchmarkDir, image));
    } catch {
      missing.push(image);
    }
  }

  return { totalImages: imagePaths.length, labeled, pending, missing };
}
