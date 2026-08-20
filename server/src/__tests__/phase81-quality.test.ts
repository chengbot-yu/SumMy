/**
 * server/src/__tests__/phase81-quality.test.ts —— Phase 8.1 AI 错题分析质量验证测试。
 *
 * 覆盖：
 *   - 三层评分模型 errorConfidence（low/medium/high 分档 + needsReview）
 *   - 低置信不强分（UNKNOWN + needsReview）
 *   - DeepSeek errorEvidence 字段（校验/透传/兼容/Prompt）
 *   - knowledgeLink.knowledgeTrend（improving/stable/declining）
 *   - reviewRecommendation.recommendationReasonDetail
 *   - analysisCache.cacheVersion（旧版本失效）
 *   - benchmark 报告（六科统计/混淆矩阵/高风险案例/改进建议）
 */

import { classifyErrorPattern } from '../features/analysis/errorClassification';
import { buildKnowledgeLink } from '../features/analysis/knowledgeLink';
import { generateReviewRecommendation } from '../features/recommendation/reviewRecommendation';
import {
  ANALYSIS_CACHE_VERSION,
  buildAnalysisCacheKey,
  getCachedAnalysis,
  setCachedAnalysis,
  hasCachedAnalysis,
  clearAnalysisCache,
  isAnalysisCacheEntryValid,
} from '../deepseek/analysisCache';
import { validateAnalysisJson, analyzeFromVisionOutput } from '../deepseek/analysis';
import { evaluateAnalysisCase, summarizeAnalysisBenchmark } from '../features/analysis/benchmark/analysisBenchmark';
import { generateAnalysisReport, formatAnalysisReport } from '../features/analysis/benchmark/analysisBenchmarkReport';
import { ANALYSIS_BENCHMARK_CASES } from '../features/analysis/benchmark/analysisBenchmarkCases';
import type { AnalysisEvaluation } from '../features/analysis/benchmark/analysisBenchmarkTypes';
import type { DeepSeekClient } from '../deepseek/client';
import type { VisionOutput } from '../vision/types';

const SIX_SUBJECTS = ['math', 'chinese', 'foreign', 'politics', 'history', 'geography'];

// ─────────────────────────────────────────────────────────────
// A. 三层评分模型 + errorConfidence（Task 2）
// ─────────────────────────────────────────────────────────────

