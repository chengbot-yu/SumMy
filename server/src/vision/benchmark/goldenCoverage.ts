/**
 * server/src/vision/benchmark/goldenCoverage.ts —— Phase 9.8.4 Golden Dataset 覆盖管理。
 *
 * 功能：
 *   - 统计当前 case 数量 / 科目 / 题型
 *   - 对比 coverage-plan 输出已覆盖 / 缺失类别
 *   - 计算标注完整率、图片存在率、类别覆盖率
 *   - 生成 Markdown 覆盖报告
 *
 * 只统计与报告，不修改任何数据 / Vision 逻辑。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import type { GoldenDataset, GoldenVisionCase } from './goldenBenchmarkTypes';

export interface CoveragePlanEntry {
  subject: string;
  type: string;
  status: 'covered' | 'missing';
  caseId?: string;
}

export interface GoldenCoveragePlan {
  schemaVersion: string;
  targetCaseCount: number;
  description?: string;
  coverage: CoveragePlanEntry[];
  gaps?: string[];
}

export interface GoldenCoverageStats {
  totalCases: number;
  subjectCounts: Record<string, number>;
  questionTypeCounts: Record<string, number>;
  categories: string[];
  coveredCategories: string[];
  missingCategories: string[];
  targetCaseCount: number;
  currentCaseCount: number;
  annotationCompleteness: number;
  imageExistenceRate: number;
  categoryCoverageRate: number;
}

export const DEFAULT_COVERAGE_PLAN_PATH = join(
  process.cwd(),
  'test-assets',
  'vision',
  'golden',
  'coverage-plan.json',
);

export const DEFAULT_COVERAGE_REPORT_PATH = join(
  process.cwd(),
  'docs',
  'PHASE9.8.4_GOLDEN_COVERAGE_REPORT.md',
);

/** 加载 coverage-plan.json。 */
export function loadCoveragePlan(path: string = DEFAULT_COVERAGE_PLAN_PATH): GoldenCoveragePlan {
  const raw = JSON.parse(readFileSync(path, 'utf8')) as GoldenCoveragePlan;
  if (!raw || !Array.isArray(raw.coverage)) {
    throw new Error('coverage-plan.json 必须包含 coverage 数组');
  }
  return raw;
}

function isCompleteCase(c: GoldenVisionCase): boolean {
  return (
    typeof c.id === 'string' && c.id.trim().length > 0 &&
    typeof c.imagePath === 'string' && c.imagePath.trim().length > 0 &&
    typeof c.subject === 'string' && c.subject.trim().length > 0 &&
    typeof c.questionType === 'string' && c.questionType.trim().length > 0 &&
    typeof c.expectsQuestionText === 'boolean' &&
    typeof c.expectsAnswer === 'boolean'
  );
}

function imageExists(c: GoldenVisionCase): boolean {
  const p = isAbsolute(c.imagePath) ? c.imagePath : join(process.cwd(), c.imagePath);
  return existsSync(p);
}

/** 判断 plan entry 是否被当前 dataset 中某个 case 覆盖（含类型别名）。 */
function isPlanEntryCoveredByDataset(entry: CoveragePlanEntry, cases: GoldenVisionCase[]): boolean {
  return cases.some((c) => {
    if (c.subject !== entry.subject) return false;
    if (c.questionType === entry.type) return true;
    if (c.category === `${entry.subject}-${entry.type}`) return true;
    if (entry.type === 'subjective' && ['proof', 'calculation', 'math_subjective', 'graph_analysis'].includes(c.questionType)) return true;
    if (entry.type === 'reading' && ['reading', 'cloze'].includes(c.questionType)) return true;
    if (entry.type === 'answer_list' && c.category?.includes('answer-list')) return true;
    return false;
  });
}

