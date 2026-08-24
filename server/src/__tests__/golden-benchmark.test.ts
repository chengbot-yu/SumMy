/**
 * server/src/__tests__/golden-benchmark.test.ts —— Phase 9.8 Golden Dataset 评估测试。
 *
 * 覆盖：
 *   - Golden Dataset 加载
 *   - answer extraction 判断
 *   - 单条 Golden 评估
 *   - 批量指标汇总（subject / questionType / questionText / answer extraction）
 */

import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadGoldenDataset } from '../vision/benchmark/goldenDataset';
import {
  evaluateGoldenCase,
  summarizeGoldenReliability,
  summarizeGoldenReliabilityBySubject,
  hasExtractedAnswer,
  formatGoldenReliabilityReport,
} from '../vision/benchmark/goldenBenchmark';
import type { GoldenVisionCase } from '../vision/benchmark/goldenBenchmarkTypes';
import type { VisionOutput } from '../vision/types';

function makeVO(overrides: Partial<VisionOutput> = {}): VisionOutput {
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

const GOLDEN_MATH_CHOICE: GoldenVisionCase = {
  id: 'math-choice-test',
  imagePath: 'test-assets/vision/choice-test.jpg',
  subject: 'math',
  questionType: 'choice',
  expectsQuestionText: true,
  expectsAnswer: false,
};

const GOLDEN_MATH_PROOF: GoldenVisionCase = {
  id: 'math-proof-test',
  imagePath: 'test-assets/vision/a4dc49.jpg',
  subject: 'math',
  questionType: 'proof',
  expectsQuestionText: true,
  expectsAnswer: true,
};

describe('Golden Dataset 加载', () => {
  test('加载项目内 dataset.json，包含 13 个真实图片用例', () => {
    const dataset = loadGoldenDataset();
    expect(dataset.schemaVersion).toBe('1.0');
    expect(dataset.cases).toHaveLength(13);
    expect(dataset.cases.every((c) => c.id && c.imagePath && c.subject && c.questionType)).toBe(true);
  });

  test('dataset case id 唯一且可扩展字段正常', () => {
    const dataset = loadGoldenDataset();
    const ids = dataset.cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(dataset.cases.some((c) => typeof c.category === 'string')).toBe(true);
  });

  test('schema.json 包含必需标注字段', () => {
    const schemaPath = join(process.cwd(), 'test-assets', 'vision', 'golden', 'schema.json');
    const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as {
      required?: string[];
      properties?: {
        cases?: {
          items?: {
            properties?: Record<string, unknown>;
          };
        };
      };
    };
    const caseProperties = schema.properties?.cases?.items?.properties ?? {};
    expect(schema.required).toContain('schemaVersion');
    expect(schema.required).toContain('cases');
    expect(caseProperties.id).toBeDefined();
    expect(caseProperties.subject).toBeDefined();
    expect(caseProperties.questionType).toBeDefined();
    expect(caseProperties.expectsQuestionText).toBeDefined();
    expect(caseProperties.expectsAnswer).toBeDefined();
  });

  test('缺失必填字段的 case 会被拒绝', () => {
    const dir = mkdtempSync(join(tmpdir(), 'golden-test-'));
    const badPath = join(dir, 'bad-dataset.json');
    writeFileSync(badPath, JSON.stringify({
      schemaVersion: '1.0',
      cases: [
        { id: 'missing-field', imagePath: 'x.jpg', subject: 'math' },
      ],
    }), 'utf8');
    expect(() => loadGoldenDataset(badPath)).toThrow();
  });

  test('非法路径抛错', () => {
    expect(() => loadGoldenDataset('E:/__not_exist__/golden.json')).toThrow();
  });
});

describe('hasExtractedAnswer', () => {
  test('单题 studentAnswer 非空 → true', () => {
    expect(hasExtractedAnswer(makeVO({ studentAnswer: 'B' }))).toBe(true);
  });

  test('多题 studentAnswers 非空 → true', () => {
    expect(hasExtractedAnswer(makeVO({ studentAnswers: [{ questionNo: 1, answer: 'B' }] }))).toBe(true);
  });

  test('空答案 / null → false', () => {
    expect(hasExtractedAnswer(makeVO({ studentAnswer: '' }))).toBe(false);
    expect(hasExtractedAnswer(makeVO({ studentAnswer: null }))).toBe(false);
    expect(hasExtractedAnswer(makeVO({ studentAnswers: [] }))).toBe(false);
  });
});

describe('evaluateGoldenCase', () => {
  test('完全正确：subject/type/text 均匹配且无答案要求 → 无错误', () => {
    const evalResult = evaluateGoldenCase(GOLDEN_MATH_CHOICE, makeVO({
      subject: 'math',
      questionType: 'choice',
      questionText: '下列哪个是偶函数？',
      studentAnswer: null,
    }));
    expect(evalResult.subjectCorrect).toBe(true);
    expect(evalResult.questionTypeCorrect).toBe(true);
    expect(evalResult.questionTextAvailable).toBe(true);
    expect(evalResult.answerExtracted).toBe(false);
    expect(evalResult.errors).toEqual([]);
  });

  test('subject/questionType 错误 + 空题干 → 记录对应错误', () => {
    const evalResult = evaluateGoldenCase(GOLDEN_MATH_CHOICE, makeVO({
      subject: 'japanese',
      questionType: 'other',
      questionText: '',
    }));
    expect(evalResult.subjectCorrect).toBe(false);
    expect(evalResult.questionTypeCorrect).toBe(false);
    expect(evalResult.questionTextAvailable).toBe(false);
    expect(evalResult.errors.length).toBeGreaterThanOrEqual(3);
  });

  test('期望答案但未提取 → answerExtracted=false 且报错', () => {
    const evalResult = evaluateGoldenCase(GOLDEN_MATH_PROOF, makeVO({
      subject: 'math',
      questionType: 'proof',
      questionText: '证明题',
      studentAnswer: '',
      studentWork: '证明过程',
    }));
    expect(evalResult.answerExtracted).toBe(false);
    expect(evalResult.errors).toContain('未提取到学生答案');
  });

  test('期望答案且 studentAnswers 数组非空 → answerExtracted=true', () => {
    const evalResult = evaluateGoldenCase(GOLDEN_MATH_PROOF, makeVO({
      subject: 'math',
      questionType: 'proof',
      questionText: '证明题',
      studentAnswer: null,
      studentAnswers: [{ questionNo: 1, answer: '不存在' }],
    }));
    expect(evalResult.answerExtracted).toBe(true);
    expect(evalResult.errors).not.toContain('未提取到学生答案');
  });
});

describe('summarizeGoldenReliability', () => {
  test('混合结果统计各项指标', () => {
    const evaluations = [
      evaluateGoldenCase(GOLDEN_MATH_CHOICE, makeVO({
        subject: 'math',
        questionType: 'choice',
        questionText: '题干',
      })),
      evaluateGoldenCase(GOLDEN_MATH_PROOF, makeVO({
        subject: 'math',
        questionType: 'proof',
        questionText: '题干',
        studentAnswer: '结论',
      })),
      evaluateGoldenCase(GOLDEN_MATH_CHOICE, makeVO({
        subject: 'japanese',
        questionType: 'other',
        questionText: '',
      })),
    ];

    const metrics = summarizeGoldenReliability(evaluations);
    expect(metrics.total).toBe(3);
    expect(metrics.subjectAccuracy).toBeCloseTo(2 / 3);
    expect(metrics.questionTypeAccuracy).toBeCloseTo(2 / 3);
    expect(metrics.questionTextAvailability).toBeCloseTo(2 / 3);
    expect(metrics.answerExtractionDenominator).toBe(1);
    expect(metrics.answerExtractionRate).toBe(1);
  });

  test('空列表指标为 0', () => {
    const metrics = summarizeGoldenReliability([]);
    expect(metrics.total).toBe(0);
    expect(metrics.subjectAccuracy).toBe(0);
    expect(metrics.questionTypeAccuracy).toBe(0);
    expect(metrics.questionTextAvailability).toBe(0);
    expect(metrics.answerExtractionRate).toBe(0);
  });

  test('formatGoldenReliabilityReport 输出包含指标文本', () => {
    const metrics = summarizeGoldenReliability([
      evaluateGoldenCase(GOLDEN_MATH_CHOICE, makeVO({
        subject: 'math',
        questionType: 'choice',
        questionText: '题干',
      })),
    ]);
    const text = formatGoldenReliabilityReport(metrics);
    expect(text).toContain('subject accuracy');
    expect(text).toContain('questionType accuracy');
    expect(text).toContain('questionText availability');
    expect(text).toContain('answer extraction rate');
    expect(text).toContain('分科目');
  });

  test('metrics 包含 subjectStats 分科目统计', () => {
    const evaluations = [
      evaluateGoldenCase(GOLDEN_MATH_CHOICE, makeVO({
        subject: 'math',
        questionType: 'choice',
        questionText: '题干',
      })),
      evaluateGoldenCase(GOLDEN_MATH_PROOF, makeVO({
        subject: 'math',
        questionType: 'proof',
        questionText: '题干',
        studentAnswer: '结论',
      })),
    ];
    const metrics = summarizeGoldenReliability(evaluations);
    expect(metrics.subjectStats).toHaveLength(1);
    expect(metrics.subjectStats[0].subject).toBe('math');
    expect(metrics.subjectStats[0].total).toBe(2);
    expect(metrics.subjectStats[0].subjectAccuracy).toBe(1);
  });

  test('summarizeGoldenReliabilityBySubject 多科目统计', () => {
    const japaneseCase: GoldenVisionCase = {
      id: 'japanese-reading-test',
      imagePath: 'test-assets/vision/japanese.jpg',
      subject: 'japanese',
      questionType: 'cloze',
      expectsQuestionText: true,
      expectsAnswer: false,
    };

    const evaluations = [
      evaluateGoldenCase(GOLDEN_MATH_CHOICE, makeVO({
        subject: 'math',
        questionType: 'choice',
        questionText: '题干',
      })),
      evaluateGoldenCase(japaneseCase, makeVO({
        subject: 'japanese',
        questionType: 'cloze',
        questionText: '日本語の文章',
      })),
      evaluateGoldenCase(japaneseCase, makeVO({
        subject: 'japanese',
        questionType: 'reading',
        questionText: '日本語の文章',
      })),
    ];

    const stats = summarizeGoldenReliabilityBySubject(evaluations);
    expect(stats).toHaveLength(2);

    const mathStat = stats.find((s) => s.subject === 'math');
    const japaneseStat = stats.find((s) => s.subject === 'japanese');
    expect(mathStat?.subjectAccuracy).toBe(1);
    expect(mathStat?.questionTypeAccuracy).toBe(1);
    expect(japaneseStat?.subjectAccuracy).toBe(1);
    expect(japaneseStat?.questionTypeAccuracy).toBeCloseTo(1 / 2);
  });
});