describe('8.1 三层评分模型 —— errorConfidence / needsReview', () => {
  test('L1 单层（category=calculation）→ CALCULATION_ERROR + 低置信 needsReview', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '计算 3²+4²', studentAnswer: '25', correctAnswer: '25',
      structuredKnowledgePoints: [{ name: '平方计算', category: 'calculation', confidence: 0.9 }],
    });
    expect(r.type).toBe('CALCULATION_ERROR');
    expect(r.errorConfidence).toBeLessThan(0.5);
    expect(r.needsReview).toBe(true);
  });

  test('L1+L2 一致（calculation + 运算文本）→ 中置信（0.5-0.8）needsReview=false', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '计算', studentAnswer: '25', correctAnswer: '25',
      structuredKnowledgePoints: [{ name: 'x', category: 'calculation', confidence: 0.9 }],
      analysis: '学生在运算过程中出错',
    });
    expect(r.type).toBe('CALCULATION_ERROR');
    expect(r.errorConfidence).toBeGreaterThanOrEqual(0.5);
    expect(r.errorConfidence).toBeLessThan(0.8);
    expect(r.needsReview).toBe(false);
  });

  test('L3 单层（短答案不同）→ CARELESS_ERROR + needsReview', () => {
    const r = classifyErrorPattern({ subject: 'math', questionText: '题', studentAnswer: 'B', correctAnswer: 'C' });
    expect(r.type).toBe('CARELESS_ERROR');
    expect(r.errorConfidence).toBeLessThan(0.5);
    expect(r.needsReview).toBe(true);
  });

  test('L3 长答案完全无关 → KNOWLEDGE_GAP（知识漏洞）', () => {
    const r = classifyErrorPattern({ subject: 'history', questionText: '题', studentAnswer: '贞观之治', correctAnswer: '开元盛世' });
    expect(r.type).toBe('KNOWLEDGE_GAP');
  });

  test('三层一致（memory + 未掌握 + 长无关答案）→ KNOWLEDGE_GAP + 高置信（>=0.8）', () => {
    const r = classifyErrorPattern({
      subject: 'geography', questionText: '题', studentAnswer: '贞观之治', correctAnswer: '开元盛世',
      structuredKnowledgePoints: [{ name: 'x', category: 'memory', confidence: 0.8 }],
      analysis: '学生对相关知识未掌握',
    });
    expect(r.type).toBe('KNOWLEDGE_GAP');
    expect(r.errorConfidence).toBeGreaterThanOrEqual(0.8);
    expect(r.needsReview).toBe(false);
  });

  test('L1 冲突时最高优先（category=concept 覆盖 L2/L3 粗心）', () => {
    const r = classifyErrorPattern({
      subject: 'chinese', questionText: '题', studentAnswer: 'B', correctAnswer: 'C',
      structuredKnowledgePoints: [{ name: 'x', category: 'concept', confidence: 0.85 }],
      analysis: '粗心笔误导致',
    });
    expect(r.type).toBe('MISCONCEPTION');
  });

  test('无任何信号 → UNKNOWN + errorConfidence=0 + needsReview=true（禁止强行分类）', () => {
    const r = classifyErrorPattern({ subject: 'politics', questionText: '题', studentAnswer: '', correctAnswer: null });
    expect(r.type).toBe('UNKNOWN');
    expect(r.errorConfidence).toBe(0);
    expect(r.needsReview).toBe(true);
  });

  test('低置信 <0.5 → needsReview=true', () => {
    const r = classifyErrorPattern({ subject: 'math', questionText: '题', studentAnswer: 'A', correctAnswer: 'B', analysis: '粗心' });
    expect(r.errorConfidence).toBeLessThan(0.5);
    expect(r.needsReview).toBe(true);
  });

  test('中置信（0.5-0.8）→ needsReview=false', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '题', studentAnswer: '25', correctAnswer: '25',
      structuredKnowledgePoints: [{ name: 'x', category: 'calculation', confidence: 0.9 }],
      analysis: '学生在运算过程中出错',
    });
    expect(r.errorConfidence).toBeGreaterThanOrEqual(0.5);
    expect(r.errorConfidence).toBeLessThan(0.8);
    expect(r.needsReview).toBe(false);
  });

  test('高置信（>=0.8）→ needsReview=false', () => {
    const r = classifyErrorPattern({
      subject: 'history', questionText: '题', studentAnswer: '贞观之治', correctAnswer: '开元盛世',
      structuredKnowledgePoints: [{ name: 'x', category: 'memory', confidence: 0.8 }],
      analysis: '学生对相关知识未掌握',
    });
    expect(r.errorConfidence).toBeGreaterThanOrEqual(0.8);
    expect(r.needsReview).toBe(false);
  });

  test('六科统一：六科相同信号 → 相同分类（无单科分支）', () => {
    for (const s of SIX_SUBJECTS) {
      const r = classifyErrorPattern({ subject: s, questionText: '题', studentAnswer: 'a', correctAnswer: 'b', analysis: '概念理解错误' });
      expect(r.type).toBe('MISCONCEPTION');
    }
  });

  test('errorConfidence 范围恒在 0-1', () => {
    const inputs = [
      { subject: 'math', questionText: '题', studentAnswer: 'B', correctAnswer: 'C' },
      { subject: 'chinese', questionText: '题', studentAnswer: 'x', correctAnswer: 'y', analysis: '计算错误' },
      { subject: 'foreign', questionText: '题', studentAnswer: '', correctAnswer: null },
    ];
    for (const input of inputs) {
      const r = classifyErrorPattern(input);
      expect(r.errorConfidence).toBeGreaterThanOrEqual(0);
      expect(r.errorConfidence).toBeLessThanOrEqual(1);
    }
  });

  test('needsReview 与 errorConfidence 分档一致（>=0.5 ⟺ 不需复核）', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '题', studentAnswer: '25', correctAnswer: '25',
      structuredKnowledgePoints: [{ name: 'x', category: 'calculation', confidence: 0.9 }],
      analysis: '学生在运算过程中出错',
    });
    expect((r.errorConfidence ?? 0) >= 0.5).toBe(!r.needsReview);
  });
});

// ─────────────────────────────────────────────────────────────
// B. errorEvidence 字段（Task 3）
// ─────────────────────────────────────────────────────────────

