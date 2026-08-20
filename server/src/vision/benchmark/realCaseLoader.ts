/**
 * server/src/vision/benchmark/realCaseLoader.ts —— 真实图片用例加载（Phase 7.10）。
 *
 * 从 realCases 目录树递归读取 jpg/jpeg/png + 同名 .json metadata。
 * 不修改数据库/错题数据/用户历史数据。
 */

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

export interface RealCaseMetadata {
  subject: string;
  expectedQuestionType: string;
  expectedIsSubjective: boolean;
  expectedAnswerSource: string;
  riskLevel: 'low' | 'medium' | 'high';
}

export interface RealVisionCase {
  imageName: string;
  imagePath: string;
  imageBase64: string;
  categoryDir: string; // 如 math/calculation
  metadata: RealCaseMetadata;
}

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png']);

/** 递归收集图片文件。 */
function collectImages(dir: string): string[] {
  const result: string[] = [];
  let entries: string[] = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true }).map((e) => e.name);
  } catch {
    return result;
  }
  for (const name of entries) {
    const full = join(dir, name);
    let stat: { isDirectory(): boolean } | null = null;
    try {
      stat = readdirSync(full).length >= 0 ? { isDirectory: () => true } : null;
    } catch {
      stat = null;
    }
    if (stat) {
      result.push(...collectImages(full));
    } else if (IMAGE_EXTS.has(extname(name).toLowerCase())) {
      result.push(full);
    }
  }
  return result;
}

/** 读取 metadata JSON（同名 .json；无则返回 null）。 */
function loadMetadata(imagePath: string, baseDir: string): RealCaseMetadata | null {
  const jsonPath = imagePath.replace(/\.(jpg|jpeg|png)$/i, '.json');
  if (!existsSync(jsonPath)) return null;
  try {
    const raw = JSON.parse(readFileSync(jsonPath, 'utf-8')) as Partial<RealCaseMetadata>;
    return {
      subject: raw.subject ?? 'math',
      expectedQuestionType: raw.expectedQuestionType ?? 'calculation',
      expectedIsSubjective: raw.expectedIsSubjective ?? true,
      expectedAnswerSource: raw.expectedAnswerSource ?? 'handwriting',
      riskLevel: (raw.riskLevel as RealCaseMetadata['riskLevel']) ?? 'medium',
    };
  } catch {
    return null;
  }
}

/** 加载全部真实图片用例。 */
export function loadRealVisionCases(baseDir: string = join(process.cwd(), 'server', 'src', 'vision', 'benchmark', 'realCases')): RealVisionCase[] {
  const images = collectImages(baseDir);
  const cases: RealVisionCase[] = [];
  for (const img of images) {
    const meta = loadMetadata(img, baseDir);
    if (!meta) continue; // 无 metadata 的图片跳过（避免误判）
    const rel = relative(baseDir, img);
    const categoryDir = rel.split(/[\\/]/).slice(0, -1).join('/');
    cases.push({
      imageName: rel,
      imagePath: img,
      imageBase64: readFileSync(img).toString('base64'),
      categoryDir,
      metadata: meta,
    });
  }
  return cases;
}
