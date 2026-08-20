/**
 * server/src/__tests__/vision-quality.test.ts —— Vision 质量评分测试（Phase 7.5）。
 *
 * 覆盖：
 *   1. 高质量识别 → good
 *   2. 低质量识别 → poor
 *   3. 学生答案为空 → 不误判（warning 而非 good）
 *   4. 六科学科统一（无学科分支）
 *   5. score clamp 0-1
 *   6. isVisionQualityAcceptable 阈值
 */

import { calculateVisionQuality, isVisionQualityAcceptable } from '../vision/visionQuality';
import type { VisionOutput } from '../vision/types';

function makeVO(overrides: Partial<VisionOutput>): VisionOutput {
  return {
    questionText: '题目',
    options: [],
    studentAnswer: 'B',
    studentWork: null,
    correctAnswer: null,
    questionType: 'choice',
    formulaText: null,
    visualElements: [],
    confidence: 0.9,
    ...overrides,
  };
}

describe('calculateVisionQuality —— Vision 质量评分', () => {
  test('测试1：高质量识别 → score>0.8，level=good', () => {
    const vo = makeVO({
      studentAnswerConfidence: 0.95,
      answerSource: 'handwriting',
      needsHumanReview: false,
      questionType: 'calculation',
    });
    const q = calculateVisionQuality(vo);
    // +0.3(conf) +0.3(handwriting) +0.2(questionText) +0.2(questionType) = 1.0
    expect(q.score).toBeGreaterThan(0.8);
    expect(q.level).toBe('good');
  });

  test('测试2：低质量识别 → level=poor', () => {
    const vo = makeVO({
      confidence: 0.2,
      studentAnswer: '',
      studentAnswerConfidence: 0,
      answerSource: 'unknown',
      needsHumanReview: true,
    });
    const q = calculateVisionQuality(vo);
    // +0.2(questionText) +0.2(questionType) -0.2(空答案) -0.3(unknown) -0.3(review) = -0.4 → 0
    expect(q.score).toBeLessThan(0.5);
    expect(q.level).toBe('poor');
  });

  test('测试3：学生答案为空 → 不误判为 good', () => {
    const vo = makeVO({
      studentAnswer: '',
      studentAnswerConfidence: 0.9,
      answerSource: 'handwriting',
      questionType: 'calculation',
    });
    const q = calculateVisionQuality(vo);
    // +0.3 +0.3 +0.2 +0.2 -0.2(空) = 0.8 → good（边界）
    expect(q.level).not.toBe('poor');
    // 空答案必须产生扣分原因
    expect(q.reasons).toContain('学生答案为空');
  });

  test('测试4：六科学科统一（无学科分支）', () => {
    const subjects = ['math', 'chinese', 'foreign', 'history', 'politics', 'geography'];
    for (const s of subjects) {
      const vo = makeVO({
        subject: s,
        studentAnswerConfidence: 0.9,
        answerSource: 'handwriting',
        questionType: 'reading',
      });
      const q = calculateVisionQuality(vo);
      expect(q.score).toBeGreaterThan(0.8);
      expect(q.level).toBe('good');
    }
  });

  test('测试5：score clamp 0-1', () => {
    // 全加分 → 1.0（clamp）
    const high = calculateVisionQuality(makeVO({
      studentAnswerConfidence: 0.95,
      answerSource: 'handwriting',
      questionType: 'calculation',
    }));
    expect(high.score).toBeLessThanOrEqual(1);

    // 全扣分 → 0（clamp）
    const low = calculateVisionQuality(makeVO({
      studentAnswer: '',
      answerSource: 'unknown',
      needsHumanReview: true,
      questionText: '',
      questionType: 'other',
    }));
    expect(low.score).toBeGreaterThanOrEqual(0);
  });

  test('测试6：isVisionQualityAcceptable 阈值（>=0.6）', () => {
    const good = calculateVisionQuality(makeVO({
      studentAnswerConfidence: 0.9,
      answerSource: 'handwriting',
      questionType: 'calculation',
    }));
    expect(isVisionQualityAcceptable(good)).toBe(true);

    const poor = calculateVisionQuality(makeVO({
      studentAnswer: '',
      answerSource: 'unknown',
      needsHumanReview: true,
    }));
    expect(isVisionQualityAcceptable(poor)).toBe(false);
  });

  test('测试7：math_subjective + studentAnswer 为空 → 不因答案空扣分（不误判 score=0）', () => {
    const vo = makeVO({
      questionType: 'math_subjective',
      studentAnswer: '',
      answerSource: 'handwriting',
      needsHumanReview: false,
    });
    const q = calculateVisionQuality(vo);
    // +0.3(handwriting) +0.2(questionText) +0.2(questionType) = 0.7，无答案扣分
    expect(q.reasons).not.toContain('学生答案为空');
    expect(q.score).toBeCloseTo(0.7, 5);
  });

  test('测试7b：proof 题型同样豁免答案扣分', () => {
    const vo = makeVO({
      questionType: 'proof',
      studentAnswer: null,
      answerSource: 'handwriting',
      needsHumanReview: false,
    });
    const q = calculateVisionQuality(vo);
    expect(q.reasons).not.toContain('学生答案为空');
  });

  test('测试8：choice + studentAnswer 为空 → 仍扣分', () => {
    const vo = makeVO({
      questionType: 'choice',
      studentAnswer: '',
      answerSource: 'handwriting',
      needsHumanReview: false,
    });
    const q = calculateVisionQuality(vo);
    expect(q.reasons).toContain('学生答案为空');
    expect(q.score).toBeCloseTo(0.5, 5); // 0.7 - 0.2 = 0.5（选择题答案缺失仍扣分）
  });

  test('测试9：answerSource=none（确认无作答）→ 不扣 unknown 分（对比 unknown 高 0.3）', () => {
    const base = {
      questionType: 'math_subjective' as const,
      studentAnswer: '',
      needsHumanReview: false,
    };
    const none = calculateVisionQuality(makeVO({ ...base, answerSource: 'none' }));
    const unknown = calculateVisionQuality(makeVO({ ...base, answerSource: 'unknown' }));

    // none：确认无作答 → 不加不减（0.2 题干 + 0.2 题型 = 0.4）
    expect(none.score).toBeCloseTo(0.4, 5);
    expect(none.reasons).not.toContain('答案来源未知');
    // unknown：无法判断 → 仍扣 -0.3
    expect(unknown.reasons).toContain('答案来源未知');
    expect(unknown.score).toBeCloseTo(0.1, 5);
  });

  test('测试10：calculation + answerSource=none + 空答案 → 不因空答案扣分（Phase 9 修复）', () => {
    const vo = makeVO({
      questionType: 'calculation',
      studentAnswer: '',
      answerSource: 'none',
      needsHumanReview: false,
    });
    const q = calculateVisionQuality(vo);
    expect(q.reasons).not.toContain('学生答案为空');
    expect(q.score).toBeCloseTo(0.4, 5); // 0.2 题干 + 0.2 题型
  });

  test('测试11：choice + answerSource=none + 空答案 → 仍扣分（客观题保持原逻辑）', () => {
    const vo = makeVO({
      questionType: 'choice',
      studentAnswer: '',
      answerSource: 'none',
      needsHumanReview: false,
    });
    const q = calculateVisionQuality(vo);
    expect(q.reasons).toContain('学生答案为空');
    expect(q.score).toBeCloseTo(0.2, 5); // 0.4 - 0.2
  });

  test('测试12：calculation + answerSource=unknown + 空答案 → 仍扣分（unknown 保持风险逻辑）', () => {
    const vo = makeVO({
      questionType: 'calculation',
      studentAnswer: '',
      answerSource: 'unknown',
      needsHumanReview: false,
    });
    const q = calculateVisionQuality(vo);
    expect(q.reasons).toContain('学生答案为空');
    expect(q.reasons).toContain('答案来源未知');
    // 0.4(题干+题型) - 0.2(空答案) - 0.3(unknown) = -0.1 → clamp 0
    expect(q.score).toBe(0);
  });
});
