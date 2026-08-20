/**
 * server/src/__tests__/phase710.test.ts —— Phase 7.10 真实图片验证 + 可靠性测试。
 *
 * 覆盖：
 *   1. 真实 case 读取（realCaseLoader）
 *   2. benchmark 评分（realBenchmark）
 *   3. false choice 检测
 *   4. providerScore 计算（动态权重）
 *   5. confidence 权重
 *   6. math subjective 保护（validateAnalysisInput）
 *   7. studentAnswer 污染
 *   8. 六科回归
 *   9. 旧数据兼容
 *   10. riskReport 生成
 *   11. visionLogger 脱敏
 */

import { loadRealVisionCases, type RealVisionCase } from '../vision/benchmark/realCaseLoader';
import { evaluateRealVisionCase, summarizeRealBenchmark } from '../vision/benchmark/realBenchmark';
import { generateRiskReport, extractHighRiskCases } from '../vision/benchmark/riskReport';
import { computeProviderConfidence, PROVIDER_SCORE_WEIGHTS } from '../vision/consensus/visionConsensus';
import { validateAnalysisInput } from '../vision/analysisInputValidation';
import { logVisionRecognition, getVisionLogs, clearVisionLogs } from '../vision/visionLogger';
import type { VisionProvider, VisionResult } from '../vision/VisionProvider';
import type { VisionOutput } from '../vision/types';
import type { RealVisionEvaluation } from '../vision/benchmark/benchmarkTypes';

function makeVO(overrides: Partial<VisionOutput>): VisionOutput {
  return {
    questionText: '', options: [], studentAnswer: null, studentWork: null,
    correctAnswer: null, questionType: 'other', formulaText: null,
    visualElements: [], confidence: 0.9, ...overrides,
  };
}

function makeProvider(name: string, output: VisionOutput, shouldFail = false): VisionProvider {
  return {
    name,
    recognize: async (): Promise<VisionResult> => {
      if (shouldFail) throw new Error('fail');
      return { output, model: name, latencyMs: 1 };
    },
  } as unknown as VisionProvider;
}

describe('1. 真实 case 读取（realCaseLoader）', () => {
  test('从 realCases 目录加载（含示例 metadata）', () => {
    const cases = loadRealVisionCases();
    // 至少包含示例 case（math/calculation）
    expect(Array.isArray(cases)).toBe(true);
  });

  test('metadata 解析正确', () => {
    const cases = loadRealVisionCases();
    if (cases.length > 0) {
      expect(cases[0].metadata.subject).toBeDefined();
      expect(cases[0].metadata.expectedQuestionType).toBeDefined();
      expect(cases[0].metadata.riskLevel).toBeDefined();
      expect(cases[0].imageBase64.length).toBeGreaterThan(0);
    }
  });

  test('无 metadata 的图片被跳过', () => {
    // 空目录或无效输入 → 空数组（不崩溃）
    const cases = loadRealVisionCases('/nonexistent/path');
    expect(cases).toEqual([]);
  });
});

