/**
 * server/src/__tests__/math-recognition.test.ts —— 数学主观题结构检测测试（Phase 7.7）。
 *
 * 覆盖（用户要求）：
 *   - 普通选择题 → 非主观题
 *   - 数学计算题 → 主观题
 *   - 数学证明题 → 主观题
 *   - 长题干（含 A/B/C/D 字样）→ 不能作为 choice（判主观题）
 *   - 有公式 → 主观题
 *   - 有解题步骤/图形 → 主观题
 *   - 非 math 学科 → 不触发
 */

import { detectMathSubjectiveStructure } from '../vision/mathRecognition';

describe('detectMathSubjectiveStructure —— 数学主观题检测', () => {
  test('普通选择题（短题干无标记）→ 非主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '下列哪个是二次函数？',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(false);
  });

  test('数学计算题 → 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '计算定积分 ∫₀¹ x² dx 的值',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(true);
    expect(r.reason).toContain('计算');
  });

  test('数学证明题 → 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '证明：当 x>0 时，x + 1/x ≥ 2',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(true);
    expect(r.reason).toContain('证明');
  });

  test('长题干（>80字符，含 A/B/C/D 字样）→ 主观题（不能作为 choice）', () => {
    const longText = '设函数 f(x)=ax³+bx²+cx+d，已知 f(0)=1, f(1)=2, f(2)=3, f(3)=10，求 a,b,c,d 的值，并讨论 f(x) 在区间 [0,3] 上的单调性与最值，同时判断是否存在拐点。请写出完整求解过程。';
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: longText,
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(true);
    expect(r.reason).toContain('80 字符');
  });

  test('有公式符号（=）→ 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '关于 x 的多项式 P(x) = Q(x) 恒成立，比较系数可得',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(true);
    expect(r.reason).toContain('公式');
  });

  test('有解题步骤/图形（graph）→ 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '分析函数图像',
      visualElements: ['graph', 'coordinate'],
    });
    expect(r.isLikelySubjective).toBe(true);
    expect(r.reason).toContain('图形');
  });

  test('含"设"关键词 → 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '设 a, b 为正实数',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(true);
  });

  test('非 math 学科 → 不触发（学科无关）', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'history',
      questionText: '证明工业革命的影响（长文本超过 80 字以验证不触发）',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(false);
  });

  test('subject 缺失 → 不触发（兼容旧数据）', () => {
    const r = detectMathSubjectiveStructure({
      questionText: '计算题',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(false);
  });

  test('空题干 → 非主观题（不误判）', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(false);
  });

  test('"解："标记 → 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '解：由题意可知 a=2',
      visualElements: [],
    });
    expect(r.isLikelySubjective).toBe(true);
  });

  test('几何辅助线/证明（diagram）→ 主观题', () => {
    const r = detectMathSubjectiveStructure({
      subject: 'math',
      questionText: '证明三角形全等',
      visualElements: ['diagram'],
    });
    expect(r.isLikelySubjective).toBe(true);
  });
});
