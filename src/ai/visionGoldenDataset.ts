/**
 * src/ai/visionGoldenDataset.ts
 * 仅用于开发测试的 Golden Dataset Loader。
 * 不进入 App 运行流程。
 */

import { readFile } from 'node:fs/promises';

export interface GoldenCase {
  id: string;
  imagePath: string;
  subject: string;
  questionType: string;
  category?: string;
  questionCount?: number;
  expectsQuestionText: boolean;
  expectsAnswer: boolean;
  notes?: string;
}

export interface GoldenDataset {
  schemaVersion?: string;
  description?: string;
  cases: GoldenCase[];
}

function assertCase(c: unknown, index: number): asserts c is GoldenCase {
  if (c === null || typeof c !== 'object' || Array.isArray(c)) {
    throw new Error(`Golden dataset cases[${index}] 必须是对象`);
  }
  const item = c as Record<string, unknown>;
  if (typeof item.id !== 'string' || item.id.trim() === '') {
    throw new Error(`Golden dataset cases[${index}] 缺少 id`);
  }
  if (typeof item.imagePath !== 'string' || item.imagePath.trim() === '') {
    throw new Error(`Golden dataset cases[${index}] 缺少 imagePath`);
  }
  if (typeof item.subject !== 'string' || item.subject.trim() === '') {
    throw new Error(`Golden dataset cases[${index}] 缺少 subject`);
  }
  if (typeof item.questionType !== 'string' || item.questionType.trim() === '') {
    throw new Error(`Golden dataset cases[${index}] 缺少 questionType`);
  }
  if (typeof item.expectsQuestionText !== 'boolean') {
    throw new Error(`Golden dataset cases[${index}] expectsQuestionText 必须是布尔值`);
  }
  if (typeof item.expectsAnswer !== 'boolean') {
    throw new Error(`Golden dataset cases[${index}] expectsAnswer 必须是布尔值`);
  }
}

export async function loadVisionGoldenDataset(filePath: string): Promise<GoldenDataset> {
  let raw: string;
  try {
    raw = await readFile(filePath, 'utf8');
  } catch {
    throw new Error(`Golden dataset 文件不存在: ${filePath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Golden dataset JSON 解析失败');
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Golden dataset 顶层必须是对象');
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.cases)) {
    throw new Error('Golden dataset 缺少 cases 数组');
  }

  const seen = new Set<string>();
  for (let i = 0; i < obj.cases.length; i++) {
    assertCase(obj.cases[i], i);
    const id = (obj.cases[i] as GoldenCase).id;
    if (seen.has(id)) {
      throw new Error(`Golden dataset 存在重复 id: ${id}`);
    }
    seen.add(id);
  }

  return parsed as GoldenDataset;
}