describe('8.1 errorEvidence —— DeepSeek 错误证据字段', () => {
  const base = {
    knowledgePoints: ['知识点'],
    errorReason: '错误原因',
    difficulty: 0.5,
    analysis: '解析',
  };

  test('合法对象数组 → 解析透传', () => {
    const r = validateAnalysisJson(JSON.stringify({
      ...base,
      errorEvidence: [{ location: '第二步积分换元', reason: '换元错误', evidence: '∫x dx = x²' }],
    }));
    expect(r.valid).toBe(true);
    if (r.valid) {
      expect(r.output.errorEvidence).toEqual([{ location: '第二步积分换元', reason: '换元错误', evidence: '∫x dx = x²' }]);
    }
  });

  test('多项 errorEvidence → 全部透传', () => {
    const r = validateAnalysisJson(JSON.stringify({
      ...base,
      errorEvidence: [
        { location: '第1步', reason: 'a', evidence: 'a1' },
        { location: '第2步', reason: 'b', evidence: 'b1' },
      ],
    }));
    expect(r.valid).toBe(true);
    if (r.valid) expect(r.output.errorEvidence).toHaveLength(2);
  });

  test('项缺 location → 失败', () => {
    const r = validateAnalysisJson(JSON.stringify({ ...base, errorEvidence: [{ reason: 'x', evidence: 'y' }] }));
    expect(r.valid).toBe(false);
    if (!r.valid) expect(r.error).toContain('errorEvidence');
  });

  test('项缺 reason → 失败', () => {
    const r = validateAnalysisJson(JSON.stringify({ ...base, errorEvidence: [{ location: 'x', evidence: 'y' }] }));
    expect(r.valid).toBe(false);
  });

  test('项缺 evidence → 失败', () => {
    const r = validateAnalysisJson(JSON.stringify({ ...base, errorEvidence: [{ location: 'x', reason: 'y' }] }));
    expect(r.valid).toBe(false);
  });

  test('errorEvidence 非数组 → 失败', () => {
    const r = validateAnalysisJson(JSON.stringify({ ...base, errorEvidence: 'not-array' }));
    expect(r.valid).toBe(false);
  });

  test('errorEvidence 缺失 → 不失败（可选字段兼容旧数据）', () => {
    const r = validateAnalysisJson(JSON.stringify(base));
    expect(r.valid).toBe(true);
    if (r.valid) expect(r.output.errorEvidence).toBeUndefined();
  });

  test('errorEvidence 空数组 → 合法', () => {
    const r = validateAnalysisJson(JSON.stringify({ ...base, errorEvidence: [] }));
    expect(r.valid).toBe(true);
  });

  test('旧数据（无 errorEvidence 等新字段）→ 兼容不失败', () => {
    const r = validateAnalysisJson(JSON.stringify({ ...base }));
    expect(r.valid).toBe(true);
  });

  test('单题 Prompt 包含 errorEvidence JSON 示例与第15条要求', async () => {
    const captured = { prompt: '' };
    const client = {
      chat: async (params: { messages: Array<{ content: string }> }) => {
        captured.prompt = params.messages[0].content;
        return {
          content: JSON.stringify({ knowledgePoints: ['x'], errorReason: 'r', difficulty: 0.5, analysis: 'a' }),
          model: 'deepseek-chat',
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        };
      },
    } as unknown as DeepSeekClient;

    const vo: VisionOutput = {
      questionText: '题目文本',
      options: [],
      studentAnswer: 'B',
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.9,
    };

    clearAnalysisCache();
    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' });

    expect(captured.prompt).toContain('"errorEvidence"');
    expect(captured.prompt).toContain('"location"');
    expect(captured.prompt).toContain('15. errorEvidence：错误证据数组');
    expect(captured.prompt).toContain('禁止编造');
  });
});

// ─────────────────────────────────────────────────────────────
// C. knowledgeTrend（Task 4）
// ─────────────────────────────────────────────────────────────

