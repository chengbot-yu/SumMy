import { validateVisionRecognitionOutput } from '../visionBenchmarkValidator';

describe('validateVisionRecognitionOutput', () => {
  it('normal Vision JSON passes', () => {
    const result = validateVisionRecognitionOutput({
      questionText: '已知函数 f(x)=x²-2x+3，求最小值',
      options: [{ label: 'A', text: '1' }],
      studentAnswer: 'A',
      correctAnswer: 'B',
      questionType: 'choice',
      subject: '数学',
      confidence: 0.9,
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('missing optional fields are allowed with defaults', () => {
    const result = validateVisionRecognitionOutput({
      questionText: '这是一道日语阅读题',
      confidence: 0.8,
    });
    expect(result.valid).toBe(true);
    expect(result.normalized.options).toEqual([]);
    expect(result.normalized.subject).toBe('未知');
  });

  it('empty questionText fails', () => {
    const result = validateVisionRecognitionOutput({
      questionText: '',
      confidence: 0.9,
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('questionText 为空');
  });

  it('confidence out of range fails', () => {
    const result = validateVisionRecognitionOutput({
      questionText: '这是一道题目',
      confidence: 1.5,
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('confidence 超出 0-1 范围');
  });
});
