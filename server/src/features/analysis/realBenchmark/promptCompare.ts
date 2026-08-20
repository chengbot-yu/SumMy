/**
 * server/src/features/analysis/realBenchmark/promptCompare.ts —— Prompt A/B 测试（Phase 8.3）。
 *
 * 同一组用例分别用 Prompt v1 / v2 真实调用 DeepSeek，
 * 逐题对比（错误类型/知识点/证据质量等），输出 PROMPT_COMPARE_REPORT.md。
 *
 * 独立运行：不写混淆矩阵/失败记录（避免与主 Benchmark 相互污染）。
 */

import type { DeepSeekClient } from '../../../deepseek/client';
import { analyzeFromVisionOutput, type AnalysisPromptVersion } from '../../../deepseek/analysis';
import { clearAnalysisCache } from '../../../deepseek/analysisCache';
import { evaluateCaseWithOutput, buildVisionOutputFromCase } from './realBenchmarkRunner';
import { REAL_BENCHMARK_CASES, SUBJECT_ID_TO_NAME } from './realBenchmarkCases';
import { validateRealBenchmarkDataset } from './datasetValidator';
import type { RealBenchmarkCase } from './realBenchmarkTypes';
import { pct } from '../benchmark/shared';

export interface PromptVersionResult {
  version: AnalysisPromptVersion;
  errorTypeCorrect: boolean;
  knowledgePointCorrect: boolean;
  /** 证据综合质量 0-100。 */
  evidenceScore: number;
  solutionCompleteness: number;   // 0-1
  recommendationQuality: number;  // 0-1
  skipped: boolean;
  skipReason?: string;
}

export interface PromptComparisonCaseResult {
  caseId: string;
  subject: string;
  v1: PromptVersionResult;
  v2: PromptVersionResult;
  better: 'v1' | 'v2' | 'tie' | 'skipped';
}

export interface PromptComparisonReport {
  total: number;
  v1Wins: number;
  v2Wins: number;
  ties: number;
  v1ErrorAccuracy: number;
  v2ErrorAccuracy: number;
  v1AvgEvidence: number;   // 0-100
  v2AvgEvidence: number;   // 0-100
  results: PromptComparisonCaseResult[];
}

export interface PromptComparisonOptions {
  client: DeepSeekClient;
  cases?: RealBenchmarkCase[];
  /** 每次调用前清缓存（默认 true）。 */
  bypassCache?: boolean;
}

async function runVersion(
  client: DeepSeekClient,
  c: RealBenchmarkCase,
  version: AnalysisPromptVersion,
  bypassCache: boolean,
): Promise<PromptVersionResult> {
  try {
    if (bypassCache) clearAnalysisCache();
    const result = await analyzeFromVisionOutput(
      client,
      {
        visionOutput: buildVisionOutputFromCase(c),
        subjectName: SUBJECT_ID_TO_NAME[c.subject] ?? c.subject,
      },
      version,
    );
    const scored = evaluateCaseWithOutput(c, result.output);
    return {
      version,
      errorTypeCorrect: scored.errorTypeCorrect,
      knowledgePointCorrect: scored.knowledgePointCorrect,
      evidenceScore: scored.errorEvidenceQuality,
      solutionCompleteness: scored.solutionCompleteness,
      recommendationQuality: scored.recommendationQuality,
      skipped: false,
    };
  } catch (err: unknown) {
    const code = err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
    const message = err instanceof Error
      ? err.message
      : (err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : String(err));
    return {
      version,
      errorTypeCorrect: false,
      knowledgePointCorrect: false,
      evidenceScore: 0,
      solutionCompleteness: 0,
      recommendationQuality: 0,
      skipped: true,
      skipReason: [code, message].filter(Boolean).join(': ') || 'unknown error',
    };
  }
}

/** 判定单题哪个版本更优。 */
export function decideBetter(v1: PromptVersionResult, v2: PromptVersionResult): 'v1' | 'v2' | 'tie' | 'skipped' {
  if (v1.skipped !== v2.skipped) {
    return v1.skipped ? 'v2' : 'v1';
  }
  if (v1.skipped) return 'skipped';
  if (v1.errorTypeCorrect !== v2.errorTypeCorrect) {
    return v1.errorTypeCorrect ? 'v1' : 'v2';
  }
  if (v1.evidenceScore !== v2.evidenceScore) {
    return v1.evidenceScore > v2.evidenceScore ? 'v1' : 'v2';
  }
  return 'tie';
}