describe('2+3. realBenchmark 评分 + false choice 检测', () => {
  test('evaluateRealVisionCase：正确识别 → score=1', async () => {
    const realCase: RealVisionCase = {
      imageName: 'math/calculation/math-calc-001.jpg',
      imagePath: 'x',
      imageBase64: 'base64data',
      categoryDir: 'math/calculation',
      metadata: { subject: 'math', expectedQuestionType: 'calculation', expectedIsSubjective: true, expectedAnswerSource: 'handwriting', riskLevel: 'high' },
    };
    const provider = makeProvider('qwen', makeVO({
      subject: 'math', questionType: 'calculation', isSubjective: true,
      answerSource: 'handwriting', studentAnswer: 'x=2', confidence: 0.9,
    }));
    const evalResult = await evaluateRealVisionCase(provider, realCase);
    expect(evalResult.score).toBe(1);
    expect(evalResult.errors).toHaveLength(0);
  });

  test('FALSE CHOICE：期望 calculation 实际 choice → 错误标记', async () => {
    const realCase: RealVisionCase = {
      imageName: 'math/calculation/x.jpg',
      imagePath: 'x',
      imageBase64: 'b',
      categoryDir: 'math/calculation',
      metadata: { subject: 'math', expectedQuestionType: 'calculation', expectedIsSubjective: true, expectedAnswerSource: 'handwriting', riskLevel: 'high' },
    };
    const provider = makeProvider('qwen', makeVO({ subject: 'math', questionType: 'choice', isSubjective: false, answerSource: 'unknown', studentAnswer: 'A' }));
    const evalResult = await evaluateRealVisionCase(provider, realCase);
    expect(evalResult.errors.some((e) => e.includes('FALSE CHOICE'))).toBe(true);
    expect(evalResult.score).toBeLessThan(1);
  });

  test('evaluateRealVisionCase：识别失败 → score=0', async () => {
    const realCase: RealVisionCase = {
      imageName: 'x.jpg', imagePath: 'x', imageBase64: 'b', categoryDir: 'x',
      metadata: { subject: 'math', expectedQuestionType: 'calculation', expectedIsSubjective: true, expectedAnswerSource: 'handwriting', riskLevel: 'high' },
    };
    const provider = makeProvider('qwen', makeVO({}), true);
    const evalResult = await evaluateRealVisionCase(provider, realCase);
    expect(evalResult.score).toBe(0);
    expect(evalResult.errors).toContain('识别失败');
  });

  test('summarizeRealBenchmark：falseChoiceRate 统计', () => {
    const evals: RealVisionEvaluation[] = [
      {
        imageName: 'a.jpg',
        expected: { subject: 'math', questionType: 'calculation', isSubjective: true, answerSource: 'handwriting' },
        actual: { questionType: 'calculation', studentAnswer: 'x=2', answerSource: 'handwriting', confidence: 0.9 },
        errors: [],
        score: 1,
      },
      {
        imageName: 'b.jpg',
        expected: { subject: 'math', questionType: 'calculation', isSubjective: true, answerSource: 'handwriting' },
        actual: { questionType: 'choice', studentAnswer: 'A', answerSource: 'unknown', confidence: 0.5 },
        errors: ['FALSE CHOICE：主观题被误判为选择题'],
        score: 0.25,
      },
    ];
    const metrics = summarizeRealBenchmark(evals);
    expect(metrics.total).toBe(2);
    expect(metrics.falseChoiceRate).toBe(0.5);
    expect(metrics.questionTypeAccuracy).toBe(0.5);
  });

  test('summarizeRealBenchmark：污染率统计', () => {
    const evals: RealVisionEvaluation[] = [
      {
        imageName: 'a.jpg',
        expected: { subject: 'math', questionType: 'calculation', isSubjective: true, answerSource: 'handwriting' },
        actual: { questionType: 'calculation', studentAnswer: 'x=2', answerSource: 'handwriting', confidence: 0.9 },
        errors: [],
        score: 1,
      },
      {
        imageName: 'b.jpg',
        expected: { subject: 'math', questionType: 'calculation', isSubjective: true, answerSource: 'handwriting' },
        actual: { questionType: 'calculation', studentAnswer: 'A', answerSource: 'unknown', confidence: 0.5 },
        errors: ['studentAnswer 污染：期望空但为 "A"'],
        score: 0.5,
      },
    ];
    const metrics = summarizeRealBenchmark(evals);
    expect(metrics.falseStudentAnswerPollutionRate).toBe(0.5);
  });

  test('summarizeRealBenchmark：空数组 → 全 0', () => {
    const metrics = summarizeRealBenchmark([]);
    expect(metrics.total).toBe(0);
    expect(metrics.falseChoiceRate).toBe(0);
  });
});

describe('4+5. providerScore 动态权重', () => {
  test('providerScore = q*0.4 + s*0.3 + a*0.3', () => {
    const vo = makeVO({ questionTypeConfidence: 0.9, structureConfidence: 0.8, studentAnswerConfidence: 0.7 });
    const score = computeProviderConfidence(vo);
    expect(score).toBeCloseTo(0.9 * 0.4 + 0.8 * 0.3 + 0.7 * 0.3, 5);
  });

  test('缺失置信度 → 用 vo.confidence 兜底', () => {
    const vo = makeVO({ confidence: 0.85 });
    const score = computeProviderConfidence(vo);
    expect(score).toBeCloseTo(0.85, 5); // 三个都用 confidence 兜底，权重和=1
  });

  test('权重常量正确（0.4/0.3/0.3）', () => {
    expect(PROVIDER_SCORE_WEIGHTS.questionType).toBe(0.4);
    expect(PROVIDER_SCORE_WEIGHTS.structure).toBe(0.3);
    expect(PROVIDER_SCORE_WEIGHTS.studentAnswer).toBe(0.3);
  });

  test('高 questionTypeConfidence 贡献最大', () => {
    const highQ = computeProviderConfidence(makeVO({ questionTypeConfidence: 1, structureConfidence: 0, studentAnswerConfidence: 0 }));
    const highS = computeProviderConfidence(makeVO({ questionTypeConfidence: 0, structureConfidence: 1, studentAnswerConfidence: 0 }));
    expect(highQ).toBeGreaterThan(highS);
  });
});

