/**
 * server/src/features/analysis/realBenchmark/datasetValidator.ts —— 真实数据集结构校验（Phase 8.3）。
 *
 * 校验 case 必填字段：questionText / studentAnswer / correctAnswer / subject /
 *                    expectedErrorType / expectedKnowledgePoint
 * 缺失必填字段 → 禁止运行（runner / CLI 校验失败即中止）。
 *
 * 规则：
 *   - subject 必须是六科 id（math/chinese/foreign/politics/history/geography）
 *   - expectedErrorType 必须是合法错误类型
 *   - correctAnswer 允许显式 null（表示确实无正确答案，如 UNKNOWN 用例），但 undefined/空串视为缺失
 */

import type { RealBenchmarkCase } from './realBenchmarkTypes';
import { SUBJECT_ID_TO_NAME } from './realBenchmarkCases';

export interface DatasetValidationResult {
  valid: boolean;
  errors: string[];
  validCases: RealBenchmarkCase[];
}

/** 合法错误类型（与 errorClassification.ErrorPatternType 一致）。 */
export const VALID_ERROR_TYPES = [
  'MISCONCEPTION',
  'CALCULATION_ERROR',
  'KNOWLEDGE_GAP',
  'READING_ERROR',
  'METHOD_ERROR',
  'CARELESS_ERROR',
  'UNKNOWN',
] as const;

/** 非空字符串必填字段。 */
const REQUIRED_STRING_FIELDS = ['id', 'subject', 'questionText', 'studentAnswer', 'expectedKnowledgePoint'] as const;

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

/** 校验单个 case（index 为位置，用于报错定位）。 */
export function validateRealBenchmarkCase(input: unknown, index: number): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: [`[${index}] 用例不是对象`] };
  }
  const obj = input as Record<string, unknown>;
  const label = isNonEmptyString(obj.id) ? `[${String(obj.id)}]` : `[${index}]`;

  // 非空字符串必填字段
  for (const field of REQUIRED_STRING_FIELDS) {
    if (!isNonEmptyString(obj[field])) {
      errors.push(`${label} 缺失必填字段 ${field}`);
    }
  }

  // correctAnswer：undefined 视为缺失（禁止运行）；null 允许（显式无正确答案）；空串视为缺失
  if (obj.correctAnswer === undefined) {
    errors.push(`${label} 缺失必填字段 correctAnswer`);
  } else if (typeof obj.correctAnswer === 'string' && obj.correctAnswer.trim() === '') {
    errors.push(`${label} correctAnswer 为空字符串`);
  } else if (obj.correctAnswer !== null && typeof obj.correctAnswer !== 'string') {
    errors.push(`${label} correctAnswer 类型非法（应为字符串或 null）`);
  }

  // subject：必须属于六科
  const subject = obj.subject;
  if (typeof subject === 'string' && !SUBJECT_ID_TO_NAME[subject]) {
    errors.push(`${label} subject "${subject}" 不属于六科（math/chinese/foreign/politics/history/geography）`);
  }

  // expectedErrorType：必须合法
  const expectedType = obj.expectedErrorType;
  if (typeof expectedType === 'string' && !(VALID_ERROR_TYPES as readonly string[]).includes(expectedType)) {
    errors.push(`${label} expectedErrorType "${expectedType}" 非法`);
  }

  return { valid: errors.length === 0, errors };
}

/** 校验整个数据集：非空数组 + 单条校验 + id 唯一。返回通过校验的用例（供运行）。 */
export function validateRealBenchmarkDataset(cases: unknown): DatasetValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(cases) || cases.length === 0) {
    return { valid: false, errors: ['数据集为空或不是数组'], validCases: [] };
  }

  const seen = new Set<string>();
  const validCases: RealBenchmarkCase[] = [];
  for (let i = 0; i < cases.length; i++) {
    const r = validateRealBenchmarkCase(cases[i], i);
    if (!r.valid) {
      errors.push(...r.errors);
      continue;
    }
    const c = cases[i] as RealBenchmarkCase;
    if (seen.has(c.id)) {
      errors.push(`[${c.id}] id 重复`);
      continue;
    }
    seen.add(c.id);
    validCases.push(c);
  }

  return { valid: errors.length === 0, errors, validCases };
}