/** 执行 Prompt A/B 对比（同一组用例跑 v1 与 v2）。 */
export async function runPromptComparison(options: PromptComparisonOptions): Promise<PromptComparisonReport> {
  const { client } = options;
  const cases = options.cases ?? REAL_BENCHMARK_CASES;
  const bypassCache = options.bypassCache ?? true;

  const dataset = validateRealBenchmarkDataset(cases);
  if (!dataset.valid) {
    throw new Error(`INVALID_DATASET: ${dataset.errors.join('; ')}`);
  }

  const results: PromptComparisonCaseResult[] = [];
  for (const c of dataset.validCases) {
    const v1 = await runVersion(client, c, 'v1', bypassCache);
    const v2 = await runVersion(client, c, 'v2', bypassCache);
    results.push({ caseId: c.id, subject: c.subject, v1, v2, better: decideBetter(v1, v2) });
  }

  const v1s = results.map((r) => r.v1).filter((r) => !r.skipped);
  const v2s = results.map((r) => r.v2).filter((r) => !r.skipped);

  return {
    total: results.length,
    v1Wins: results.filter((r) => r.better === 'v1').length,
    v2Wins: results.filter((r) => r.better === 'v2').length,
    ties: results.filter((r) => r.better === 'tie').length,
    v1ErrorAccuracy: v1s.length === 0 ? 0 : v1s.filter((r) => r.errorTypeCorrect).length / v1s.length,
    v2ErrorAccuracy: v2s.length === 0 ? 0 : v2s.filter((r) => r.errorTypeCorrect).length / v2s.length,
    v1AvgEvidence: v1s.length === 0 ? 0 : v1s.reduce((s, r) => s + r.evidenceScore, 0) / v1s.length,
    v2AvgEvidence: v2s.length === 0 ? 0 : v2s.reduce((s, r) => s + r.evidenceScore, 0) / v2s.length,
    results,
  };
}

/** 格式化 PROMPT_COMPARE_REPORT.md。 */
export function formatPromptComparisonReport(report: PromptComparisonReport): string {
  const lines = [
    '# Prompt A/B 对比报告（Phase 8.3）',
    '',
    `> 生成时间：${new Date().toISOString()}`,
    `> 对比版本：v1（生产默认） vs v2（强化版：证据逐字引用/禁止空泛/solution 分步/avoidMethod 可执行）`,
    '',
    `- 总用例：${report.total}`,
    `- v1 胜：${report.v1Wins} / v2 胜：${report.v2Wins} / 平局：${report.ties}`,
    '',
    '## 汇总对比',
    '',
    '| 指标 | v1 | v2 |',
    '| --- | --- | --- |',
    `| 错误类型准确率 | ${pct(report.v1ErrorAccuracy)} | ${pct(report.v2ErrorAccuracy)} |`,
    `| Evidence 质量平均分 | ${Math.round(report.v1AvgEvidence)}/100 | ${Math.round(report.v2AvgEvidence)}/100 |`,
    '',
    '## 逐题对比',
    '',
    '| 用例 | 学科 | 胜者 | v1 类型 | v2 类型 | v1 Evidence | v2 Evidence |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const r of report.results) {
    const winner = r.better === 'v1' ? 'v1' : r.better === 'v2' ? 'v2' : r.better === 'tie' ? '平' : '跳过';
    lines.push(
      `| ${r.caseId} | ${r.subject} | ${winner} | ${r.v1.skipped ? '跳过' : r.v1.errorTypeCorrect ? r.v1.version : `✗${r.v1.version}`} | ${r.v2.skipped ? '跳过' : r.v2.errorTypeCorrect ? r.v2.version : `✗${r.v2.version}`} | ${r.v1.skipped ? '-' : Math.round(r.v1.evidenceScore)} | ${r.v2.skipped ? '-' : Math.round(r.v2.evidenceScore)} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}