describe('8.1 knowledgeTrend —— 最近5次错误趋势', () => {
  test('错误率下降 → improving', () => {
    const link = buildKnowledgeLink({
      knowledgePoint: '二次函数', errorCount: 5, lastErrorTime: 't',
      recentErrors: [true, true, false, false, false],
    });
    expect(link.knowledgeTrend).toBe('improving');
  });

  test('错误率上升 → declining', () => {
    const link = buildKnowledgeLink({
      knowledgePoint: '导数', errorCount: 5, lastErrorTime: 't',
      recentErrors: [false, false, true, true, true],
    });
    expect(link.knowledgeTrend).toBe('declining');
  });

  test('错误率持平 → stable', () => {
    const link = buildKnowledgeLink({
      knowledgePoint: '文言虚词', errorCount: 4, lastErrorTime: 't',
      recentErrors: [true, false, true, false],
    });
    expect(link.knowledgeTrend).toBe('stable');
  });

  test('数据不足（<2 条）→ knowledgeTrend 为 undefined', () => {
    const link = buildKnowledgeLink({ knowledgePoint: 'x', errorCount: 1, lastErrorTime: 't', recentErrors: [true] });
    expect(link.knowledgeTrend).toBeUndefined();
  });

  test('无 recentErrors → knowledgeTrend 为 undefined', () => {
    const link = buildKnowledgeLink({ knowledgePoint: 'x', errorCount: 1, lastErrorTime: 't' });
    expect(link.knowledgeTrend).toBeUndefined();
  });

  test('只取最近 5 条（前序错误不影响）', () => {
    const link = buildKnowledgeLink({
      knowledgePoint: 'x', errorCount: 10, lastErrorTime: 't',
      recentErrors: [true, true, true, true, true, true, true, false, false, false],
    });
    // 最近5条 = [true, true, false, false, false] → improving
    expect(link.knowledgeTrend).toBe('improving');
  });

  test('六科统一：趋势计算与科目无关', () => {
    for (const s of SIX_SUBJECTS) {
      const link = buildKnowledgeLink({
        knowledgePoint: `${s}-知识点`, errorCount: 5, lastErrorTime: 't',
        recentErrors: [true, true, false, false, false],
      });
      expect(link.knowledgeTrend).toBe('improving');
    }
  });
});

// ─────────────────────────────────────────────────────────────
// D. recommendationReasonDetail（Task 5）
// ─────────────────────────────────────────────────────────────

describe('8.1 recommendationReasonDetail —— 推荐原因详情', () => {
  test('连续错误>=3 → detail 含「连续」', () => {
    const r = generateReviewRecommendation({ knowledgePoint: '二次函数', mastery: 0.5, wrongCount: 3, totalAttempts: 3, consecutiveWrong: 3 });
    expect(r.recommendationReasonDetail).toBeDefined();
    expect(r.recommendationReasonDetail).toContain('连续');
    expect(r.recommendationReasonDetail).toContain('3');
  });

  test('mastery<0.4 → detail 含「掌握度」与具体数值', () => {
    const r = generateReviewRecommendation({ knowledgePoint: '导数', mastery: 0.3, wrongCount: 2, totalAttempts: 5 });
    expect(r.recommendationReasonDetail).toBeDefined();
    expect(r.recommendationReasonDetail).toContain('掌握度');
    expect(r.recommendationReasonDetail).toContain('0.30');
  });

  test('近期错误7天内 → detail 含「7 天」', () => {
    const r = generateReviewRecommendation({ knowledgePoint: 'x', mastery: 0.6, wrongCount: 1, totalAttempts: 2, lastWrongDaysAgo: 2 });
    expect(r.recommendationReasonDetail).toBeDefined();
    expect(r.recommendationReasonDetail).toContain('7 天');
  });

  test('掌握较好（low）→ detail 仍存在并解释原因', () => {
    const r = generateReviewRecommendation({ knowledgePoint: 'x', mastery: 0.9, wrongCount: 0, totalAttempts: 1 });
    expect(r.recommendationReasonDetail).toBeDefined();
    expect(r.recommendationReasonDetail).toContain('掌握度');
  });

  test('六科统一：六科均生成 detail', () => {
    for (const s of SIX_SUBJECTS) {
      const r = generateReviewRecommendation({ knowledgePoint: `${s}-知识点`, mastery: 0.3, wrongCount: 3, totalAttempts: 3 });
      expect(r.recommendationReasonDetail).toBeDefined();
      expect(r.recommendationReasonDetail!.length).toBeGreaterThan(10);
    }
  });
});

// ─────────────────────────────────────────────────────────────
// E. analysisCache.cacheVersion（Task 6）
// ─────────────────────────────────────────────────────────────

describe('8.1 analysisCache —— cacheVersion 防旧缓存污染', () => {
  beforeEach(() => clearAnalysisCache());

  test('缓存 key 包含版本前缀', () => {
    const key = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B' });
    expect(key.startsWith(`${ANALYSIS_CACHE_VERSION}|`)).toBe(true);
    expect(key).toContain(ANALYSIS_CACHE_VERSION);
  });

  test('版本不匹配（旧版本）→ 条目无效', () => {
    expect(isAnalysisCacheEntryValid({ version: 'v0', cachedAt: Date.now() })).toBe(false);
  });

  test('版本匹配且未过期 → 条目有效', () => {
    expect(isAnalysisCacheEntryValid({ version: ANALYSIS_CACHE_VERSION, cachedAt: Date.now() })).toBe(true);
  });

  test('已过期（25小时前）→ 条目无效', () => {
    expect(isAnalysisCacheEntryValid({ version: ANALYSIS_CACHE_VERSION, cachedAt: Date.now() - 25 * 60 * 60 * 1000 })).toBe(false);
  });

  test('当前版本 set/get/has 正常往返', () => {
    const key = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B' });
    setCachedAnalysis(key, { output: 'result' });
    expect(hasCachedAnalysis(key)).toBe(true);
    expect(getCachedAnalysis(key)).toEqual({ output: 'result' });
  });

  test('相同输入（含版本前缀）→ key 稳定一致', () => {
    const k1 = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B' });
    const k2 = buildAnalysisCacheKey({ questionText: '题', studentAnswer: 'A', correctAnswer: 'B' });
    expect(k1).toBe(k2);
  });
});

