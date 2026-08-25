/**
 * src/ai/goldenDatasetIntake.ts
 * 仅用于开发测试的 Golden Dataset 人工采集辅助工具。
 * 不进入 App 运行流程。
 */

import { access, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { GoldenBenchmarkCase } from './visionBenchmarkValidator';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export interface GoldenDatasetIntakeReport {
  totalImages: number;
  bySubject: Record<string, number>;
  labeled: number;
  pending: number;
  missingCases: string[];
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

  const bySubject: Record<string, number> = {};
  for (const p of imagePaths) {
    const subject = p.split('/')[1] ?? 'unknown';
    bySubject[subject] = (bySubject[subject] ?? 0) + 1;
  }

  const missingCases: string[] = [];
  for (const image of caseImageSet) {
    try {
      await access(join(benchmarkDir, image));
    } catch {
      missingCases.push(image);
    }
  }

  return { totalImages: imagePaths.length, bySubject, labeled, pending, missingCases };
}

/** 扫描 images/ 并生成待人工标注的 pending dataset（expected 全部留空）。 */
export async function generatePendingDataset(benchmarkDir: string): Promise<GoldenBenchmarkCase[]> {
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
      .map((p) => `images/${p.replace(/\\/g, '/')}`)
      .sort();
  } catch {
    imagePaths = [];
  }

  const counters: Record<string, number> = {};
  return imagePaths.map((image) => {
    const subject = image.split('/')[1] ?? 'unknown';
    const count = (counters[subject] ?? 0) + 1;
    counters[subject] = count;
    return {
      id: `${subject}_${String(count).padStart(3, '0')}`,
      subject,
      type: '',
      image,
      expected: {
        questionText: '',
        options: [],
        answer: '',
        explanation: '',
        knowledgePoint: '',
      },
      metadata: {
        hasImage: false,
        imageType: 'normal',
      },
    };
  });
}
