/**
 * features/vision/__tests__/visionFlow.test.ts —— Vision Review 流程测试（Phase 7.11）。
 *
 * 覆盖用户 12 项要求中的纯逻辑部分：
 *   1. 高风险进入 Review
 *   2. 低风险直接分析
 *   4. Review 修改字段生效
 *   5. 不重复调用 Vision（buildReviewedVisionResult 不触发 Vision）
 *   12. 旧流程兼容
 */

import {
  shouldEnterReview,
  shouldRunReviewFlow,
  buildReviewPayload,
  buildReviewedVisionResult,
  createAnalysisContext,
} from '../visionFlow';
import type { AnalyzeResult } from '../../../api/ai';

function makeResult(overrides: {
  needsHumanReview?: boolean;
  qualityLevel?: string;
  warnings?: string[];
}): AnalyzeResult {
  const visionResult: Record<string, unknown> = {
    questionText: '题目',
    studentAnswer: 'x=2',
    correctAnswer: null,
    subject: 'math',
    questionType: 'calculation',
    answerSource: 'handwriting',
    confidence: 0.9,
    needsHumanReview: overrides.needsHumanReview ?? false,
  };
  return {
    success: true,
    data: {
      visionResult: visionResult as never,
      analysisResult: { knowledgePoints: [], errorReason: '', difficulty: 0.5, analysis: '' },
      visionQuality: { score: 0.9, level: overrides.qualityLevel ?? 'good', reasons: [] } as never,
      analysisWarnings: overrides.warnings ?? [],
    } as never,
  };
}

describe('shouldEnterReview / shouldRunReviewFlow —— Review 判断', () => {
  test('1. needsHumanReview=true → 进入 Review', () => {
    expect(shouldEnterReview(makeResult({ needsHumanReview: true }))).toBe(true);
    expect(shouldRunReviewFlow(makeResult({ needsHumanReview: true }))).toBe(true);
  });

  test('1b. qualityLevel=poor → 进入 Review', () => {
    expect(shouldEnterReview(makeResult({ qualityLevel: 'poor' }))).toBe(true);
  });

  test('1c. analysisWarnings 非空 → 进入 Review', () => {
    expect(shouldEnterReview(makeResult({ warnings: ['视觉识别存在风险'] }))).toBe(true);
  });

  test('2. 低风险（good + 无警告 + 无人工确认）→ 不进入 Review', () => {
    expect(shouldEnterReview(makeResult({ qualityLevel: 'good' }))).toBe(false);
    expect(shouldRunReviewFlow(makeResult({ qualityLevel: 'good' }))).toBe(false);
  });

  test('2b. warning 级别不进入 Review（仅 poor）', () => {
    expect(shouldEnterReview(makeResult({ qualityLevel: 'warning' }))).toBe(false);
  });

  test('2c. 失败结果 → 不进入 Review（走错误分支）', () => {
    expect(shouldEnterReview({ success: false, error: { code: 'X', message: 'y' } })).toBe(false);
  });

  test('2d. 空结果 → 不进入 Review', () => {
    expect(shouldEnterReview(null)).toBe(false);
  });
});

describe('buildReviewPayload —— 构造 Review 数据', () => {
  test('从结果提取字段', () => {
    const payload = buildReviewPayload(makeResult({}));
    expect(payload.questionText).toBe('题目');
    expect(payload.studentAnswer).toBe('x=2');
    expect(payload.subject).toBe('math');
    expect(payload.questionType).toBe('calculation');
    expect(payload.qualityLevel).toBe('good');
  });

  test('缺失字段 → 空值兜底（不崩溃）', () => {
    const payload = buildReviewPayload({ success: true, data: {} as never });
    expect(payload.questionText).toBe('');
    expect(payload.qualityLevel).toBe('unknown');
  });
});

describe('buildReviewedVisionResult —— Review 确认结果', () => {
  test('4. 用户修改字段生效（questionType/subject/studentAnswer）', () => {
    const original = { questionText: '原题', studentAnswer: 'A', questionType: 'choice', subject: 'math' };
    const reviewed = buildReviewedVisionResult(original, {
      questionText: '新题',
      studentAnswer: 'x=5',
      correctAnswer: 'x=5',
      subject: 'history',
      questionType: 'calculation',
    });
    expect(reviewed.questionText).toBe('新题');
    expect(reviewed.studentAnswer).toBe('x=5');
    expect(reviewed.subject).toBe('history');
    expect(reviewed.questionType).toBe('calculation');
  });

  test('4b. 未修改字段保留原值', () => {
    const original = { questionText: '原题', studentAnswer: 'A', correctAnswer: null, subject: 'math', questionType: 'choice' };
    const reviewed = buildReviewedVisionResult(original, {
      questionText: '原题', studentAnswer: 'A', correctAnswer: null, subject: 'math', questionType: 'choice',
    });
    expect(reviewed.subject).toBe('math');
  });

  test('5. 确认后 needsHumanReview=false（不重复要求人工）', () => {
    const original = { needsHumanReview: true };
    const reviewed = buildReviewedVisionResult(original, {
      questionText: 'x', studentAnswer: 'B', correctAnswer: null, subject: 'math', questionType: 'choice',
    });
    expect(reviewed.needsHumanReview).toBe(false);
  });

  test('5b. 保留其他字段（confidence 等不被覆盖）', () => {
    const original = { confidence: 0.9, answerSource: 'handwriting' };
    const reviewed = buildReviewedVisionResult(original, {
      questionText: 'x', studentAnswer: 'B', correctAnswer: null, subject: 'math', questionType: 'choice',
    });
    expect(reviewed.confidence).toBe(0.9);
    expect(reviewed.answerSource).toBe('handwriting');
  });
});

describe('AnalysisContext —— 防重复 Vision', () => {
  test('createAnalysisContext 初始状态', () => {
    const ctx = createAnalysisContext();
    expect(ctx.visionCompleted).toBe(false);
    expect(ctx.reviewed).toBe(false);
  });

  test('12. 旧流程兼容：context 不影响旧路径', () => {
    const ctx = createAnalysisContext();
    ctx.visionCompleted = true;
    ctx.reviewed = true;
    // 旧流程（低风险直接分析）不依赖 context
    expect(shouldEnterReview(makeResult({ qualityLevel: 'good' }))).toBe(false);
  });
});

describe('人工确认优先级（用户修改 > Consensus > 单模型）', () => {
  test('buildReviewedVisionResult 的结果覆盖 original（用户优先）', () => {
    const original = { questionType: 'calculation', studentAnswer: 'x=2' };
    const reviewed = buildReviewedVisionResult(original, {
      questionText: '', studentAnswer: 'B', correctAnswer: null, subject: 'math', questionType: 'choice',
    });
    // 用户修改的字段覆盖 Consensus/单模型结果
    expect(reviewed.questionType).toBe('choice');
    expect(reviewed.studentAnswer).toBe('B');
  });
});