// ─────────────────────────────────────────────────────────────
// F. Benchmark 报告（Task 1）
// ─────────────────────────────────────────────────────────────

describe('8.1 Benchmark —— AI 分析质量评估报告', () => {
  const descriptions: Record<string, string> = {};
  const evals = ANALYSIS_BENCHMARK_CASES.map((c) => {
    descriptions[c.id] = c.description;
    return evaluateAnalysisCase(c);
  });

  test('12 个用例全部评估，无崩溃', () => {
    const metrics = summarizeAnalysisBenchmark(evals);
    expect(metrics.total).toBe(12);
  });

  test('六科覆盖：6 科全部出现', () => {
    const report = generateAnalysisReport(evals, descriptions);
    const subjects = report.subjectStats.map((s) => s.subject);
    for (const s of SIX_SUBJECTS) {
      expect(subjects).toContain(s);
    }
  });

  test('六科分类统计：每科 accuracy 有效（0-1）', () => {
    const report = generateAnalysisReport(evals, descriptions);
    for (const stat of report.subjectStats) {
      expect(stat.total).toBeGreaterThan(0);
      expect(stat.accuracy).toBeGreaterThanOrEqual(0);
      expect(stat.accuracy).toBeLessThanOrEqual(1);
      expect(stat.correct).toBeLessThanOrEqual(stat.total);
    }
  });

  test('错误类型混淆矩阵：存在对角线条目（期望=实际）', () => {
    const report = generateAnalysisReport(evals, descriptions);
    expect(report.confusionMatrix.length).toBeGreaterThan(0);
    const hasDiagonal = report.confusionMatrix.some((m) => m.expected === m.actual);
    expect(hasDiagonal).toBe(true);
  });

  test('当前用例全部分类正确 → 高风险案例为空', () => {
    const report = generateAnalysisReport(evals, descriptions);
    expect(report.highRiskCases).toHaveLength(0);
  });

  test('构造分类错误用例 → 高风险案例非空且含描述', () => {
    const fake: AnalysisEvaluation = {
      caseId: 'fake-1',
      subject: 'math',
      expectedErrorType: 'CALCULATION_ERROR',
      actualErrorType: 'CARELESS_ERROR',
      errorTypeCorrect: false,
      knowledgePointMatch: true,
      solutionQuality: 0.4,
      avoidMethodQuality: 0.3,
      recommendationQuality: 0.3,
      errors: ['errorType=...'],
    };
    const report = generateAnalysisReport([fake], { 'fake-1': '伪造失败案例' });
    expect(report.highRiskCases).toHaveLength(1);
    expect(report.highRiskCases[0].description).toBe('伪造失败案例');
    expect(report.highRiskCases[0].expected).toBe('CALCULATION_ERROR');
    expect(report.highRiskCases[0].actual).toBe('CARELESS_ERROR');
  });

  test('高准确率 → 改进建议含「良好」', () => {
    const report = generateAnalysisReport(evals, descriptions);
    expect(report.suggestions.length).toBeGreaterThan(0);
    expect(report.suggestions.some((s) => s.includes('良好'))).toBe(true);
  });

  test('格式化为 Markdown：包含全部报告章节', () => {
    const report = generateAnalysisReport(evals, descriptions);
    const md = formatAnalysisReport(report);
    expect(md).toContain('总体准确率');
    expect(md).toContain('六科分类统计');
    expect(md).toContain('错误类型混淆矩阵');
    expect(md).toContain('高风险案例');
    expect(md).toContain('改进建议');
  });

  test('格式化包含错误类型准确率数值', () => {
    const report = generateAnalysisReport(evals, descriptions);
    const md = formatAnalysisReport(report);
    expect(md).toContain('错误类型准确率');
    expect(md).toMatch(/\| 错误类型准确率 \| \d+% \|/);
  });
});
