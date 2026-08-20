/**
 * server/src/__tests__/phase8-analysis.test.ts —— Phase 8.1/8.3/8.4 测试。
 *
 * 覆盖：
 *   - 错误分类（规则 + DeepSeek 融合 + 六科统一 + 兜底）
 *   - 知识点关联（importance/errorCount/排序）
 *   - 复习建议（连续错误/掌握度/近期错误/保持）
 */

import { classifyErrorPattern, ERROR_TYPE_LABELS } from '../features/analysis/errorClassification';
import { buildKnowledgeLink, buildKnowledgeLinks } from '../features/analysis/knowledgeLink';
import { generateReviewRecommendation, generateReviewRecommendations } from '../features/recommendation/reviewRecommendation';

describe('8.1 classifyErrorPattern —— 错误分类', () => {
  test('DeepSeek category=calculation → CALCULATION_ERROR', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '题', studentAnswer: '错', correctAnswer: '对',
      structuredKnowledgePoints: [{ name: 'x', category: 'calculation', confidence: 0.8 }],
    });
    expect(r.type).toBe('CALCULATION_ERROR');
  });

  test('DeepSeek category=concept → MISCONCEPTION', () => {
    const r = classifyErrorPattern({
      subject: 'chinese', questionText: '题', studentAnswer: 'a', correctAnswer: 'b',
      structuredKnowledgePoints: [{ name: 'x', category: 'concept', confidence: 0.8 }],
    });
    expect(r.type).toBe('MISCONCEPTION');
  });

  test('分析文本含"计算" → CALCULATION_ERROR（规则兜底）', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '题', studentAnswer: '1', correctAnswer: '2',
      analysis: '学生在计算过程中出错',
    });
    expect(r.type).toBe('CALCULATION_ERROR');
  });

  test('分析文本含"混淆概念" → MISCONCEPTION', () => {
    const r = classifyErrorPattern({
      subject: 'history', questionText: '题', studentAnswer: 'a', correctAnswer: 'b',
      analysis: '学生混淆了两个概念',
    });
    expect(r.type).toBe('MISCONCEPTION');
  });

  test('分析文本含"审题" → READING_ERROR', () => {
    const r = classifyErrorPattern({
      subject: 'geography', questionText: '题', studentAnswer: 'a', correctAnswer: 'b',
      analysis: '学生审题不清，忽略了题干条件',
    });
    expect(r.type).toBe('READING_ERROR');
  });

  test('分析文本含"粗心" → CARELESS_ERROR', () => {
    const r = classifyErrorPattern({
      subject: 'foreign', questionText: '题', studentAnswer: 'a', correctAnswer: 'b',
      analysis: '粗心笔误导致',
    });
    expect(r.type).toBe('CARELESS_ERROR');
  });

  test('答案短且不同 → CARELESS_ERROR（答案对比兜底）', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '题', studentAnswer: 'B', correctAnswer: 'C',
    });
    expect(r.type).toBe('CARELESS_ERROR');
  });

  test('无信号 → UNKNOWN（不崩溃）', () => {
    const r = classifyErrorPattern({ subject: 'politics', questionText: '题', studentAnswer: '', correctAnswer: null });
    expect(r.type).toBe('UNKNOWN');
  });

  test('六科统一（无单科分支）', () => {
    const subjects = ['math', 'chinese', 'foreign', 'politics', 'history', 'geography'];
    for (const s of subjects) {
      const r = classifyErrorPattern({ subject: s, questionText: '题', studentAnswer: 'a', correctAnswer: 'b', analysis: '概念理解错误' });
      expect(r.type).toBe('MISCONCEPTION');
    }
  });

  test('中文标签映射', () => {
    expect(ERROR_TYPE_LABELS.MISCONCEPTION).toBe('概念理解错误');
    expect(ERROR_TYPE_LABELS.CALCULATION_ERROR).toBe('计算错误');
    expect(ERROR_TYPE_LABELS.UNKNOWN).toBe('无法确定');
  });

  test('errorPatterns 文本信号', () => {
    const r = classifyErrorPattern({
      subject: 'math', questionText: '题', studentAnswer: 'a', correctAnswer: 'b',
      errorPatterns: ['混淆函数单调性'],
    });
    expect(r.type).toBe('MISCONCEPTION');
  });

  test('confidence 范围 0-1', () => {
    const r = classifyErrorPattern({ subject: 'math', questionText: '题', studentAnswer: 'a', correctAnswer: 'b', analysis: '计算错误' });
    expect(r.confidence).toBeGreaterThanOrEqual(0);
    expect(r.confidence).toBeLessThanOrEqual(1);
  });
});

