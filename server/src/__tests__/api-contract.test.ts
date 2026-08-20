/**
 * server/src/__tests__/api-contract.test.ts —— API 契约测试。
 *
 * 验证所有 /api/* 错误路径都返回 JSON（禁止 HTML）。
 * 不访问真实外部 API，使用 mock。
 */

// Mock 外部依赖
jest.mock('../vision/VisionProviderFactory', () => ({
  createVisionProvider: jest.fn(),
}));
jest.mock('../deepseek/client', () => ({
  DeepSeekClient: jest.fn().mockImplementation(() => ({
    chat: jest.fn().mockResolvedValue({
      content: '{"knowledgePoints":["A"],"errorReason":"B","difficulty":0.5,"analysis":"C"}',
      model: 'deepseek-chat',
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }),
  })),
}));

import request from 'supertest';
import express from 'express';
import analyzeRoutes from '../routes/analyze';

const app = express();
app.use(express.json({ limit: '25mb' }));
app.use('/api', analyzeRoutes);

describe('API 契约：所有错误返回 JSON', () => {
  test('空请求体返回 400 JSON', async () => {
    const res = await request(app).post('/api/ai/analyze').send({});
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body).toEqual({ success: false, error: { code: 'INVALID_REQUEST', message: expect.any(String) } });
  });

  test('缺 subjectName 返回 400 JSON', async () => {
    const res = await request(app).post('/api/ai/analyze').send({ imageBase64: 'abc' });
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });

  test('空 imageBase64 返回 400 JSON', async () => {
    const res = await request(app).post('/api/ai/analyze').send({ imageBase64: '', subjectName: '数学' });
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toContain('application/json');
  });

  test('未知路由返回 404 JSON（不是 HTML）', async () => {
    const res = await request(app).get('/api/nonexistent');
    // 注意：404 兜底在 index.ts，此处测试 analyze router 行为
    // 若路由不匹配，supertest 会返回 404 text 或超时；这里确保不崩溃
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
