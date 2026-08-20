/**
 * server/src/__tests__/benchmark.test.ts —— Vision Benchmark 测试（Phase 7.8）。
 *
 * 覆盖：
 *   - evaluateVisionResult：questionType/污染/answerSource/isSubjective/needsHumanReview
 *   - 数学专项：选择题/计算题/证明题/几何题/空白答案/手写答案
 *   - A/B/C/D 污染检测（normalize 拦截）
 *   - 六科回归
 *   - runBenchmark + generateBenchmarkReport
 *   - HIGH RISK 标记
 */

import { BENCHMARK_CASES } from '../vision/benchmark/benchmarkCases';
import { evaluateVisionResult, runBenchmark, isHighRisk } from '../vision/benchmark/visionBenchmark';
import { generateBenchmarkReport, formatBenchmarkReport } from '../vision/benchmark/benchmarkReport';
import { detectSuspiciousStudentAnswer } from '../vision/studentAnswerGuard';
import { normalizeVisionOutput } from '../vision/normalize';
import type { VisionOutput } from '../vision/types';

function makeVO(overrides: Partial<VisionOutput>): VisionOutput {
  return {
    questionText: '',
    options: [],
    studentAnswer: null,
    studentWork: null,
    correctAnswer: null,
    questionType: 'other',
    formulaText: null,
    visualElements: [],
    confidence: 0.9,
    ...overrides,
  };
}

describe('detectSuspiciousStudentAnswer —— 污染检测', () => {
  test('A/B/C/D 单字母无手写证据 → suspicious', () => {
    for (const ans of ['A', 'B', 'C', 'D']) {
      expect(detectSuspiciousStudentAnswer(ans).suspicious).toBe(true);
    }
  });

  test('AA/AB/AC/BD 双字母无手写证据 → suspicious', () => {
    for (const ans of ['AA', 'AB', 'AC', 'BD']) {
      expect(detectSuspiciousStudentAnswer(ans).suspicious).toBe(true);
    }
  });

  test('有手写证据（answerSource=handwriting）→ 不标记', () => {
    expect(detectSuspiciousStudentAnswer('B', true).suspicious).toBe(false);
  });

  test('长答案（如 x=2）→ 不标记', () => {
    expect(detectSuspiciousStudentAnswer('x=2').suspicious).toBe(false);
  });

  test('空/undefined → 不标记', () => {
    expect(detectSuspiciousStudentAnswer('').suspicious).toBe(false);
    expect(detectSuspiciousStudentAnswer(null).suspicious).toBe(false);
    expect(detectSuspiciousStudentAnswer(undefined).suspicious).toBe(false);
  });

  test('小写字母也检测', () => {
    expect(detectSuspiciousStudentAnswer('a').suspicious).toBe(true);
    expect(detectSuspiciousStudentAnswer('ab').suspicious).toBe(true);
  });
});

describe('normalize 污染拦截（A/A A 不再进入分析）', () => {
  test('studentAnswer="A" answerSource=unknown 无手写证据 → normalize 清空 + 人工确认', () => {
    const vo = makeVO({ studentAnswer: 'A', questionType: 'choice', answerSource: 'unknown' });
    const n = normalizeVisionOutput(vo);
    expect(n.studentAnswer).toBeNull();
    expect(n.needsHumanReview).toBe(true);
    expect(n.answerSource).toBe('unknown');
  });

  test('studentAnswer="A A" answerSource=unknown → normalize 清空', () => {
    const vo = makeVO({ studentAnswer: 'A A', questionType: 'choice', answerSource: 'unknown' });
    const n = normalizeVisionOutput(vo);
    expect(n.studentAnswer).toBeNull();
  });

  test('studentAnswer="A" 无 answerSource（旧数据）→ 保留（不误杀）', () => {
    const vo = makeVO({ studentAnswer: 'A', questionType: 'choice' });
    const n = normalizeVisionOutput(vo);
    expect(n.studentAnswer).toBe('A');
  });

  test('studentAnswer="A" 有手写证据 → 保留', () => {
    const vo = makeVO({
      studentAnswer: 'A',
      questionType: 'choice',
      answerSource: 'handwriting',
      studentWork: '解：...',
    });
    const n = normalizeVisionOutput(vo);
    expect(n.studentAnswer).toBe('A');
  });
});

describe('evaluateVisionResult —— 数学专项', () => {
  test('Case1 数学选择题（圈选B）→ pass', () => {
    const c = BENCHMARK_CASES.find((x) => x.id === 'math-choice-1')!;
    const r = evaluateVisionResult(c, c.input.mockVisionOutput!);
    expect(r.pass).toBe(true);
    expect(r.score).toBe(1);
  });

  test('Case2 数学计算大题 → pass（非 choice）', () => {
    const c = BENCHMARK_CASES.find((x) => x.id === 'math-calculation-1')!;
    const r = evaluateVisionResult(c, c.input.mockVisionOutput!);
    expect(r.pass).toBe(true);
  });

  test('Case3 数学证明题 → pass', () => {
    const c = BENCHMARK_CASES.find((x) => x.id === 'math-proof-1')!;
    const r = evaluateVisionResult(c, c.input.mockVisionOutput!);
    expect(r.pass).toBe(true);
  });

  test('Case4 几何题（A点/B点/C点）→ pass（非 choice）', () => {
    const c = BENCHMARK_CASES.find((x) => x.id === 'math-geometry-1')!;
    const r = evaluateVisionResult(c, c.input.mockVisionOutput!);
    expect(r.pass).toBe(true);
  });

  test('Case5 学生空白答案 → pass（空答案+unknown+人工确认）', () => {
    const c = BENCHMARK_CASES.find((x) => x.id === 'math-blank-1')!;
    const r = evaluateVisionResult(c, c.input.mockVisionOutput!);
    expect(r.pass).toBe(true);
  });

  test('Case6 手写 解：x=2 → pass', () => {
    const c = BENCHMARK_CASES.find((x) => x.id === 'math-handwriting-1')!;
    const r = evaluateVisionResult(c, c.input.mockVisionOutput!);
    expect(r.pass).toBe(true);
  });

  test('错误识别：数学大题被识别为 choice → 失败', () => {
    const c = BENCHMARK_CASES.find((x) => x.id === 'math-calculation-1')!;
    const wrong = makeVO({
      ...c.input.mockVisionOutput!,
      questionType: 'choice',
      studentAnswer: 'A A',
    });
    const r = evaluateVisionResult(c, wrong);
    expect(r.pass).toBe(false);
    expect(r.errors.some((e) => e.includes('choice'))).toBe(true);
  });
});