describe('8.3 buildKnowledgeLink —— 知识点关联', () => {
  test('mastery<0.4 → importance=high', () => {
    const link = buildKnowledgeLink({ knowledgePoint: '二次函数', errorCount: 1, lastErrorTime: 't', mastery: 0.3 });
    expect(link.importance).toBe('high');
  });

  test('errorCount>=3 → importance=high', () => {
    const link = buildKnowledgeLink({ knowledgePoint: '导数', errorCount: 4, lastErrorTime: 't', mastery: 0.6 });
    expect(link.importance).toBe('high');
  });

  test('errorCount=2 → medium', () => {
    const link = buildKnowledgeLink({ knowledgePoint: '文言实词', errorCount: 2, lastErrorTime: 't', mastery: 0.6 });
    expect(link.importance).toBe('medium');
  });

  test('errorCount=1 mastery高 → low', () => {
    const link = buildKnowledgeLink({ knowledgePoint: '气候类型', errorCount: 1, lastErrorTime: 't', mastery: 0.8 });
    expect(link.importance).toBe('low');
  });

  test('relatedQuestions 透传', () => {
    const link = buildKnowledgeLink({ knowledgePoint: 'x', errorCount: 1, lastErrorTime: 't', relatedQuestionIds: ['q1', 'q2'] });
    expect(link.relatedQuestions).toEqual(['q1', 'q2']);
  });

  test('批量按 errorCount 降序', () => {
    const links = buildKnowledgeLinks([
      { knowledgePoint: 'a', errorCount: 1, lastErrorTime: 't' },
      { knowledgePoint: 'b', errorCount: 5, lastErrorTime: 't' },
    ]);
    expect(links[0].knowledgePoint).toBe('b');
  });
});

describe('8.4 generateReviewRecommendation —— 复习建议', () => {
  test('连续 3 次错误 → high + review_wrong_question', () => {
    const r = generateReviewRecommendation({ knowledgePoint: '二次函数', mastery: 0.5, wrongCount: 3, totalAttempts: 3, consecutiveWrong: 3 });
    expect(r.priority).toBe('high');
    expect(r.recommendedAction).toBe('review_wrong_question');
    expect(r.reason).toContain('连续 3 次错误');
  });

  test('mastery<0.4 → high + similar_question', () => {
    const r = generateReviewRecommendation({ knowledgePoint: '导数', mastery: 0.3, wrongCount: 2, totalAttempts: 5 });
    expect(r.priority).toBe('high');
    expect(r.recommendedAction).toBe('similar_question');
  });

  test('wrongCount>=3 → high', () => {
    const r = generateReviewRecommendation({ knowledgePoint: 'x', mastery: 0.5, wrongCount: 3, totalAttempts: 4 });
    expect(r.priority).toBe('high');
  });

  test('近期错误（7天内）→ medium', () => {
    const r = generateReviewRecommendation({ knowledgePoint: 'x', mastery: 0.6, wrongCount: 1, totalAttempts: 2, lastWrongDaysAgo: 2 });
    expect(r.priority).toBe('medium');
  });

  test('掌握较好 → low + challenge_question', () => {
    const r = generateReviewRecommendation({ knowledgePoint: 'x', mastery: 0.9, wrongCount: 0, totalAttempts: 1 });
    expect(r.priority).toBe('low');
    expect(r.recommendedAction).toBe('challenge_question');
  });

  test('suggestion 包含知识点名', () => {
    const r = generateReviewRecommendation({ knowledgePoint: '工业革命', mastery: 0.3, wrongCount: 3, totalAttempts: 3 });
    expect(r.suggestion).toContain('工业革命');
  });

  test('批量按 priority 排序（high 在前）', () => {
    const list = generateReviewRecommendations([
      { knowledgePoint: 'a', mastery: 0.9, wrongCount: 0, totalAttempts: 1 },
      { knowledgePoint: 'b', mastery: 0.3, wrongCount: 3, totalAttempts: 3 },
    ]);
    expect(list[0].knowledgePoint).toBe('b');
    expect(list[0].priority).toBe('high');
  });

  test('六科统一（无单科分支）', () => {
    const subjects = ['math', 'chinese', 'foreign', 'politics', 'history', 'geography'];
    for (const s of subjects) {
      const r = generateReviewRecommendation({ knowledgePoint: `${s}-知识点`, mastery: 0.3, wrongCount: 3, totalAttempts: 3 });
      expect(r.priority).toBe('high');
    }
  });
});
