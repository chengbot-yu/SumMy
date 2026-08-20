/**
 * src/core/__tests__/aiCleaner.test.ts —— AI 输出清洗测试。
 */

import {
  cleanAiText,
  cleanKnowledgePoints,
  fixMojibake,
  removeSpeculativePhrases,
  stripJsonWrappers,
} from '../aiCleaner';

describe('stripJsonWrappers —— JSON 符号与转义清理', () => {
  test('删除外层 JSON 花括号与引号', () => {
    const cleaned = stripJsonWrappers('{"knowledgePoints":["正弦定理"]}');
    expect(cleaned.startsWith('{')).toBe(false);
    expect(cleaned).not.toContain('"');
    expect(cleaned).toContain('正弦定理');
  });

  test('删除引号与转义符', () => {
    expect(stripJsonWrappers('"\\n\\t内容"')).not.toContain('\\n');
    expect(stripJsonWrappers('“你好”')).not.toContain('“');
    expect(stripJsonWrappers('"你好"')).not.toContain('"');
  });

  test('保留数学公式符号', () => {
    const cleaned = stripJsonWrappers('cosA sin2B π/2 B+C=π/2');
    expect(cleaned).toContain('cosA');
    expect(cleaned).toContain('sin2B');
    expect(cleaned).toContain('π/2');
    expect(cleaned).toContain('B+C=π/2');
  });
});

describe('fixMojibake —— 乱码修复', () => {
  test('c0sA → cosA', () => {
    expect(fixMojibake('由 c0sA 得')).toContain('cosA');
  });

  test('Inin / Inn → 因此', () => {
    expect(fixMojibake('Inin可知')).toContain('因此');
    expect(fixMojibake('Inn可知')).toContain('因此');
  });

  test('保留正常数学文本', () => {
    expect(fixMojibake('sin2B = 2sinB cosB')).toContain('sin2B');
    expect(fixMojibake('cosA')).toBe('cosA');
  });
});

describe('removeSpeculativePhrases —— 推测性措辞移除', () => {
  test('移除"通常"', () => {
    expect(removeSpeculativePhrases('通常这道题考察余弦定理')).not.toContain('通常');
  });

  test('移除"根据经验"', () => {
    expect(removeSpeculativePhrases('根据经验选 B')).not.toContain('根据经验');
  });

  test('移除"应该是"', () => {
    expect(removeSpeculativePhrases('答案应该是 C')).not.toContain('应该是');
  });

  test('移除"可能"相关', () => {
    expect(removeSpeculativePhrases('可能是第二问')).not.toContain('可能');
    expect(removeSpeculativePhrases('有可能考察助词')).not.toContain('有可能');
  });

  test('保留确定性结论', () => {
    expect(removeSpeculativePhrases('答案选B，因为语法正确')).toContain('答案选B');
  });
});

describe('cleanAiText —— 综合清洗', () => {
  test('综合清洗 JSON 包装 + 乱码 + 推测词', () => {
    const raw = '{"knowledgePoints":["正弦定理","余弦定理"],"errorReason":"Inin 通常混淆","analysis":"根据经验，c0sA 应换为 cosA"}';
    const cleaned = cleanAiText(raw);
    expect(cleaned).not.toContain('通常');
    expect(cleaned).not.toContain('根据经验');
    expect(cleaned).not.toContain('Inin');
    expect(cleaned).toContain('因此');
    expect(cleaned).toContain('cosA');
  });

  test('保留数学公式', () => {
    const cleaned = cleanAiText('B+C=π/2，所以 sin2B=sin2C');
    expect(cleaned).toContain('B+C=π/2');
    expect(cleaned).toContain('sin2B');
  });

  test('空输入返回空', () => {
    expect(cleanAiText('')).toBe('');
    expect(cleanAiText(null as unknown as string)).toBe('');
  });
});

describe('cleanKnowledgePoints —— 知识点清洗', () => {
  test('清洗数组每项并过滤空项', () => {
    const points = ['"正弦定理"', ' 余弦定理 ', '', '通常考'];
    const cleaned = cleanKnowledgePoints(points);
    expect(cleaned).not.toContain('"正弦定理"');
    expect(cleaned).toContain('正弦定理');
    expect(cleaned).toContain('余弦定理');
    expect(cleaned).not.toContain('');
    expect(cleaned).not.toContain('通常考');
  });
});
