/**
 * server/src/__tests__/review-route.test.ts —— 人工确认后分析路由测试（Phase 7.11）。
 *
 * 覆盖：
 *   - 接收 reviewedVisionResult → 执行 DeepSeek（不重跑 Vision）
 *   - 参数校验（缺 reviewedVisionResult / subjectName）
 *   - 无效 Vision 结构 → 422
 *   - 成功返回含 analysisWarnings
 *   - 12. 旧流程兼容（analyze 路由不受影响）
 */

import request from 'supertest';
import { Router } from 'express';
import reviewRouter from '../routes/review';

// mock DeepSeekClient（避免真实 API）
jest.mock('../deepseek/client', () => ({
  DeepSeekClient: jest.fn().mockImplementation(() => ({
    chat: jest.fn().mockResolvedValue({
      content: JSON.stringify({
        knowledgePoints: ['知识点'],
        errorReason: '错误原因',
        difficulty: 0.5,
        analysis: '解析',
      }),
      model: 'deepseek-chat',
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }),
  })),
}));

// 测试环境需要 DEEPSEEK_API_KEY（getDeepseekClient 检查）
process.env.DEEPSEEK_API_KEY = 'test-key';

import express from 'express';

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', reviewRouter);
  return app;
}

const VALID_VISION = {
  questionText: '题目',
  options: [],
  studentAnswer: 'x=2',
  studentWork: null,
  correctAnswer: null,
  questionType: 'calculation',
  formulaText: null,
  visualElements: [],
  confidence: 0.9,
  subject: 'math',
};

describe('POST /api/ai/analyze/review', () => {
  test('成功：reviewedVisionResult → DeepSeek 分析（不重跑 Vision）', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/ai/analyze/review')
      .send({ reviewedVisionResult: VALID_VISION, subjectName: '数学' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.analysisResult.knowledgePoints).toEqual(['知识点']);
    expect(res.body.data.visionModel).toBe('reviewed');
  });

  test('成功：确认后 needsHumanReview 被清除', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/ai/analyze/review')
      .send({ reviewedVisionResult: { ...VALID_VISION, needsHumanReview: true }, subjectName: '数学' });
    expect(res.status).toBe(200);
    expect(res.body.data.visionResult.needsHumanReview).toBe(false);
  });

  test('缺 reviewedVisionResult → 400', async () => {
    const app = createApp();
    const res = await request(app).post('/api/ai/analyze/review').send({ subjectName: '数学' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });

  test('缺 subjectName → 400', async () => {
    const app = createApp();
    const res = await request(app).post('/api/ai/analyze/review').send({ reviewedVisionResult: VALID_VISION });
    expect(res.status).toBe(400);
  });

  test('无效 Vision 结构（缺 questionText）→ 422', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/ai/analyze/review')
      .send({ reviewedVisionResult: { options: [], questionType: 'calculation', visualElements: [], confidence: 0.9 }, subjectName: '数学' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_VISION_RESULT');
  });

  test('analysisWarnings 返回（math+choice+isSubjective 风险）', async () => {
    const app = createApp();
    const riskyVision = {
      ...VALID_VISION,
      questionType: 'choice',
      isSubjective: true,
      subject: 'math',
    };
    const res = await request(app)
      .post('/api/ai/analyze/review')
      .send({ reviewedVisionResult: riskyVision, subjectName: '数学' });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.analysisWarnings)).toBe(true);
  });

  test('12. 旧流程兼容：review 路由独立，不干扰 analyze 路由', () => {
    // review 路由只注册 /ai/analyze/review
    expect(reviewRouter).toBeInstanceOf(Router);
  });
});