/** 计算 Golden Dataset 覆盖统计。 */
export function computeGoldenCoverage(
  dataset: GoldenDataset,
  plan: GoldenCoveragePlan,
): GoldenCoverageStats {
  const subjectCounts: Record<string, number> = {};
  const questionTypeCounts: Record<string, number> = {};
  const categorySet = new Set<string>();

  for (const c of dataset.cases) {
    subjectCounts[c.subject] = (subjectCounts[c.subject] ?? 0) + 1;
    questionTypeCounts[c.questionType] = (questionTypeCounts[c.questionType] ?? 0) + 1;
    if (c.category) categorySet.add(c.category);
  }

  const coveredPlanEntries = plan.coverage.filter(
    (entry) => entry.status === 'covered' || isPlanEntryCoveredByDataset(entry, dataset.cases),
  );
  const coveredCategories = coveredPlanEntries
    .map((c) => `${c.subject}/${c.type}`)
    .sort();
  const missingCategories = plan.coverage
    .filter((entry) => !coveredPlanEntries.includes(entry))
    .map((c) => `${c.subject}/${c.type}`)
    .sort();

  const total = dataset.cases.length;
  const completeCount = dataset.cases.filter(isCompleteCase).length;
  const imageExistCount = dataset.cases.filter(imageExists).length;
  const coveredPlanCount = coveredPlanEntries.length;

  return {
    totalCases: total,
    subjectCounts,
    questionTypeCounts,
    categories: Array.from(categorySet).sort(),
    coveredCategories,
    missingCategories,
    targetCaseCount: plan.targetCaseCount,
    currentCaseCount: total,
    annotationCompleteness: total === 0 ? 0 : completeCount / total,
    imageExistenceRate: total === 0 ? 0 : imageExistCount / total,
    categoryCoverageRate: plan.coverage.length === 0 ? 0 : coveredPlanCount / plan.coverage.length,
  };
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** 生成 Golden 覆盖 Markdown 报告。 */
export function buildGoldenCoverageMarkdown(stats: GoldenCoverageStats): string {
  const lines = [
    '# Golden Dataset Coverage Report',
    '',
    '## 总览',
    '',
    `- 当前 case 数量：${stats.currentCaseCount}`,
    `- 目标 case 数量：${stats.targetCaseCount}`,
    `- 标注完整率：${pct(stats.annotationCompleteness)}`,
    `- 图片存在率：${pct(stats.imageExistenceRate)}`,
    `- 类别覆盖率：${pct(stats.categoryCoverageRate)}`,
    '',
    '## 科目分布',
    '',
    '| 科目 | 数量 |',
    '| --- | --- |',
  ];

  for (const [subject, count] of Object.entries(stats.subjectCounts).sort()) {
    lines.push(`| ${subject} | ${count} |`);
  }

  lines.push('', '## 题型分布', '', '| 题型 | 数量 |', '| --- | --- |');
  for (const [type, count] of Object.entries(stats.questionTypeCounts).sort()) {
    lines.push(`| ${type} | ${count} |`);
  }

  lines.push('', '## 已覆盖类别', '');
  if (stats.coveredCategories.length === 0) {
    lines.push('无已覆盖类别。');
  } else {
    for (const c of stats.coveredCategories) lines.push(`- ${c}`);
  }

  lines.push('', '## 缺失类别', '');
  if (stats.missingCategories.length === 0) {
    lines.push('无缺失类别。');
  } else {
    for (const c of stats.missingCategories) lines.push(`- ${c}`);
  }

  lines.push('', '---', '> 本报告由 Golden Dataset Coverage 自动生成，仅用于数据收集管理。');
  return lines.join('\n');
}

/** 写入 Golden 覆盖报告，返回文件路径。 */
export function writeGoldenCoverageReport(
  dataset: GoldenDataset,
  plan: GoldenCoveragePlan,
  outputPath: string = DEFAULT_COVERAGE_REPORT_PATH,
): string {
  mkdirSync(join(outputPath, '..'), { recursive: true });
  const stats = computeGoldenCoverage(dataset, plan);
  writeFileSync(outputPath, buildGoldenCoverageMarkdown(stats), 'utf8');
  return outputPath;
}
