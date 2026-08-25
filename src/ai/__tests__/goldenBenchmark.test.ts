import { getCoverageSummary, validateGoldenCase, validateVisionRecognitionOutput, normalizeVisionSubject } from '../visionBenchmarkValidator';
import { runGoldenBenchmark } from '../runGoldenBenchmark';

const validCase = {
  id: 'c1',
  subject: 'math',
  type: 'choice',
  image: 'test-assets/vision/a.jpg',
  expected: { questionText: '已知函数求最小值' },
  metadata: {},
};

describe('golden benchmark framework', () => {
  it('empty dataset produces zero report', async () => {
    const report = await runGoldenBenchmark([], {
      vision: async () => ({ questionText: 'x', confidence: 0.9 }),
    });
    expect(report.totalCases).toBe(0);
    expect(report.accuracy).toBe(0);
  });

  it('validateGoldenCase rejects missing field', () => {
    const result = validateGoldenCase({ subject: 'math', type: 'choice', image: 'a.jpg', expected: { questionText: 'x' } });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('id 缺失');
  });

  it('validateGoldenCase rejects invalid subject', () => {
    const result = validateGoldenCase({ ...validCase, subject: 'astronomy' });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('subject 非法');
  });

  it('validateGoldenCase rejects missing expected', () => {
    const result = validateGoldenCase({ id: 'c2', subject: 'math', type: 'choice', image: 'a.jpg' });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('expected 缺失');
  });

  it('validateGoldenCase rejects invalid metadata.imageType', () => {
    const result = validateGoldenCase({ ...validCase, metadata: { imageType: 'satellite_raw' } });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('metadata.imageType 非法');
  });

  it('benchmark output format reports pass/fail', async () => {
    const report = await runGoldenBenchmark([
      validCase,
      { ...validCase, id: 'c2', subject: 'foreign_language' },
    ], {
      vision: async (image, c) => {
        if (c.id === 'c1') return { questionText: '已知函数求最小值', subject: 'math', confidence: 0.9 };
        return { questionText: 'Reading text', subject: 'foreign_language', confidence: 0.8 };
      },
    });
    expect(report.totalCases).toBe(2);
    expect(report.passed).toBe(2);
    expect(report.failed).toBe(0);
    expect(report.accuracy).toBe(100);
  });

  it('coverage summary counts subjects', () => {
    const summary = getCoverageSummary([validCase, { ...validCase, id: 'c2', subject: 'foreign_language' }]);
    expect(summary.totalCases).toBe(2);
    expect(summary.bySubject.math).toBe(1);
    expect(summary.bySubject.foreign_language).toBe(1);
    expect(summary.coveredSubjects).toBe(2);
  });

  it('normalizeVisionSubject maps Chinese to English codes', () => {
    expect(normalizeVisionSubject('历史')).toBe('history');
    expect(normalizeVisionSubject('数学')).toBe('math');
    expect(normalizeVisionSubject('地理')).toBe('geography');
    expect(normalizeVisionSubject('政治')).toBe('politics');
    expect(normalizeVisionSubject('语文')).toBe('chinese');
    expect(normalizeVisionSubject('英语')).toBe('foreign_language');
    expect(normalizeVisionSubject('日语')).toBe('foreign_language');
  });

  it('validateVisionRecognitionOutput normalizes subject', () => {
    const result = validateVisionRecognitionOutput({ questionText: '这是一道历史题目', subject: '历史', confidence: 0.9 });
    expect(result.valid).toBe(true);
    expect(result.normalized.subject).toBe('history');
  });

  it('validateGoldenCase accepts analysis type', () => {
    const result = validateGoldenCase({ ...validCase, type: 'analysis' });
    expect(result.valid).toBe(true);
  });

  it('normalizes confidence string to number', () => {
    const result = validateVisionRecognitionOutput({ questionText: '这是一道历史题目', confidence: '0.95' });
    expect(result.valid).toBe(true);
    expect(result.normalized.confidence).toBe(0.95);
  });

  it('normalizes options string to array', () => {
    const result = validateVisionRecognitionOutput({
      questionText: '这是一道历史题目',
      options: 'A. 甲\nB. 乙\nC. 丙\nD. 丁',
      confidence: 0.9,
    });
    expect(result.valid).toBe(true);
    expect(result.normalized.options).toHaveLength(4);
  });

  it('provides safe defaults for missing fields', () => {
    const result = validateVisionRecognitionOutput({ questionText: '这是一道历史题目', confidence: 0.9 });
    expect(result.normalized.options).toEqual([]);
    expect(result.normalized.answer).toBe('');
  });
});