describe('六科回归（Benchmark 测试集）', () => {
  test('全部 12 个 case 均可运行', async () => {
    const results = await runBenchmark(BENCHMARK_CASES);
    expect(results).toHaveLength(BENCHMARK_CASES.length);
    for (const r of results) {
      expect(typeof r.caseId).toBe('string');
      expect(typeof r.actualQuestionType).toBe('string');
    }
  });

  test('数学专项 6 case 全部 pass（源头优化有效）', async () => {
    const results = await runBenchmark(BENCHMARK_CASES);
    const mathCases = results.filter((r) => r.subject === 'math');
    expect(mathCases).toHaveLength(6);
    for (const r of mathCases) {
      expect(r.evaluation.pass).toBe(true);
    }
  });

  test('六科均有 case 覆盖', () => {
    const subjects = new Set(BENCHMARK_CASES.map((c) => c.subject));
    for (const s of ['math', 'chinese', 'foreign', 'politics', 'history', 'geography']) {
      expect(subjects.has(s)).toBe(true);
    }
  });
});

describe('generateBenchmarkReport —— 质量报告', () => {
  test('报告统计正确', async () => {
    const results = await runBenchmark(BENCHMARK_CASES);
    const report = generateBenchmarkReport(results);
    expect(report.total).toBe(BENCHMARK_CASES.length);
    expect(report.passed + report.failed).toBe(report.total);
    expect(report.accuracy).toBeGreaterThanOrEqual(0);
    expect(report.accuracy).toBeLessThanOrEqual(1);
    expect(report.categories.questionTypeAccuracy).toBeGreaterThanOrEqual(0);
    expect(report.categories.answerSourceAccuracy).toBeGreaterThanOrEqual(0);
  });

  test('报告文本格式（含标题行）', async () => {
    const results = await runBenchmark(BENCHMARK_CASES);
    const report = generateBenchmarkReport(results);
    const text = formatBenchmarkReport(report);
    expect(text).toContain('Vision Benchmark Report');
    expect(text).toContain('准确率');
    expect(text).toContain('questionType accuracy');
  });

  test('失败用例被记录（错误识别场景）', async () => {
    // 用错误识别构造失败
    const c = BENCHMARK_CASES[1]; // math-calculation-1
    const wrong = makeVO({
      questionText: c.input.mockVisionOutput?.questionText ?? '',
      questionType: 'choice',
      studentAnswer: 'A A',
    });
    const evaluation = evaluateVisionResult(c, wrong);
    expect(evaluation.pass).toBe(false);
    expect(evaluation.errors.length).toBeGreaterThan(0);
    expect(evaluation.score).toBeLessThan(1);
  });
});

describe('HIGH RISK 标记', () => {
  test('math + choice + isSubjective → HIGH RISK', () => {
    expect(isHighRisk(makeVO({ subject: 'math', questionType: 'choice', isSubjective: true }))).toBe(true);
  });

  test('math + choice + structureConfidence<0.7 → HIGH RISK', () => {
    expect(isHighRisk(makeVO({ subject: 'math', questionType: 'choice', structureConfidence: 0.5 }))).toBe(true);
  });

  test('非 choice → 不高危', () => {
    expect(isHighRisk(makeVO({ subject: 'math', questionType: 'calculation' }))).toBe(false);
  });

  test('非 math → 不高危', () => {
    expect(isHighRisk(makeVO({ subject: 'history', questionType: 'choice' }))).toBe(false);
  });
});

describe('Phase 7.9：consensusAccuracy 报告扩展', () => {
  test('传入 singleModelAccuracy → 报告含共识准确率对比', async () => {
    const results = await runBenchmark(BENCHMARK_CASES);
    const report = generateBenchmarkReport(results, { singleModelAccuracy: 0.9 });
    expect(report.consensusAccuracy).toBeDefined();
    expect(report.consensusAccuracy!.singleModelAccuracy).toBe(0.9);
    expect(report.consensusAccuracy!.consensusAccuracy).toBe(report.accuracy);
    expect(report.consensusAccuracy!.improvement).toBeCloseTo(report.accuracy - 0.9, 5);
  });

  test('不传 singleModelAccuracy → 无 consensusAccuracy 字段', async () => {
    const results = await runBenchmark(BENCHMARK_CASES);
    const report = generateBenchmarkReport(results);
    expect(report.consensusAccuracy).toBeUndefined();
  });

  test('格式报告含 consensus 行（当提供时）', async () => {
    const results = await runBenchmark(BENCHMARK_CASES);
    const report = generateBenchmarkReport(results, { singleModelAccuracy: 0.9 });
    const text = formatBenchmarkReport(report);
    expect(text).toContain('共识准确率');
  });
});
