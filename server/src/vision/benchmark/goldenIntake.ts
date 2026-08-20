/**
 * server/src/vision/benchmark/goldenIntake.ts —— Phase 9.8.5 Golden Dataset Intake 检查。
 *
 * 职责：
 *   - 扫描 intake 目录中的新增图片与 sidecar JSON
 *   - 校验标注合法性
 *   - 模拟合并到 Golden Dataset 后输出覆盖变化
 *
 * 只报告，不修改任何数据 / 标注 / 图片。
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import type { GoldenDataset, GoldenVisionCase } from './goldenBenchmarkTypes';
import type { GoldenCoveragePlan, GoldenCoverageStats } from './goldenCoverage';
import { computeGoldenCoverage } from './goldenCoverage';
import { validateGoldenDataset } from './goldenDatasetValidator';

export const DEFAULT_INTAKE_DIR = join(
  process.cwd(),
  'test-assets',
  'vision',
  'golden',
  'intake',
);

export interface IntakeCaseCheck {
  imagePath: string;
  jsonPath: string | null;
  parsedCase?: GoldenVisionCase;
  errors: string[];
  valid: boolean;
}

export interface IntakeCheckResult {
  intakeDir: string;
  imageFiles: string[];
  checks: IntakeCaseCheck[];
  validIntakeCases: GoldenVisionCase[];
  currentCoverage: GoldenCoverageStats;
  projectedCoverage: GoldenCoverageStats;
  newCaseCount: number;
  newSubjects: string[];
  newQuestionTypes: string[];
  coverageDelta: number;
}

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png']);

function listIntakeImages(intakeDir: string): string[] {
  if (!existsSync(intakeDir)) return [];
  return readdirSync(intakeDir)
    .filter((f) => IMAGE_EXTS.has(extname(f).toLowerCase()))
    .sort();
}

function listIntakeJsonFiles(intakeDir: string): string[] {
  if (!existsSync(intakeDir)) return [];
  return readdirSync(intakeDir)
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .sort();
}

function parseIntakeCase(jsonPath: string): GoldenVisionCase {
  const raw = JSON.parse(readFileSync(jsonPath, 'utf8')) as GoldenVisionCase;
  return raw;
}

/** 扫描并检查 intake 目录。 */
export function checkGoldenIntake(
  dataset: GoldenDataset,
  plan: GoldenCoveragePlan,
  intakeDir: string = DEFAULT_INTAKE_DIR,
): IntakeCheckResult {
  const imageFiles = listIntakeImages(intakeDir);
  const checks: IntakeCaseCheck[] = [];

  for (const imageFile of imageFiles) {
    const base = basename(imageFile, extname(imageFile));
    const jsonPath = join(intakeDir, `${base}.json`);
    const imagePath = join(intakeDir, imageFile);
    const check: IntakeCaseCheck = {
      imagePath,
      jsonPath: existsSync(jsonPath) ? jsonPath : null,
      errors: [],
      valid: false,
    };

    if (!check.jsonPath) {
      check.errors.push('缺少对应标注 JSON');
      checks.push(check);
      continue;
    }

    try {
      const parsed = parseIntakeCase(check.jsonPath);
      const validation = validateGoldenDataset(
        { schemaVersion: '1.0', cases: [parsed] },
        { baseDir: process.cwd() },
      );
      check.parsedCase = parsed;
      if (!validation.valid) {
        check.errors.push(...validation.errors);
      } else {
        check.valid = true;
      }
    } catch (err) {
      check.errors.push(`JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`);
    }

    checks.push(check);
  }

  // 只有 JSON、没有对应图片的 intake 文件也要检查
  const jsonFiles = listIntakeJsonFiles(intakeDir);
  for (const jsonFile of jsonFiles) {
    const base = basename(jsonFile, extname(jsonFile));
    const imagePath = join(intakeDir, `${base}.jpg`);
    const jsonPath = join(intakeDir, jsonFile);
    if (imageFiles.some((f) => basename(f, extname(f)) === base)) continue;

    const check: IntakeCaseCheck = {
      imagePath,
      jsonPath,
      errors: [],
      valid: false,
    };

    try {
      const parsed = parseIntakeCase(jsonPath);
      check.parsedCase = parsed;
      const validation = validateGoldenDataset(
        { schemaVersion: '1.0', cases: [parsed] },
        { baseDir: process.cwd() },
      );
      if (!validation.valid) {
        check.errors.push(...validation.errors);
      } else {
        check.valid = true;
      }
    } catch (err) {
      check.errors.push(`JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`);
    }

    checks.push(check);
  }

  const validIntakeCases = checks
    .filter((c) => c.valid && c.parsedCase)
    .map((c) => c.parsedCase as GoldenVisionCase);

  const currentCoverage = computeGoldenCoverage(dataset, plan);
  const projectedDataset: GoldenDataset = {
    ...dataset,
    cases: [...dataset.cases, ...validIntakeCases],
  };
  const projectedCoverage = computeGoldenCoverage(projectedDataset, plan);

  const currentSubjects = new Set(dataset.cases.map((c) => c.subject));
  const currentQuestionTypes = new Set(dataset.cases.map((c) => c.questionType));
  const newSubjects = Array.from(new Set(validIntakeCases.map((c) => c.subject)))
    .filter((s) => !currentSubjects.has(s))
    .sort();
  const newQuestionTypes = Array.from(new Set(validIntakeCases.map((c) => c.questionType)))
    .filter((t) => !currentQuestionTypes.has(t))
    .sort();

  return {
    intakeDir,
    imageFiles,
    checks,
    validIntakeCases,
    currentCoverage,
    projectedCoverage,
    newCaseCount: validIntakeCases.length,
    newSubjects,
    newQuestionTypes,
    coverageDelta: projectedCoverage.categoryCoverageRate - currentCoverage.categoryCoverageRate,
  };
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** 格式化 Intake 检查报告文本。 */
export function formatIntakeCheckReport(result: IntakeCheckResult): string {
  const lines = [
    '===== Golden Dataset Intake Check =====',
    `Intake 目录: ${result.intakeDir}`,
    `发现图片: ${result.imageFiles.length}`,
    `合法新增 case: ${result.validIntakeCases.length}`,
    `新增科目: ${result.newSubjects.length === 0 ? '无' : result.newSubjects.join(', ')}`,
    `新增题型: ${result.newQuestionTypes.length === 0 ? '无' : result.newQuestionTypes.join(', ')}`,
    `覆盖率变化: ${pct(result.currentCoverage.categoryCoverageRate)} → ${pct(result.projectedCoverage.categoryCoverageRate)} (${(result.coverageDelta * 100).toFixed(1)}%)`,
    '',
    '逐项检查:',
  ];

  for (const c of result.checks) {
    lines.push(
      `  ${c.imagePath}: ${c.valid ? 'OK' : 'FAIL'}` +
      `${c.jsonPath ? '' : '（缺少 JSON）'}`,
    );
    for (const err of c.errors) {
      lines.push(`    - ${err}`);
    }
  }

  lines.push('============================================');
  return lines.join('\n');
}

/** 写入 Intake 检查报告（仅作记录，不修改数据）。 */
export function writeIntakeCheckReport(
  result: IntakeCheckResult,
  outputPath: string = join(process.cwd(), 'docs', 'PHASE9.8.5_DATASET_INTAKE_REPORT.md'),
): string {
  mkdirSync(join(outputPath, '..'), { recursive: true });
  writeFileSync(outputPath, formatIntakeCheckReport(result), 'utf8');
  return outputPath;
}
