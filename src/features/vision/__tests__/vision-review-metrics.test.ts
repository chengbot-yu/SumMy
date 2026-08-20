/**
 * features/vision/__tests__/vision-review-metrics.test.ts —— 人工确认 + 指标测试（Phase 7.5）。
 *
 * 覆盖：
 *   - applyVisionReview：确认后清除标记 / 编辑字段生效 / 不修改入参
 *   - createReviewRecord：记录结构
 *   - metrics：计数 / 重置
 */

import { applyVisionReview, createReviewRecord } from '../visionReview';
import { recordVisionResult, getVisionMetrics, resetVisionMetrics } from '../visionMetrics';

describe('applyVisionReview —— 人工确认', () => {
  const base = {
    studentAnswer: 'B',
    questionType: 'choice',
    subject: 'math',
    needsHumanReview: true,
  };

  test('确认后清除 needsHumanReview', () => {
    const result = applyVisionReview(base, { confirmed: true });
    expect(result.needsHumanReview).toBe(false);
    expect(result.studentAnswer).toBe('B');
  });

  test('编辑学生答案生效', () => {
    const result = applyVisionReview(base, { confirmed: true, editedStudentAnswer: 'C' });
    expect(result.studentAnswer).toBe('C');
  });

  test('编辑题型/学科生效', () => {
    const result = applyVisionReview(base, {
      confirmed: true,
      editedQuestionType: 'calculation',
      editedSubject: 'history',
    });
    expect(result.questionType).toBe('calculation');
    expect(result.subject).toBe('history');
  });

  test('不修改入参（纯函数）', () => {
    const snapshot = JSON.stringify(base);
    applyVisionReview(base, { confirmed: true, editedStudentAnswer: 'D' });
    expect(JSON.stringify(base)).toBe(snapshot);
  });
});

describe('createReviewRecord', () => {
  test('记录结构完整', () => {
    const rec = createReviewRecord('q1', { confirmed: true, editedStudentAnswer: 'A' });
    expect(rec.questionId).toBe('q1');
    expect(rec.result.editedStudentAnswer).toBe('A');
    expect(rec.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe('visionMetrics —— 内存统计', () => {
  beforeEach(() => resetVisionMetrics());

  test('统计计数正确', () => {
    recordVisionResult({ success: true, confidence: 0.9 });
    recordVisionResult({ success: true, confidence: 0.4 }); // 低置信度
    recordVisionResult({ success: false, timedOut: true });
    recordVisionResult({ success: false, needsHumanReview: true });

    const m = getVisionMetrics();
    expect(m.total).toBe(4);
    expect(m.success).toBe(2);
    expect(m.timeout).toBe(1);
    expect(m.lowConfidence).toBe(1);
    expect(m.humanReviewNeeded).toBe(1);
  });

  test('reset 清零', () => {
    recordVisionResult({ success: true });
    resetVisionMetrics();
    expect(getVisionMetrics().total).toBe(0);
  });

  test('快照不可变（返回副本）', () => {
    recordVisionResult({ success: true });
    const snap = getVisionMetrics();
    snap.total = 999;
    expect(getVisionMetrics().total).toBe(1);
  });
});
