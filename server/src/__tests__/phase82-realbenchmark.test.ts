/**
 * server/src/__tests__/phase82-realbenchmark.test.ts —— Phase 8.2 真实 AI 分析 Benchmark 测试。
 *
 * 覆盖：
 *   - realBenchmark（用例/runner/报告，DeepSeek mock 成功路径）
 *   - DeepSeek mock 失败（TIMEOUT / NETWORK_ERROR / 非法响应）与 API 超时
 *   - 错误分类混淆矩阵（confusion tracking / ERROR_CLASSIFICATION_MATRIX.md）
 *   - errorEvidence 质量校验（validateErrorEvidenceQuality + 低质量降 confidence）
 *   - 缓存 promptHash（hashPrompt / key 结构 / 缓存命中）
 *   - 失败案例记录（analysisFailureLogger，无隐私字段）
 *   - 六科统一
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { DeepSeekClient } from '../deepseek/client';
import type { DeepSeekResponse } from '../deepseek/types';
import { analyzeFromVisionOutput } from '../deepseek/analysis';
import {
  ANALYSIS_CACHE_VERSION,
  buildAnalysisCacheKey,
  clearAnalysisCache,
  hashPrompt,
} from '../deepseek/analysisCache';
import type { VisionOutput } from '../vision/types';
import { REAL_BENCHMARK_CASES, SUBJECT_ID_TO_NAME } from '../features/analysis/realBenchmark/realBenchmarkCases';
import { runRealBenchmark, matchKnowledgePoint, scoreSolutionCompleteness } from '../features/analysis/realBenchmark/realBenchmarkRunner';
import { summarizeRealBenchmark, generateRealBenchmarkReport, formatRealBenchmarkReport } from '../features/analysis/realBenchmark/realBenchmarkReport';
import type { RealBenchmarkCase } from '../features/analysis/realBenchmark/realBenchmarkTypes';
import {
  recordClassificationConfusion,
  getClassificationConfusionMatrix,
  clearClassificationConfusion,
  classificationConfusionSize,
  formatClassificationMatrix,
} from '../features/analysis/errorClassification';
import {
  validateErrorEvidenceQuality,
  adjustConfidenceWithEvidenceQuality,
} from '../features/analysis/errorEvidenceQuality';
import {
  logAnalysisFailure,
  getAnalysisFailures,
  clearAnalysisFailures,
  analysisFailureCount,
  writeAnalysisFailures,
} from '../features/analysis/analysisFailureLogger';

const SIX_SUBJECTS = ['math', 'chinese', 'foreign', 'politics', 'history', 'geography'];

// ── 测试工具 ─────────────────────────────────────────────

/** Mock DeepSeekClient：按调用顺序返回 responder 结果。 */
function createMockClient(
  responder: (prompt: string, callIndex: number) => DeepSeekResponse | Promise<DeepSeekResponse>,
): { client: DeepSeekClient; callCount: () => number } {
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

function okResponse(content: string): DeepSeekResponse {
  return { content, model: 'deepseek-chat', usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
}

/** category → 错误类型映射（与 errorClassification 一致）。 */
function categoryForType(type: string): string {
  const map: Record<string, string> = {
    CALCULATION_ERROR: 'calculation',
    MISCONCEPTION: 'concept',
    KNOWLEDGE_GAP: 'memory',
    READING_ERROR: 'reading',
    METHOD_ERROR: 'method',
  };
  return map[type] ?? 'concept';
}

/** 构造让分类器命中 expectedErrorType 的 AnalysisOutput JSON。 */
function buildOutputJson(c: RealBenchmarkCase): Record<string, unknown> {
  const out: Record<string, unknown> = {
    knowledgePoints: [c.expectedKnowledgePoint],
    errorReason: '测试错误原因',
    difficulty: 0.5,
    analysis: '学生在解题过程中出现错误。',
    solution: '这是正确解法的完整步骤说明，足够长以保证评分达到满分标准。',
    nextTraining: '强化训练',
    avoidMethod: '先化简再代入，注意符号变化',
    errorEvidence: [
      { location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: c.studentAnswer },
    ],
  };
  if (c.expectedErrorType === 'CARELESS_ERROR') {
    out.analysis = '学生粗心笔误导致结果错误。';
    out.errorPatterns = ['粗心笔误'];
  } else if (c.expectedErrorType === 'UNKNOWN') {
    out.analysis = '题目信息不完整，无法判断错误类型。';
    out.structuredKnowledgePoints = [];
    out.errorPatterns = [];
  } else {
    out.structuredKnowledgePoints = [
      { name: c.expectedKnowledgePoint, category: categoryForType(c.expectedErrorType), confidence: 0.9 },
    ];
    out.errorPatterns = [c.expectedKnowledgePoint];
  }
  return out;
}

function buildSuccessClient(): { client: DeepSeekClient; callCount: () => number } {
  return createMockClient((_prompt, i) => {
    const c = REAL_BENCHMARK_CASES[i];
    if (!c) return okResponse(JSON.stringify({ knowledgePoints: ['x'], errorReason: 'r', difficulty: 0.5, analysis: 'a' }));
    return okResponse(JSON.stringify(buildOutputJson(c)));
  });
}

// ─────────────────────────────────────────────────────────────
// A. realBenchmarkCases（任务1 用例集）
// ─────────────────────────────────────────────────────────────

describe('8.2 realBenchmarkCases —— 用例集', () => {
  test('存在 12 个用例', () => {
    expect(REAL_BENCHMARK_CASES).toHaveLength(12);
  });

  test('六科全覆盖（6 个 subject id）', () => {
    const subjects = new Set(REAL_BENCHMARK_CASES.map((c) => c.subject));
    for (const s of SIX_SUBJECTS) {
      expect(subjects.has(s)).toBe(true);
    }
  });

  test('每个用例必填字段完整', () => {
    for (const c of REAL_BENCHMARK_CASES) {
      expect(c.id).toBeTruthy();
      expect(c.subject).toBeTruthy();
      expect(c.questionText).toBeTruthy();
      expect(c.studentAnswer).toBeTruthy();
      expect(c.expectedErrorType).toBeTruthy();
      expect(c.expectedKnowledgePoint).toBeTruthy();
    }
  });

  test('错误类型覆盖 >= 6 种', () => {
    const types = new Set(REAL_BENCHMARK_CASES.map((c) => c.expectedErrorType));
    expect(types.size).toBeGreaterThanOrEqual(6);
  });

  test('SUBJECT_ID_TO_NAME 六科映射齐全（无单科分支）', () => {
    for (const s of SIX_SUBJECTS) {
      expect(SUBJECT_ID_TO_NAME[s]).toBeTruthy();
    }
    expect(SUBJECT_ID_TO_NAME.math).toBe('数学');
  });
});

// ─────────────────────────────────────────────────────────────
// B. runRealBenchmark —— 成功路径（mock DeepSeek）
// ─────────────────────────────────────────────────────────────

describe('8.2 runRealBenchmark —— 成功路径', () => {
  beforeEach(() => {
    clearAnalysisCache();
    clearClassificationConfusion();
    clearAnalysisFailures();
  });

  test('全部成功：completed=12, skipped=0', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    expect(evals).toHaveLength(12);
    expect(evals.filter((e) => e.skipped)).toHaveLength(0);
  });

  test('错误类型准确率 100%（mock 全对）', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    const metrics = summarizeRealBenchmark(evals);
    expect(metrics.errorTypeAccuracy).toBe(1);
    expect(evals.every((e) => e.errorTypeCorrect)).toBe(true);
  });

  test('知识点准确率 100%', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    const metrics = summarizeRealBenchmark(evals);
    expect(metrics.knowledgePointAccuracy).toBe(1);
  });

  test('每个 evaluation 字段完整', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    for (const e of evals) {
      expect(e.caseId).toBeTruthy();
      expect(e.subject).toBeTruthy();
      expect(e.actualErrorType).toBeTruthy();
      expect(typeof e.errorEvidenceQuality).toBe('number');
      expect(typeof e.solutionCompleteness).toBe('number');
      expect(typeof e.recommendationQuality).toBe('number');
      expect(e.actualKnowledgePoint).toBeTruthy();
    }
  });

  test('errorEvidenceQuality 评分透传（高质量证据 → 100/100）', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    for (const e of evals) {
      expect(e.errorEvidenceQuality).toBe(100);
    }
  });

  test('solutionCompleteness 评分（长 solution → 1）', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    for (const e of evals) {
      expect(e.solutionCompleteness).toBe(1);
    }
  });

  test('recommendationQuality 评分（nextTraining+suggestion+detail → 1）', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    for (const e of evals) {
      expect(e.recommendationQuality).toBe(1);
    }
  });

  test('六科统一：evaluations 覆盖 6 个 subject', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    const subjects = new Set(evals.map((e) => e.subject));
    for (const s of SIX_SUBJECTS) {
      expect(subjects.has(s)).toBe(true);
    }
  });

  test('bypassCache=true 时每次真实调用（chat 调用 12 次）', async () => {
    const { client, callCount } = buildSuccessClient();
    await runRealBenchmark({ client });
    expect(callCount()).toBe(12);
  });

  test('bypassCache=false 相同输入 → 第二次命中缓存（chat 调用 1 次）', async () => {
    const { client, callCount } = createMockClient(() => okResponse(JSON.stringify(buildOutputJson(REAL_BENCHMARK_CASES[0]))));
    // 相同题目内容、不同 id（满足数据集 id 唯一校验），验证缓存复用
    const base = REAL_BENCHMARK_CASES[0];
    const dup: RealBenchmarkCase[] = [
      { ...base, id: 'dup-a' },
      { ...base, id: 'dup-b' },
    ];
    await runRealBenchmark({ client, cases: dup, bypassCache: false });
    expect(callCount()).toBe(1);
  });

  test('分类错误场景 → errorTypeCorrect=false + errors 非空', async () => {
    const badOutput = { ...buildOutputJson(REAL_BENCHMARK_CASES[0]), structuredKnowledgePoints: [{ name: 'x', category: 'calculation', confidence: 0.9 }] };
    const { client } = createMockClient(() => okResponse(JSON.stringify(badOutput)));
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    expect(evals[0].errorTypeCorrect).toBe(false);
    expect(evals[0].errors.length).toBeGreaterThan(0);
  });

  test('知识点不匹配 → knowledgePointCorrect=false', async () => {
    const wrongKp = { ...buildOutputJson(REAL_BENCHMARK_CASES[0]), knowledgePoints: ['完全无关的知识点'] };
    const { client } = createMockClient(() => okResponse(JSON.stringify(wrongKp)));
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    expect(evals[0].knowledgePointCorrect).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// C. 失败处理（mock 失败 / API 超时）
// ─────────────────────────────────────────────────────────────

describe('8.2 runRealBenchmark —— DeepSeek 失败/超时', () => {
  beforeEach(() => {
    clearAnalysisCache();
    clearClassificationConfusion();
    clearAnalysisFailures();
  });

  test('API 超时（chat 抛 TIMEOUT）→ 该用例 skipped', async () => {
    const { client } = createMockClient(async () => {
      throw { code: 'TIMEOUT', message: 'Request timed out' };
    });
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    expect(evals[0].skipped).toBe(true);
    expect(evals[0].skipReason).toContain('TIMEOUT');
  });

  test('网络错误（chat 抛 NETWORK_ERROR）→ skipped', async () => {
    const { client } = createMockClient(async () => {
      throw { code: 'NETWORK_ERROR', message: 'network down' };
    });
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[1]] });
    expect(evals[0].skipped).toBe(true);
    expect(evals[0].skipReason).toContain('NETWORK_ERROR');
  });

  test('非法响应（非 JSON）→ skipped', async () => {
    const { client } = createMockClient(() => okResponse('not-json{{{'));
    const evals = await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[2]] });
    expect(evals[0].skipped).toBe(true);
    expect(evals[0].skipReason).toContain('INVALID_AI_RESPONSE');
  });

  test('单个失败不影响其他用例（1 skip + 11 completed）', async () => {
    const { client } = createMockClient((_p, i) => {
      if (i === 0) throw { code: 'TIMEOUT', message: 'timeout' };
      return okResponse(JSON.stringify(buildOutputJson(REAL_BENCHMARK_CASES[i])));
    });
    const evals = await runRealBenchmark({ client });
    expect(evals.filter((e) => e.skipped)).toHaveLength(1);
    expect(evals.filter((e) => !e.skipped)).toHaveLength(11);
  });

  test('全部失败 → 全 skipped，不 throw', async () => {
    const { client } = createMockClient(async () => {
      throw { code: 'SERVER_ERROR', message: 'boom' };
    });
    const evals = await runRealBenchmark({ client });
    expect(evals.every((e) => e.skipped)).toBe(true);
  });

  test('skipped 不计入准确率分母（11 完成全对 → accuracy=1）', async () => {
    const { client } = createMockClient((_p, i) => {
      if (i === 0) throw { code: 'TIMEOUT', message: 'timeout' };
      return okResponse(JSON.stringify(buildOutputJson(REAL_BENCHMARK_CASES[i])));
    });
    const evals = await runRealBenchmark({ client });
    const metrics = summarizeRealBenchmark(evals);
    expect(metrics.skipped).toBe(1);
    expect(metrics.completed).toBe(11);
    expect(metrics.errorTypeAccuracy).toBe(1);
  });

  test('skipped 不写失败日志（分类失败才记录）', async () => {
    const { client } = createMockClient(async () => {
      throw { code: 'TIMEOUT', message: 'timeout' };
    });
    await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    expect(analysisFailureCount()).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────
// D. 混淆矩阵（任务3）
// ─────────────────────────────────────────────────────────────

describe('8.2 confusion tracking —— 错误分类混淆矩阵', () => {
  beforeEach(() => clearClassificationConfusion());

  test('recordClassificationConfusion 累计计数', () => {
    recordClassificationConfusion('CALCULATION_ERROR', 'CALCULATION_ERROR');
    recordClassificationConfusion('CALCULATION_ERROR', 'CALCULATION_ERROR');
    recordClassificationConfusion('CALCULATION_ERROR', 'CARELESS_ERROR');
    const matrix = getClassificationConfusionMatrix();
    expect(matrix.find((m) => m.expected === 'CALCULATION_ERROR' && m.actual === 'CALCULATION_ERROR')?.count).toBe(2);
    expect(matrix.find((m) => m.expected === 'CALCULATION_ERROR' && m.actual === 'CARELESS_ERROR')?.count).toBe(1);
  });

  test('矩阵按期望/实际类型排序', () => {
    recordClassificationConfusion('READING_ERROR', 'CARELESS_ERROR');
    recordClassificationConfusion('CALCULATION_ERROR', 'CARELESS_ERROR');
    const matrix = getClassificationConfusionMatrix();
    expect(matrix[0].expected).toBe('CALCULATION_ERROR');
  });

  test('clearClassificationConfusion 清空', () => {
    recordClassificationConfusion('A' as never, 'B' as never);
    clearClassificationConfusion();
    expect(classificationConfusionSize()).toBe(0);
  });

  test('formatClassificationMatrix 含标题与表头', () => {
    recordClassificationConfusion('MISCONCEPTION', 'KNOWLEDGE_GAP');
    const md = formatClassificationMatrix();
    expect(md).toContain('# 错误分类混淆矩阵');
    expect(md).toContain('| 期望类型 | 实际类型 | 次数 |');
    expect(md).toContain('| MISCONCEPTION | KNOWLEDGE_GAP | 1 |');
  });

  test('空矩阵格式化不崩溃', () => {
    const md = formatClassificationMatrix();
    expect(md).toContain('暂无数据');
  });

  test('runner 集成：成功运行后矩阵有条目', async () => {
    const { client } = buildSuccessClient();
    await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0], REAL_BENCHMARK_CASES[1]] });
    expect(classificationConfusionSize()).toBe(2);
  });

  test('runner 分类错误也记录矩阵（实际≠期望）', async () => {
    const badOutput = { ...buildOutputJson(REAL_BENCHMARK_CASES[0]), structuredKnowledgePoints: [{ name: 'x', category: 'calculation', confidence: 0.9 }] };
    const { client } = createMockClient(() => okResponse(JSON.stringify(badOutput)));
    await runRealBenchmark({ client, cases: [REAL_BENCHMARK_CASES[0]] });
    const matrix = getClassificationConfusionMatrix();
    expect(matrix.some((m) => m.expected === 'MISCONCEPTION' && m.actual === 'CALCULATION_ERROR')).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// E. errorEvidence 质量（任务4）
// ─────────────────────────────────────────────────────────────

describe('8.2 errorEvidenceQuality —— 证据质量校验', () => {
  test('缺失 → score 0, invalid', () => {
    const r = validateErrorEvidenceQuality(undefined, 'x=1');
    expect(r.score).toBe(0);
    expect(r.valid).toBe(false);
    expect(r.issues).toContain('缺少 errorEvidence');
  });

  test('空数组 → invalid', () => {
    const r = validateErrorEvidenceQuality([], 'x=1');
    expect(r.valid).toBe(false);
  });

  test('高质量证据（具体 location/reason + 引用学生答案）→ valid', () => {
    const r = validateErrorEvidenceQuality(
      [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }],
      'x=6',
    );
    expect(r.valid).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(0.75);
  });

  test('reason="因为粗心" → 空泛 → invalid', () => {
    const r = validateErrorEvidenceQuality(
      [{ location: '第二步移项', reason: '因为粗心', evidence: 'x=6' }],
      'x=6',
    );
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.includes('空泛'))).toBe(true);
  });

  test('reason="知识点不足" → 空泛 → invalid', () => {
    const r = validateErrorEvidenceQuality(
      [{ location: '第二步移项', reason: '知识点不足', evidence: 'x=6' }],
      'x=6',
    );
    expect(r.valid).toBe(false);
  });

  test('location="错误位置" → 空泛 → 扣分', () => {
    const r = validateErrorEvidenceQuality(
      [{ location: '错误位置', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }],
      'x=6',
    );
    expect(r.issues.some((i) => i.includes('空泛'))).toBe(true);
  });

  test('location 过短 → 扣分', () => {
    const r = validateErrorEvidenceQuality(
      [{ location: 'x', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }],
      'x=6',
    );
    expect(r.issues.some((i) => i.includes('过短'))).toBe(true);
  });

  test('evidence 未引用学生答案 → issue', () => {
    const r = validateErrorEvidenceQuality(
      [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: '完全无关内容' }],
      'x=6',
    );
    expect(r.issues.some((i) => i.includes('未引用学生答案'))).toBe(true);
  });

  test('多项证据取平均分', () => {
    const r = validateErrorEvidenceQuality(
      [
        { location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: 'x=6' },
        { location: 'x', reason: '因为粗心', evidence: '' },
      ],
      'x=6',
    );
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(1);
  });

  test('adjustConfidenceWithEvidenceQuality：高质量 → 置信度不变', () => {
    const quality = validateErrorEvidenceQuality(
      [{ location: '第二步移项', reason: '移项时未变号，导致结果错误', evidence: 'x=6' }],
      'x=6',
    );
    const adjusted = adjustConfidenceWithEvidenceQuality(0.7, quality);
    expect(adjusted.errorConfidence).toBe(0.7);
    expect(adjusted.needsReview).toBe(false);
  });

  test('低质量 → 置信度减半 + 强制人工复核', () => {
    const quality = validateErrorEvidenceQuality([{ location: '错误位置', reason: '因为粗心', evidence: '' }], 'x=6');
    const adjusted = adjustConfidenceWithEvidenceQuality(0.8, quality);
    expect(adjusted.errorConfidence).toBe(0.4);
    expect(adjusted.needsReview).toBe(true);
  });

  test('低质量且原置信度 0 → 保底 0.1', () => {
    const quality = validateErrorEvidenceQuality(undefined);
    const adjusted = adjustConfidenceWithEvidenceQuality(0, quality);
    expect(adjusted.errorConfidence).toBe(0.1);
    expect(adjusted.needsReview).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// F. 缓存 promptHash（任务5）
// ─────────────────────────────────────────────────────────────

describe('8.2 cache promptHash —— 防止 Prompt 修改污染', () => {
  beforeEach(() => clearAnalysisCache());

  test('hashPrompt 确定性：同字符串同 hash', () => {
    const p = 'prompt-v1 题目内容';
    expect(hashPrompt(p)).toBe(hashPrompt(p));
  });

  test('不同 prompt → 不同 hash', () => {
    expect(hashPrompt('prompt-v1 题目内容')).not.toBe(hashPrompt('prompt-v2 题目内容'));
  });

  test('buildAnalysisCacheKey 含 promptHash', () => {
    const key = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B', promptHash: 'abc123' });
    expect(key).toContain('abc123');
    expect(key.startsWith(`${ANALYSIS_CACHE_VERSION}|abc123|`)).toBe(true);
  });

  test('promptHash 变化 → key 变化（同题同答案）', () => {
    const k1 = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B', promptHash: 'h1' });
    const k2 = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B', promptHash: 'h2' });
    expect(k1).not.toBe(k2);
  });

  test('promptHash 缺省 → key 仍稳定（兼容旧调用）', () => {
    const k1 = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B' });
    const k2 = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B' });
    expect(k1).toBe(k2);
    expect(k1.startsWith(`${ANALYSIS_CACHE_VERSION}||`)).toBe(true);
  });

  test('analyzeFromVisionOutput 集成：相同输入第二次命中缓存（chat 1 次）', async () => {
    const { client, callCount } = createMockClient(() => okResponse(JSON.stringify({
      knowledgePoints: ['x'], errorReason: 'r', difficulty: 0.5, analysis: 'a',
    })));
    const vo: VisionOutput = {
      questionText: '相同的题目', options: [], studentAnswer: 'B', studentWork: null,
      correctAnswer: 'C', questionType: 'grammar', formulaText: null, visualElements: [], confidence: 0.9,
    };
    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' });
    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' });
    expect(callCount()).toBe(1);
  });

  test('prompt 不同（题干不同）→ 不命中缓存', async () => {
    const { client, callCount } = createMockClient(() => okResponse(JSON.stringify({
      knowledgePoints: ['x'], errorReason: 'r', difficulty: 0.5, analysis: 'a',
    })));
    const makeVo = (text: string): VisionOutput => ({
      questionText: text, options: [], studentAnswer: 'B', studentWork: null,
      correctAnswer: 'C', questionType: 'grammar', formulaText: null, visualElements: [], confidence: 0.9,
    });
    await analyzeFromVisionOutput(client, { visionOutput: makeVo('题1'), subjectName: '外语' });
    await analyzeFromVisionOutput(client, { visionOutput: makeVo('题2'), subjectName: '外语' });
    expect(callCount()).toBe(2);
  });
});

// ─────────────────────────────────────────────────────────────
// G. analysisFailureLogger（任务2）
// ─────────────────────────────────────────────────────────────

describe('8.2 analysisFailureLogger —— 失败案例记录', () => {
  beforeEach(() => clearAnalysisFailures());

  test('logAnalysisFailure 记录完整字段', () => {
    logAnalysisFailure({ caseId: 'math-1', expected: 'MISCONCEPTION', actual: 'CALCULATION_ERROR', errorType: 'CALCULATION_ERROR', confidence: 0.45, timestamp: '2026-01-01T00:00:00Z' });
    const records = getAnalysisFailures();
    expect(records).toHaveLength(1);
    expect(records[0].caseId).toBe('math-1');
    expect(records[0].expected).toBe('MISCONCEPTION');
    expect(records[0].actual).toBe('CALCULATION_ERROR');
    expect(records[0].errorType).toBe('CALCULATION_ERROR');
    expect(records[0].confidence).toBe(0.45);
    expect(records[0].timestamp).toBeTruthy();
  });

  test('记录字段集合不含隐私（用户ID/图片/题干）', () => {
    logAnalysisFailure({ caseId: 'x', expected: 'a', actual: 'b', errorType: 'b', confidence: 0.1, timestamp: 't' });
    const record = getAnalysisFailures()[0];
    const keys = Object.keys(record);
    for (const forbidden of ['userId', 'user_id', 'image', 'imageBase64', 'questionText', 'studentAnswer']) {
      expect(keys).not.toContain(forbidden);
    }
    // 记录内容也不应包含题干等私人数据
    expect(JSON.stringify(record)).not.toContain('questionText');
  });

  test('analysisFailureCount / clearAnalysisFailures', () => {
    logAnalysisFailure({ caseId: 'a', expected: 'x', actual: 'y', errorType: 'y', confidence: 0.1, timestamp: 't' });
    expect(analysisFailureCount()).toBe(1);
    clearAnalysisFailures();
    expect(analysisFailureCount()).toBe(0);
  });

  test('writeAnalysisFailures 写临时文件并返回条数', () => {
    logAnalysisFailure({ caseId: 'math-1', expected: 'MISCONCEPTION', actual: 'CALCULATION_ERROR', errorType: 'CALCULATION_ERROR', confidence: 0.45, timestamp: 't' });
    const tmp = path.join(os.tmpdir(), `analysis-failures-${Date.now()}.json`);
    try {
      const n = writeAnalysisFailures(tmp);
      expect(n).toBe(1);
      const content = JSON.parse(fs.readFileSync(tmp, 'utf8'));
      expect(content).toHaveLength(1);
      expect(content[0].caseId).toBe('math-1');
      expect(JSON.stringify(content)).not.toContain('userId');
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  });
});

// ─────────────────────────────────────────────────────────────
// H. 报告与工具函数
// ─────────────────────────────────────────────────────────────

describe('8.2 realBenchmarkReport —— 报告生成', () => {
  beforeEach(() => {
    clearAnalysisCache();
    clearClassificationConfusion();
    clearAnalysisFailures();
  });

  test('summarizeRealBenchmark：全成功指标', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    const m = summarizeRealBenchmark(evals);
    expect(m.total).toBe(12);
    expect(m.completed).toBe(12);
    expect(m.skipped).toBe(0);
    expect(m.errorTypeAccuracy).toBe(1);
    expect(m.knowledgePointAccuracy).toBe(1);
    expect(m.avgErrorEvidenceQuality).toBe(100);
    expect(m.avgSolutionCompleteness).toBe(1);
    expect(m.avgRecommendationQuality).toBe(1);
  });

  test('summarizeRealBenchmark：空列表不崩溃', () => {
    const m = summarizeRealBenchmark([]);
    expect(m.total).toBe(0);
    expect(m.errorTypeAccuracy).toBe(0);
  });

  test('generateRealBenchmarkReport 结构完整', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    const report = generateRealBenchmarkReport(evals);
    expect(report.generatedAt).toBeTruthy();
    expect(report.metrics.total).toBe(12);
    expect(report.evaluations).toHaveLength(12);
    expect(report.subjectStats.length).toBeGreaterThanOrEqual(6);
  });

  test('subjectStats 六科统计正确', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    const report = generateRealBenchmarkReport(evals);
    const math = report.subjectStats.find((s) => s.subject === 'math');
    expect(math).toBeDefined();
    expect(math!.total).toBe(6);
    expect(math!.accuracy).toBe(1);
  });

  test('formatRealBenchmarkReport 含全部章节', async () => {
    const { client } = buildSuccessClient();
    const evals = await runRealBenchmark({ client });
    const md = formatRealBenchmarkReport(generateRealBenchmarkReport(evals));
    expect(md).toContain('真实 AI 分析 Benchmark 报告');
    expect(md).toContain('总体评分');
    expect(md).toContain('错误类型准确率');
    expect(md).toContain('知识点准确率');
    expect(md).toContain('错误证据质量');
    expect(md).toContain('解法完整度');
    expect(md).toContain('推荐质量');
    expect(md).toContain('六科分类统计');
    expect(md).toContain('高风险/失败案例');
  });

  test('matchKnowledgePoint 匹配逻辑', () => {
    expect(matchKnowledgePoint('二次函数', ['二次函数最值', '导数'])).toBe(true);
    expect(matchKnowledgePoint('二次函数', ['导数'])).toBe(false);
    expect(matchKnowledgePoint('二次函数', [])).toBe(false);
    expect(matchKnowledgePoint('', ['x'])).toBe(false);
  });

  test('scoreSolutionCompleteness 分级', () => {
    const full = { solution: '正确解法的完整步骤说明，足够长以满足评分标准' };
    const short = { solution: '简略解法但包含关键步骤' };
    const none = { analysis: '只有解析内容，没有独立解法，这段分析足够长以构成有效解析文本内容' };
    const empty = {};
    expect(scoreSolutionCompleteness(full as never)).toBe(1);
    expect(scoreSolutionCompleteness(short as never)).toBe(0.7);
    expect(scoreSolutionCompleteness(none as never)).toBe(0.5);
    expect(scoreSolutionCompleteness(empty as never)).toBe(0);
  });
});
