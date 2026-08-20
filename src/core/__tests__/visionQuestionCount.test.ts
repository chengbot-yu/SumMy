/**
 * core/__tests__/visionQuestionCount.test.ts —— 多题子题数量解析测试。
 */

import { countVisionQuestions } from '../visionQuestionCount';

describe('countVisionQuestions', () => {
  test('空值/无 JSON 返回 1（单题）', () => {
    expect(countVisionQuestions(null)).toBe(1);
    expect(countVisionQuestions(undefined)).toBe(1);
    expect(countVisionQuestions('')).toBe(1);
  });

  test('非法 JSON 返回 1（不崩溃）', () => {
    expect(countVisionQuestions('not-json{{{')).toBe(1);
  });

  test('无 questions 字段返回 1（单题）', () => {
    const json = JSON.stringify({ questionText: '题干', options: [] });
    expect(countVisionQuestions(json)).toBe(1);
  });

  test('questions 长度为 1 返回 1（单题）', () => {
    const json = JSON.stringify({ questions: [{ questionNo: 41, questionText: 'x', options: [] }] });
    expect(countVisionQuestions(json)).toBe(1);
  });

  test('questions 长度 >1 返回子题数量（多题）', () => {
    const json = JSON.stringify({
      questions: [
        { questionNo: 41, questionText: 'x', options: [] },
        { questionNo: 42, questionText: 'y', options: [] },
        { questionNo: 43, questionText: 'z', options: [] },
      ],
    });
    expect(countVisionQuestions(json)).toBe(3);
  });

  test('10 题多题返回 10', () => {
    const questions = Array.from({ length: 10 }, (_, i) => ({
      questionNo: 41 + i,
      questionText: `第${41 + i}题`,
      options: [],
    }));
    expect(countVisionQuestions(JSON.stringify({ questions }))).toBe(10);
  });
});
