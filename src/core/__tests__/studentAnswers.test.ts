/**
 * src/core/__tests__/studentAnswers.test.ts —— 学生答案展示格式化测试。
 */

import { formatStudentAnswers } from '../studentAnswers';

describe('formatStudentAnswers —— 多题/单题展示', () => {
  test('多题模式：studentAnswers 存在时返回汇总行列表', () => {
    const result = formatStudentAnswers(
      [
        { questionNo: 41, answer: 'B' },
        { questionNo: 42, answer: 'A' },
        { questionNo: 43, answer: 'B' },
      ],
      'B', // 单题字段存在但应被忽略
    );
    expect(result.isMulti).toBe(true);
    expect(result.summaryLines).toEqual(['41.B', '42.A', '43.B']);
    expect(result.singleAnswer).toBeNull();
  });

  test('多题模式：单题字段被忽略，不显示为单个答案', () => {
    const result = formatStudentAnswers(
      [{ questionNo: 41, answer: 'B' }],
      'A',
    );
    expect(result.isMulti).toBe(true);
    expect(result.summaryLines).toEqual(['41.B']);
    expect(result.singleAnswer).toBeNull();
  });

  test('单题模式：无 studentAnswers 时返回单个答案', () => {
    const result = formatStudentAnswers(null, 'B');
    expect(result.isMulti).toBe(false);
    expect(result.summaryLines).toEqual([]);
    expect(result.singleAnswer).toBe('B');
  });

  test('单题模式：空 studentAnswers 数组也走单题', () => {
    const result = formatStudentAnswers([], 'C');
    expect(result.isMulti).toBe(false);
    expect(result.singleAnswer).toBe('C');
  });

  test('无答案：两者都为空时返回 null', () => {
    const result = formatStudentAnswers(null, null);
    expect(result.isMulti).toBe(false);
    expect(result.singleAnswer).toBeNull();
  });

  test('无答案：studentAnswer 为空白字符串时视为无', () => {
    const result = formatStudentAnswers(null, '   ');
    expect(result.singleAnswer).toBeNull();
  });
});
