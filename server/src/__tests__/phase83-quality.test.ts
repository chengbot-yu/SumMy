/**
 * server/src/__tests__/phase83-quality.test.ts —— Phase 8.3 真实数据评估与 AI 质量优化测试。
 *
 * 覆盖：
 *   - datasetValidator（必填字段缺失禁止运行 / 六科 / id 唯一）
 *   - 真实报告增强（总体评分/六科/混淆矩阵/Evidence均分/低质量案例/Prompt建议）
 *   - evaluateEvidenceQuality（0-100 四维度，<60 needsReview）
 *   - Prompt A/B 测试（v1/v2 对比 + PROMPT_COMPARE_REPORT.md）
 *   - 缓存 SHA-256 升级（确定性 / key 结构 / 旧缓存安全失效）
 *   - 六科统一
 */

import type { DeepSeekClient } from '../deepseek/client';
import type { DeepSeekResponse } from '../deepseek/types';
import { analyzeFromVisionOutput } from '../deepseek/analysis';
import { buildAnalysisCacheKey, clearAnalysisCache, getCachedAnalysis, hashPrompt, setCachedAnalysis } from '../deepseek/analysisCache';
import type { VisionOutput } from '../vision/types';
import { REAL_BENCHMARK_CASES } from '../features/analysis/realBenchmark/realBenchmarkCases';
import {
  validateRealBenchmarkCase,
  validateRealBenchmarkDataset,
  VALID_ERROR_TYPES,
} from '../features/analysis/realBenchmark/datasetValidator';
import {
  runRealBenchmark,
  evaluateCaseWithOutput,
  matchKnowledgePoint,
} from '../features/analysis/realBenchmark/realBenchmarkRunner';
import {
  buildReportConfusionMatrix,
  buildLowQualityCases,
  derivePromptSuggestions,
  generateRealBenchmarkReport,
  formatRealBenchmarkReport,
  summarizeRealBenchmark,
} from '../features/analysis/realBenchmark/realBenchmarkReport';
import {
  decideBetter,
  runPromptComparison,
  formatPromptComparisonReport,
} from '../features/analysis/realBenchmark/promptCompare';
import { evaluateEvidenceQuality } from '../features/analysis/errorEvidenceQuality';
import type { RealBenchmarkCase } from '../features/analysis/realBenchmark/realBenchmarkTypes';

const SIX_SUBJECTS = ['math', 'chinese', 'foreign', 'politics', 'history', 'geography'];

function okResponse(content: string): DeepSeekResponse {
  return { content, model: 'deepseek-chat', usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
}

function createMockClient(responder: (prompt: string, callIndex: number) => DeepSeekResponse | Promise<DeepSeekResponse>): {
  client: DeepSeekClient;
  callCount: () => number;
} {
  let calls = 0;
  const client = {
    chat: async (params: { messages: Array<{ content: string }> }) => {
      const prompt = params.messages[0].content;
      const idx = calls;
      calls += 1;
      const res = await responder(prompt, idx);
      return res;
    },
  } as unknown as DeepSeekClient;
  return { client, callCount: () => calls };
}

/** 高质量 AnalysisOutput（满分证据）。 */
const HIGH_QUALITY_OUTPUT = {
  knowledgePoints: ['二次函数最值'],
  errorReason: '移项时未变号',
  difficulty: 0.5,
  analysis: '学生在解题过程中出现错误，需要纠正。',
  solution: '正确解法的完整步骤说明，足够长以满足评分标准。',
  nextTraining: '强化训练',
  avoidMethod: '先化简再代入，注意符号变化',
  errorEvidence: [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }],
  structuredKnowledgePoints: [{ name: '二次函数最值', category: 'concept', confidence: 0.9 }],
};

const HIGH_QUALITY_JSON = JSON.stringify(HIGH_QUALITY_OUTPUT);

/** 从 Prompt 文本解析学生答案并生成满分引用 evidence（多用例场景通用）。 */
function buildMockJsonForPrompt(prompt: string): string {
  const m = prompt.match(/学生答案：(.+)/);
  const sa = m ? m[1].trim() : 'x';
  return JSON.stringify({
    ...HIGH_QUALITY_OUTPUT,
    errorEvidence: [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: sa }],
  });
}

// ─────────────────────────────────────────────────────────────
// A. datasetValidator（任务1）
// ─────────────────────────────────────────────────────────────

