import { getCoverageSummary, validateGoldenCase } from '../visionBenchmarkValidator';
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
});
