/**
 * core/__tests__/visionSection.test.ts —— Vision 区块显示条件测试。
 *
 * 覆盖：
 *   Case 1: questionText="" 且 questions=[10题] → 应显示
 *   Case 2: questionText="xxx"（单题）→ 应显示
 *   Case 3: 旧数据无 vision_result（全空）→ 不显示（且不崩溃）
 */

import { shouldShowVisionSection } from '../visionSection';

describe('shouldShowVisionSection —— Vision 区块显示条件', () => {
  test('Case 1: questionText 为空但 questions 含 10 题 → 显示', () => {
    const questions = Array.from({ length: 10 }, (_, i) => ({
      questionNo: 41 + i,
      questionText: `第${41 + i}题`,
      options: [],
    }));
    const result = shouldShowVisionSection({
      visionText: '',
      visionQuestions: questions,
      visionStudentAnswers: null,
      recognitionWarnings: null,
    });
    expect(result).toBe(true);
  });

  test('Case 1b: questionText 为 null 但 questions 非空 → 显示', () => {
    const result = shouldShowVisionSection({
      visionText: null,
      visionQuestions: [{ questionNo: 41, questionText: 'x', options: [] }],
      visionStudentAnswers: null,
      recognitionWarnings: null,
    });
    expect(result).toBe(true);
  });

  test('Case 1c: questionText 为空但仅 studentAnswers 非空 → 显示', () => {
    const result = shouldShowVisionSection({
      visionText: '',
      visionQuestions: null,
      visionStudentAnswers: [{ questionNo: 41, answer: 'B' }],
      recognitionWarnings: null,
    });
    expect(result).toBe(true);
  });

  test('Case 1d: questionText 为空但仅 recognitionWarnings 非空 → 显示', () => {
    const result = shouldShowVisionSection({
      visionText: '',
      visionQuestions: null,
      visionStudentAnswers: null,
      recognitionWarnings: ['图片模糊'],
    });
    expect(result).toBe(true);
  });

  test('Case 2: questionText="xxx" 单题 → 显示', () => {
    const result = shouldShowVisionSection({
      visionText: '問題文',
      visionQuestions: null,
      visionStudentAnswers: null,
      recognitionWarnings: null,
    });
    expect(result).toBe(true);
  });

  test('Case 3: 旧数据无 vision_result（全空）→ 不显示，不崩溃', () => {
    const result = shouldShowVisionSection({
      visionText: null,
      visionQuestions: null,
      visionStudentAnswers: null,
      recognitionWarnings: null,
    });
    expect(result).toBe(false);
  });

  test('Case 3b: 空字符串与空数组 → 不显示', () => {
    const result = shouldShowVisionSection({
      visionText: '',
      visionQuestions: [],
      visionStudentAnswers: [],
      recognitionWarnings: [],
    });
    expect(result).toBe(false);
  });
});