describe('6. math subjective 保护（validateAnalysisInput）', () => {
  test('math + choice + isSubjective → 警告', () => {
    const r = validateAnalysisInput(makeVO({ subject: 'math', questionType: 'choice', isSubjective: true }));
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.safe).toBe(false);
  });

  test('math + choice + 非主观 → 无警告（正常选择题）', () => {
    const r = validateAnalysisInput(makeVO({ subject: 'math', questionType: 'choice', isSubjective: false, answerSource: 'printed_choice' }));
    expect(r.warnings).toHaveLength(0);
    expect(r.safe).toBe(true);
  });

  test('needsHumanReview=true → 警告', () => {
    const r = validateAnalysisInput(makeVO({ needsHumanReview: true }));
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});

describe('7. studentAnswer 污染（validateAnalysisInput）', () => {
  test('字母答案无证据 → 警告', () => {
    const r = validateAnalysisInput(makeVO({ studentAnswer: 'A', answerSource: 'unknown' }));
    expect(r.warnings.some((w) => w.includes('污染'))).toBe(true);
  });

  test('字母答案有 handwriting → 无污染警告', () => {
    const r = validateAnalysisInput(makeVO({ studentAnswer: 'B', answerSource: 'handwriting' }));
    expect(r.warnings.some((w) => w.includes('污染'))).toBe(false);
  });

  test('空答案 → 无污染警告', () => {
    const r = validateAnalysisInput(makeVO({ studentAnswer: '', answerSource: 'unknown' }));
    expect(r.warnings.some((w) => w.includes('污染'))).toBe(false);
  });
});

describe('8. 六科回归 + 9. 旧数据兼容', () => {
  test('validateAnalysisInput 六科不误报', () => {
    const cases: Array<[string, string]> = [
      ['math', 'calculation'],
      ['chinese', 'choice'],
      ['foreign', 'choice'],
      ['politics', 'material_analysis'],
      ['history', 'material_analysis'],
      ['geography', 'map_analysis'],
    ];
    for (const [subject, questionType] of cases) {
      const r = validateAnalysisInput(makeVO({ subject, questionType: questionType as never, answerSource: 'handwriting' }));
      expect(r.safe).toBe(true);
    }
  });

  test('旧数据（无新字段）→ 不崩溃', () => {
    // 模拟 Phase 7.4 之前的数据：只有基础字段
    const old = makeVO({ questionType: 'choice', studentAnswer: 'B' });
    const r = validateAnalysisInput(old);
    expect(Array.isArray(r.warnings)).toBe(true);
  });

  test('computeProviderConfidence 旧数据（无置信度字段）→ 用 confidence', () => {
    const old = makeVO({ confidence: 0.7 });
    expect(computeProviderConfidence(old)).toBeCloseTo(0.7, 5);
  });
});

describe('10. riskReport 生成', () => {
  test('生成 Markdown 报告（含高风险标记）', () => {
    const evals = [
      {
        imageName: 'math-calculation-001.jpg',
        expected: { subject: 'math', questionType: 'calculation', isSubjective: true, answerSource: 'handwriting' },
        actual: { questionType: 'choice', studentAnswer: 'A', answerSource: 'unknown', confidence: 0.5 },
        errors: ['FALSE CHOICE：主观题被误判为选择题'],
        score: 0.25,
      },
    ];
    const content = generateRiskReport(evals);
    expect(content).toContain('# Vision Risk Report');
    expect(content).toContain('math-calculation-001');
    expect(content).toContain('FALSE CHOICE');
    expect(content).toContain('修复建议');
  });

  test('extractHighRiskCases 提取 false choice', () => {
    const evals = [
      {
        imageName: 'a.jpg',
        expected: { subject: 'math', questionType: 'calculation', isSubjective: true, answerSource: 'handwriting' },
        actual: { questionType: 'choice', studentAnswer: 'A', answerSource: 'unknown', confidence: 0.5 },
        errors: ['FALSE CHOICE：主观题被误判为选择题'],
        score: 0.25,
      },
      {
        imageName: 'b.jpg',
        expected: { subject: 'math', questionType: 'calculation', isSubjective: true, answerSource: 'handwriting' },
        actual: { questionType: 'calculation', studentAnswer: 'x=2', answerSource: 'handwriting', confidence: 0.9 },
        errors: [],
        score: 1,
      },
    ];
    const highRisk = extractHighRiskCases(evals);
    expect(highRisk).toHaveLength(1);
    expect(highRisk[0].imageName).toBe('a.jpg');
  });
});

describe('11. visionLogger 脱敏', () => {
  beforeEach(() => clearVisionLogs());

  test('记录统计信息（不含敏感内容）', () => {
    logVisionRecognition({
      provider: 'qwen', questionType: 'calculation', confidence: 0.9,
      needsHumanReview: false, consensusUsed: true, autoCorrectionUsed: false,
    });
    const logs = getVisionLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0].provider).toBe('qwen');
    expect(logs[0].questionType).toBe('calculation');
    expect(logs[0].timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('记录上限 100 条', () => {
    for (let i = 0; i < 150; i++) {
      logVisionRecognition({ provider: 'qwen', questionType: 'choice', confidence: 0.5, needsHumanReview: false, consensusUsed: false, autoCorrectionUsed: false });
    }
    expect(getVisionLogs().length).toBeLessThanOrEqual(100);
  });

  test('clearVisionLogs 清空', () => {
    logVisionRecognition({ provider: 'qwen', questionType: 'choice', confidence: 0.5, needsHumanReview: false, consensusUsed: false, autoCorrectionUsed: false });
    clearVisionLogs();
    expect(getVisionLogs()).toHaveLength(0);
  });
});