describe('8.3 datasetValidator —— 真实数据集结构校验', () => {
  test('内置 12 用例全部通过校验', () => {
    const r = validateRealBenchmarkDataset(REAL_BENCHMARK_CASES);
    expect(r.valid).toBe(true);
    expect(r.validCases).toHaveLength(12);
    expect(r.errors).toHaveLength(0);
  });

  test('缺失 questionText → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], questionText: '' }];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('缺失 studentAnswer → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], studentAnswer: '' }];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('correctAnswer 缺失（undefined）→ 拒绝', () => {
    const { correctAnswer: _omit, ...rest } = REAL_BENCHMARK_CASES[0];
    void _omit;
    const bad = [rest];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('correctAnswer=null → 通过（显式无正确答案，UNKNOWN 用例）', () => {
    const c = REAL_BENCHMARK_CASES.find((x) => x.expectedErrorType === 'UNKNOWN')!;
    expect(validateRealBenchmarkCase(c, 0).valid).toBe(true);
  });

  test('correctAnswer 空串 → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], correctAnswer: '  ' }];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('缺失 subject → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], subject: '' }];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('subject 非六科 → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], subject: 'physics' }];
    const r = validateRealBenchmarkDataset(bad);
    expect(r.valid).toBe(false);
    expect(r.errors[0]).toContain('不属于六科');
  });

  test('缺失 expectedErrorType → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], expectedErrorType: '' }];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('expectedErrorType 非法 → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], expectedErrorType: 'WRONG_TYPE' }];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('VALID_ERROR_TYPES 含全部 7 种类型', () => {
    expect(VALID_ERROR_TYPES).toHaveLength(7);
    expect(VALID_ERROR_TYPES).toContain('UNKNOWN');
  });

  test('缺失 expectedKnowledgePoint → 拒绝', () => {
    const bad = [{ ...REAL_BENCHMARK_CASES[0], expectedKnowledgePoint: '' }];
    expect(validateRealBenchmarkDataset(bad).valid).toBe(false);
  });

  test('id 重复 → 拒绝', () => {
    const dup = [REAL_BENCHMARK_CASES[0], { ...REAL_BENCHMARK_CASES[0], id: REAL_BENCHMARK_CASES[0].id }];
    const r = validateRealBenchmarkDataset(dup);
    expect(r.valid).toBe(false);
    expect(r.errors.some((e) => e.includes('重复'))).toBe(true);
  });

  test('空数组 → 拒绝', () => {
    expect(validateRealBenchmarkDataset([]).valid).toBe(false);
  });

  test('非数组（对象）→ 拒绝', () => {
    expect(validateRealBenchmarkDataset({} as never).valid).toBe(false);
  });

  test('非对象条目 → 拒绝', () => {
    expect(validateRealBenchmarkDataset([42] as never).valid).toBe(false);
  });

  test('六科：内置用例六科全覆盖', () => {
    const subjects = new Set(REAL_BENCHMARK_CASES.map((c) => c.subject));
    for (const s of SIX_SUBJECTS) {
      expect(subjects.has(s)).toBe(true);
    }
  });

  test('runner 集成：无效数据集 → 禁止运行（throw INVALID_DATASET）', async () => {
    const badCases = [{ ...REAL_BENCHMARK_CASES[0], questionText: '' }];
    const { client } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    await expect(runRealBenchmark({ client, cases: badCases })).rejects.toThrow('INVALID_DATASET');
  });

  test('runner 集成：有效数据集正常运行', async () => {
    clearAnalysisCache();
    const { client } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    expect(evals).toHaveLength(1);
    expect(evals[0].skipped).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// B. evaluateEvidenceQuality（任务3，0-100 四维度）
// ─────────────────────────────────────────────────────────────

describe('8.3 evaluateEvidenceQuality —— 0-100 综合评分', () => {
  const goodEvidence = [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }];

  test('全高质量 → 100 分，needsReview=false', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: goodEvidence, avoidMethod: '先化简再代入，注意符号变化', studentAnswer: 'x=6' });
    expect(r.score).toBe(100);
    expect(r.needsReview).toBe(false);
    expect(r.dimensions).toEqual({ location: 25, reason: 25, evidence: 25, avoidMethod: 25 });
  });

  test('缺少 errorEvidence → 0 分 needsReview=true', () => {
    const r = evaluateEvidenceQuality({ avoidMethod: '先化简再代入，注意符号变化' });
    expect(r.score).toBe(25); // 仅 avoidMethod 得分
    expect(r.needsReview).toBe(true);
    expect(r.issues.some((i) => i.includes('errorEvidence'))).toBe(true);
  });

  test('缺 avoidMethod → 75 分（三维度满分）', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: goodEvidence, studentAnswer: 'x=6' });
    expect(r.score).toBe(75);
    expect(r.needsReview).toBe(false);
  });

  test('avoidMethod 空泛（"多练习"）→ 扣 25 分', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: goodEvidence, avoidMethod: '多练习', studentAnswer: 'x=6' });
    expect(r.score).toBe(75);
    expect(r.issues.some((i) => i.includes('avoidMethod'))).toBe(true);
  });

  test('reason 空泛（"因为粗心"）→ 扣 25 分', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: [{ location: '第二步移项', reason: '因为粗心', evidence: 'x=6' }], avoidMethod: '先化简再代入，注意符号变化', studentAnswer: 'x=6' });
    expect(r.score).toBe(75);
  });

  test('location 空泛（"错误位置"）→ 扣 25 分', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: [{ location: '错误位置', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }], avoidMethod: '先化简再代入，注意符号变化', studentAnswer: 'x=6' });
    expect(r.score).toBe(75);
  });

  test('evidence 未引用学生答案 → 扣 25 分', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: '完全无关内容' }], avoidMethod: '先化简再代入，注意符号变化', studentAnswer: 'x=6' });
    expect(r.score).toBe(75);
  });

  test('坏两项 → 50 分 → needsReview=true（<60）', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: [{ location: '第二步移项', reason: '因为粗心', evidence: 'x=6' }], avoidMethod: '多练习', studentAnswer: 'x=6' });
    expect(r.score).toBe(50);
    expect(r.needsReview).toBe(true);
  });

  test('坏一项 → 75 分 → needsReview=false（>=60）', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: goodEvidence, avoidMethod: '多练习', studentAnswer: 'x=6' });
    expect(r.score).toBe(75);
    expect(r.needsReview).toBe(false);
  });

  test('维度分数结构：各维度 0-25', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: goodEvidence, avoidMethod: '先化简再代入，注意符号变化', studentAnswer: 'x=6' });
    for (const v of Object.values(r.dimensions)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(25);
    }
  });

  test('多 evidence 项取平均（一项好一项差 → location 12.5）', () => {
    const items = [
      { location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: 'x=6' },
      { location: 'x', reason: '因为粗心', evidence: '' },
    ];
    const r = evaluateEvidenceQuality({ errorEvidence: items, avoidMethod: '先化简再代入，注意符号变化', studentAnswer: 'x=6' });
    expect(r.dimensions.location).toBe(12.5);
    expect(r.score).toBeLessThan(100);
  });

  test('单字符学生答案（选择题 A）→ evidence 等于原文即满分', () => {
    const r = evaluateEvidenceQuality({ errorEvidence: [{ location: '第二步', reason: '混淆了主谓一致规则', evidence: 'A' }], avoidMethod: '先化简再代入，注意符号变化', studentAnswer: 'A' });
    expect(r.dimensions.evidence).toBe(25);
  });

  test('runner 集成：高质量 → errorEvidenceQuality=100', async () => {
    clearAnalysisCache();
    const { client } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    expect(evals[0].errorEvidenceQuality).toBe(100);
    expect(evals[0].needsReview).toBe(false);
  });

  test('runner 集成：低质量 evidence → needsReview=true', async () => {
    clearAnalysisCache();
    const lowQuality = { ...HIGH_QUALITY_OUTPUT, avoidMethod: '多练习', errorEvidence: [{ location: '错误位置', reason: '因为粗心', evidence: '' }] };
    const { client } = createMockClient(() => okResponse(JSON.stringify(lowQuality)));
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    expect(evals[0].errorEvidenceQuality).toBeLessThan(60);
    expect(evals[0].needsReview).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// C. 报告增强（任务2）
// ─────────────────────────────────────────────────────────────

describe('8.3 realBenchmarkReport —— 六段式报告', () => {
  test('buildReportConfusionMatrix：从评估构建（对角 + 错配）', () => {
    const matrix = buildReportConfusionMatrix([
      { caseId: 'a', subject: 'math', skipped: false, expectedErrorType: 'CALCULATION_ERROR', actualErrorType: 'CALCULATION_ERROR', errorTypeCorrect: true } as never,
      { caseId: 'b', subject: 'math', skipped: false, expectedErrorType: 'MISCONCEPTION', actualErrorType: 'CARELESS_ERROR', errorTypeCorrect: false } as never,
    ]);
    expect(matrix).toContainEqual({ expected: 'CALCULATION_ERROR', actual: 'CALCULATION_ERROR', count: 1 });
    expect(matrix).toContainEqual({ expected: 'MISCONCEPTION', actual: 'CARELESS_ERROR', count: 1 });
  });

  test('buildLowQualityCases：找出 Evidence<60 的案例', () => {
    const cases = buildLowQualityCases([
      { caseId: 'good', subject: 'math', skipped: false, errorEvidenceQuality: 100, errorTypeCorrect: true } as never,
      { caseId: 'bad', subject: 'chinese', skipped: false, errorEvidenceQuality: 40, errorTypeCorrect: false } as never,
    ]);
    expect(cases).toHaveLength(1);
    expect(cases[0].caseId).toBe('bad');
  });

  test('derivePromptSuggestions：低准确率 → 给出优化建议', () => {
    const suggestions = derivePromptSuggestions(
      [{ caseId: 'a', subject: 'math', skipped: false, errorTypeCorrect: false, errorEvidenceQuality: 100 } as never],
      { errorTypeAccuracy: 0, avgErrorEvidenceQuality: 100, avgSolutionCompleteness: 1, avgRecommendationQuality: 1 } as never,
    );
    expect(suggestions.some((s) => s.includes('错误类型准确率偏低'))).toBe(true);
  });

  test('derivePromptSuggestions：Evidence 低 → 给出 Prompt 建议', () => {
    const suggestions = derivePromptSuggestions(
      [{ caseId: 'a', subject: 'math', skipped: false, errorTypeCorrect: true, errorEvidenceQuality: 30 } as never],
      { errorTypeAccuracy: 1, avgErrorEvidenceQuality: 30, avgSolutionCompleteness: 1, avgRecommendationQuality: 1 } as never,
    );
    expect(suggestions.some((s) => s.includes('Evidence 质量平均分偏低'))).toBe(true);
  });

  test('formatRealBenchmarkReport 含全部 6 个章节', async () => {
    clearAnalysisCache();
    const { client } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    const evals = await runRealBenchmark({ client, cases: REAL_BENCHMARK_CASES });
    const md = formatRealBenchmarkReport(generateRealBenchmarkReport(evals));
    expect(md).toContain('## 1. 总体评分');
    expect(md).toContain('## 2. 六科分类统计');
    expect(md).toContain('## 3. 错误类型混淆矩阵');
    expect(md).toContain('## 4. Evidence 质量平均分');
    expect(md).toContain('## 5. 低质量分析案例');
    expect(md).toContain('## 6. Prompt 优化建议');
  });

  test('报告含 Evidence 平均分（0-100 格式）', async () => {
    clearAnalysisCache();
    const { client } = createMockClient((prompt) => okResponse(buildMockJsonForPrompt(prompt)));
    const evals = await runRealBenchmark({ client, cases: REAL_BENCHMARK_CASES });
    const md = formatRealBenchmarkReport(generateRealBenchmarkReport(evals));
    expect(md).toContain('100/100');
  });

  test('报告含低质量案例表（构造低质量数据）', async () => {
    const lowQuality = { ...HIGH_QUALITY_OUTPUT, avoidMethod: '多练习', errorEvidence: [{ location: '错误位置', reason: '因为粗心', evidence: '' }] };
    clearAnalysisCache();
    const { client } = createMockClient(() => okResponse(JSON.stringify(lowQuality)));
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    const md = formatRealBenchmarkReport(generateRealBenchmarkReport(evals));
    expect(md).toContain('## 5. 低质量分析案例');
    expect(md).toContain(REAL_BENCHMARK_CASES[0].id);
  });

  test('summarizeRealBenchmark 的 avgErrorEvidenceQuality 为 0-100', async () => {
    clearAnalysisCache();
    const { client } = createMockClient((prompt) => okResponse(buildMockJsonForPrompt(prompt)));
    const evals = await runRealBenchmark({ client, cases: REAL_BENCHMARK_CASES });
    const m = summarizeRealBenchmark(evals);
    expect(m.avgErrorEvidenceQuality).toBe(100);
  });
});

// ─────────────────────────────────────────────────────────────
// D. Prompt A/B 测试（任务4）
// ─────────────────────────────────────────────────────────────

describe('8.3 promptCompare —— Prompt A/B 测试', () => {
  test('decideBetter：v1 对 v2 错 → v1 胜', () => {
    const v1 = { version: 'v1' as const, errorTypeCorrect: true, knowledgePointCorrect: true, evidenceScore: 80, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    const v2 = { version: 'v2' as const, errorTypeCorrect: false, knowledgePointCorrect: true, evidenceScore: 90, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    expect(decideBetter(v1, v2)).toBe('v1');
  });

  test('decideBetter：v2 对 v1 错 → v2 胜', () => {
    const v1 = { version: 'v1' as const, errorTypeCorrect: false, knowledgePointCorrect: true, evidenceScore: 80, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    const v2 = { version: 'v2' as const, errorTypeCorrect: true, knowledgePointCorrect: true, evidenceScore: 90, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    expect(decideBetter(v1, v2)).toBe('v2');
  });

  test('decideBetter：都正确时 Evidence 高者胜', () => {
    const v1 = { version: 'v1' as const, errorTypeCorrect: true, knowledgePointCorrect: true, evidenceScore: 80, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    const v2 = { version: 'v2' as const, errorTypeCorrect: true, knowledgePointCorrect: true, evidenceScore: 95, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    expect(decideBetter(v1, v2)).toBe('v2');
  });

  test('decideBetter：完全持平 → tie', () => {
    const v1 = { version: 'v1' as const, errorTypeCorrect: true, knowledgePointCorrect: true, evidenceScore: 80, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    const v2 = { version: 'v2' as const, errorTypeCorrect: true, knowledgePointCorrect: true, evidenceScore: 80, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    expect(decideBetter(v1, v2)).toBe('tie');
  });

  test('decideBetter：一方 skipped → 另一方胜', () => {
    const v1 = { version: 'v1' as const, errorTypeCorrect: false, knowledgePointCorrect: false, evidenceScore: 0, solutionCompleteness: 0, recommendationQuality: 0, skipped: true, skipReason: 'timeout' };
    const v2 = { version: 'v2' as const, errorTypeCorrect: true, knowledgePointCorrect: true, evidenceScore: 90, solutionCompleteness: 1, recommendationQuality: 1, skipped: false };
    expect(decideBetter(v1, v2)).toBe('v2');
  });

  test('decideBetter：都 skipped → skipped', () => {
    const v1 = { version: 'v1' as const, errorTypeCorrect: false, knowledgePointCorrect: false, evidenceScore: 0, solutionCompleteness: 0, recommendationQuality: 0, skipped: true, skipReason: 'a' };
    const v2 = { version: 'v2' as const, errorTypeCorrect: false, knowledgePointCorrect: false, evidenceScore: 0, solutionCompleteness: 0, recommendationQuality: 0, skipped: true, skipReason: 'b' };
    expect(decideBetter(v1, v2)).toBe('skipped');
  });

  test('runPromptComparison 成功路径：每用例跑两版，汇总正确', async () => {
    clearAnalysisCache();
    const { client, callCount } = createMockClient((prompt) => okResponse(buildMockJsonForPrompt(prompt)));
    const report = await runPromptComparison({ client, cases: [REAL_BENCHMARK_CASES[0], REAL_BENCHMARK_CASES[1]] });
    expect(report.total).toBe(2);
    expect(report.results).toHaveLength(2);
    expect(callCount()).toBe(4); // 2 用例 × 2 版本
    expect(report.v1AvgEvidence).toBe(100);
    expect(report.v2AvgEvidence).toBe(100);
  });

  test('runPromptComparison 无效数据集 → throw', async () => {
    const { client } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    const bad = [{ ...REAL_BENCHMARK_CASES[0], subject: 'physics' }];
    await expect(runPromptComparison({ client, cases: bad })).rejects.toThrow('INVALID_DATASET');
  });

  test('formatPromptComparisonReport 含汇总与逐题章节', async () => {
    clearAnalysisCache();
    const { client } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    const report = await runPromptComparison({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    const md = formatPromptComparisonReport(report);
    expect(md).toContain('Prompt A/B 对比报告');
    expect(md).toContain('汇总对比');
    expect(md).toContain('逐题对比');
    expect(md).toContain(REAL_BENCHMARK_CASES[0].id);
  });

  test('六科统一：对比结果覆盖六科', async () => {
    clearAnalysisCache();
    const { client } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    const report = await runPromptComparison({ client });
    const subjects = new Set(report.results.map((r) => r.subject));
    for (const s of SIX_SUBJECTS) {
      expect(subjects.has(s)).toBe(true);
    }
  });
});

// ─────────────────────────────────────────────────────────────
// E. 缓存 SHA-256（任务5）
// ─────────────────────────────────────────────────────────────

describe('8.3 cache —— SHA-256 Prompt hash', () => {
  beforeEach(() => clearAnalysisCache());

  test('hashPrompt 输出 64 位 hex（SHA-256 特征）', () => {
    const h = hashPrompt('prompt-text');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });

  test('同 prompt → 同 hash（确定性）', () => {
    expect(hashPrompt('x')).toBe(hashPrompt('x'));
  });

  test('不同 prompt → 不同 hash', () => {
    expect(hashPrompt('v1 prompt')).not.toBe(hashPrompt('v2 prompt'));
  });

  test('key 结构不变：version|hash|question|answer', () => {
    const key = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B', promptHash: hashPrompt('p') });
    expect(key.startsWith('v1|')).toBe(true);
    expect(key).toContain('|题|A|B');
  });

  test('旧格式 key（FNV 风格短 hash）→ 查询返回 null 不崩溃（兼容安全失效）', () => {
    // 旧缓存 key：v1|8位hex|question|answer
    const legacyKey = 'v1|deadbeef|题|A|B';
    expect(getCachedAnalysis(legacyKey)).toBeNull();
  });

  test('SHA-256 key 可正常 set/get', () => {
    const key = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B', promptHash: hashPrompt('p') });
    setCachedAnalysis(key, { output: 'x' });
    expect(getCachedAnalysis(key)).toEqual({ output: 'x' });
  });

  test('analyzeFromVisionOutput v1/v2 相同输入 → 不同 key → 不互相污染（chat 2 次）', async () => {
    const { client, callCount } = createMockClient(() => okResponse(HIGH_QUALITY_JSON));
    const vo: VisionOutput = {
      questionText: '题目', options: [], studentAnswer: 'B', studentWork: null,
      correctAnswer: 'C', questionType: 'grammar', formulaText: null, visualElements: [], confidence: 0.9,
    };
    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' }, 'v1');
    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' }, 'v2');
    expect(callCount()).toBe(2);
  });
});

// ─────────────────────────────────────────────────────────────
// F. 工具函数补充
// ─────────────────────────────────────────────────────────────

describe('8.3 工具函数', () => {
  test('matchKnowledgePoint 包含匹配', () => {
    expect(matchKnowledgePoint('二次函数', ['二次函数最值'])).toBe(true);
    expect(matchKnowledgePoint('二次函数', ['导数'])).toBe(false);
  });

  test('evaluateCaseWithOutput 六科统一（六科同信号同评分）', () => {
    for (const s of SIX_SUBJECTS) {
      const c: RealBenchmarkCase = {
        id: `t-${s}`, subject: s, questionText: '题', studentAnswer: 'x=6',
        correctAnswer: 'x=7', expectedErrorType: 'CALCULATION_ERROR', expectedKnowledgePoint: '计算',
      };
      const output = {
        knowledgePoints: ['计算'],
        errorReason: 'r',
        difficulty: 0.5,
        analysis: '学生在运算过程中出错',
        solution: '正确解法的完整步骤说明，足够长以满足评分标准。',
        avoidMethod: '先化简再代入，注意符号变化',
        errorEvidence: [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }],
        structuredKnowledgePoints: [{ name: '计算', category: 'calculation', confidence: 0.9 }],
      };
      const scored = evaluateCaseWithOutput(c, output);
      expect(scored.errorTypeCorrect).toBe(true);
      expect(scored.errorEvidenceQuality).toBe(100);
    }
  });
});
