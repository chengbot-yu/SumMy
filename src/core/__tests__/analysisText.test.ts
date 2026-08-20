/**
 * core/__tests__/analysisText.test.ts —— 详细解析正文提取测试。
 *
 * 覆盖：analysis_result 为对象/纯文本/空/非法 JSON 时，正确提取 analysis 字段。
 */

import { extractAnalysisText } from '../analysisText';

describe('extractAnalysisText —— 详细解析正文提取', () => {
  test('对象结构 → 返回 analysis 字段', () => {
    const raw = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '详细解析内容',
    });
    expect(extractAnalysisText(raw)).toBe('详细解析内容');
  });

  test('对象结构缺 analysis 字段 → 返回空字符串', () => {
    const raw = JSON.stringify({ knowledgePoints: [], errorReason: 'x', difficulty: 0.5 });
    expect(extractAnalysisText(raw)).toBe('');
  });

  test('纯文本旧数据（非 JSON）→ 原样返回', () => {
    expect(extractAnalysisText('这是旧版纯文本解析')).toBe('这是旧版纯文本解析');
  });

  test('空字符串 → 返回空字符串', () => {
    expect(extractAnalysisText('')).toBe('');
  });

  test('非法 JSON → 作为纯文本返回', () => {
    expect(extractAnalysisText('{not json')).toBe('{not json');
  });

  test('JSON 数组 → 返回空字符串（不支持数组结构）', () => {
    expect(extractAnalysisText('[{"analysis":"a"},{"analysis":"b"}]')).toBe('');
  });
});
