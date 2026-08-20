/**
 * server/src/vision/benchmark/goldenDatasetValidator.ts —— Phase 9.8.3 Golden Dataset 完整性校验。
 *
 * 检查项：
 *   - dataset 文件是否存在 / JSON 是否可解析
 *   - 图片文件是否存在
 *   - 必填字段是否完整
 *   - subject 是否合法
 *   - questionType 是否合法
 *   - questionCount 是否为正整数
 *   - case id 是否重复
 *
 * 只校验并给出明确错误，不自动修复数据。
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import type { GoldenDataset, GoldenVisionCase } from './goldenBenchmarkTypes';
import { GOLDEN_DATASET_PATH } from './goldenDataset';

/** 合法科目集合（覆盖当前项目已有与规划科目）。 */
export const ALLOWED_SUBJECTS: ReadonlySet<string> = new Set([
  'math',
  'chinese',
  'japanese',
  'english',
  'foreign',
  'politics',
  'history',
  'geography',
  'physics',
  'chemistry',
  'biology',
  'other',
]);

/** 合法题型集合（与 Vision questionType 及 Golden 规划对齐）。 */
export const ALLOWED_QUESTION_TYPES: ReadonlySet<string> = new Set([
  'choice',
  'fill_blank',
  'proof',
  'calculation',
  'graph_analysis',
  'math_subjective',
  'grammar',
  'vocabulary',
  'reading',
  'cloze',
  'listening',
  'modern_reading',
  'classical_chinese',
  'poetry',
  'composition',
  'material_analysis',
  'chronology',
  'concept_analysis',
  'concept',
  'policy_analysis',
  'map_analysis',
  'climate',
  'regional_analysis',
  'reading_answer',
  'other',
  'math',
]);

export interface GoldenDatasetValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  caseCount: number;
}

export interface GoldenDatasetValidationOptions {
  /** 图片路径解析基准目录；缺省为 process.cwd()（项目根目录）。 */
  baseDir?: string;
}

function resolveImagePath(c: GoldenVisionCase, baseDir: string): string {
  return isAbsolute(c.imagePath) ? c.imagePath : join(baseDir, c.imagePath);
}

/** 校验已加载的 Golden Dataset 对象。 */
export function validateGoldenDataset(
  dataset: GoldenDataset,
  options: GoldenDatasetValidationOptions = {},
): GoldenDatasetValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const baseDir = options.baseDir ?? process.cwd();

  if (!dataset || typeof dataset !== 'object' || !Array.isArray(dataset.cases)) {
    return {
      valid: false,
      errors: ['dataset 必须是包含 cases 数组的对象'],
      warnings,
      caseCount: 0,
    };
  }

  const cases = dataset.cases;
  if (cases.length === 0) {
    warnings.push('Golden Dataset 当前没有 case');
  }

  const ids = new Set<string>();
  cases.forEach((c, index) => {
    const label = `cases[${index}]`;

    if (!c || typeof c !== 'object') {
      errors.push(`${label} 不是有效对象`);
      return;
    }

    const caseObj = c as GoldenVisionCase;

    // 必填字符串字段
    const requiredStrings: Array<[keyof GoldenVisionCase, string]> = [
      ['id', 'id'],
      ['imagePath', 'imagePath'],
      ['subject', 'subject'],
      ['questionType', 'questionType'],
    ];
    for (const [key, name] of requiredStrings) {
      const value = caseObj[key];
      if (value === undefined || value === null) {
        errors.push(`${label}.${name} 缺失`);
      } else if (typeof value !== 'string' || value.trim().length === 0) {
        errors.push(`${label}.${name} 必须是非空字符串`);
      }
    }

    // 必填布尔字段
    if (typeof caseObj.expectsQuestionText !== 'boolean') {
      errors.push(`${label}.expectsQuestionText 必须为 boolean`);
    }
    if (typeof caseObj.expectsAnswer !== 'boolean') {
      errors.push(`${label}.expectsAnswer 必须为 boolean`);
    }

    // id 重复
    if (typeof caseObj.id === 'string' && caseObj.id.trim().length > 0) {
      if (ids.has(caseObj.id)) {
        errors.push(`${label}.id 重复: ${caseObj.id}`);
      }
      ids.add(caseObj.id);
    }

    // subject 合法
    if (typeof caseObj.subject === 'string' && !ALLOWED_SUBJECTS.has(caseObj.subject)) {
      errors.push(`${label}.subject 非法: ${caseObj.subject}`);
    }

    // questionType 合法
    if (typeof caseObj.questionType === 'string' && !ALLOWED_QUESTION_TYPES.has(caseObj.questionType)) {
      errors.push(`${label}.questionType 非法: ${caseObj.questionType}`);
    }

    // questionCount 有效
    if (caseObj.questionCount !== undefined) {
      if (!Number.isInteger(caseObj.questionCount) || caseObj.questionCount <= 0) {
        errors.push(`${label}.questionCount 必须是正整数，当前值: ${String(caseObj.questionCount)}`);
      }
    }

    // 图片存在
    if (typeof caseObj.imagePath === 'string' && caseObj.imagePath.trim().length > 0) {
      const imagePath = resolveImagePath(caseObj, baseDir);
      if (!existsSync(imagePath)) {
        errors.push(`${label}.imagePath 图片不存在: ${caseObj.imagePath}`);
      }
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    caseCount: cases.length,
  };
}

/** 校验 Golden Dataset 文件（先检查文件存在/JSON 可解析，再校验内容）。 */
export function validateGoldenDatasetFile(
  datasetPath: string = GOLDEN_DATASET_PATH,
  options: GoldenDatasetValidationOptions = {},
): GoldenDatasetValidationResult {
  if (!existsSync(datasetPath)) {
    return {
      valid: false,
      errors: [`Golden Dataset 文件不存在: ${datasetPath}`],
      warnings: [],
      caseCount: 0,
    };
  }

  let dataset: GoldenDataset;
  try {
    dataset = JSON.parse(readFileSync(datasetPath, 'utf8')) as GoldenDataset;
  } catch (err) {
    return {
      valid: false,
      errors: [`Golden Dataset JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`],
      warnings: [],
      caseCount: 0,
    };
  }

  return validateGoldenDataset(dataset, options);
}
