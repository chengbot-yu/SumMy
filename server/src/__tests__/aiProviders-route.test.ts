import request from 'supertest';
import express from 'express';
import aiProvidersRouter from '../routes/aiProviders';

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/ai', aiProvidersRouter);
  return app;
}

function mockFetch(ok: boolean, status: number, body: unknown) {
  return jest.fn().mockResolvedValue({
    ok,
    status,
    json: async () => body,
  } as Response);
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/ai/providers/fetch-models', () => {
  it('returns models for DeepSeek', async () => {
    const fetchMock = mockFetch(true, 200, { data: [{ id: 'deepseek-chat' }] });
    global.fetch = fetchMock as unknown as typeof fetch;

    const res = await request(createApp())
      .post('/api/ai/providers/fetch-models')
      .send({ baseUrl: 'https://api.deepseek.com', apiKey: 'test-key' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.models).toEqual(['deepseek-chat']);
    expect(res.body.models[0].name).toBe('deepseek-chat');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.deepseek.com/models',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-key' }),
      }),
    );
  });

  it('returns models for Qwen / DashScope compatible endpoint', async () => {
    global.fetch = mockFetch(true, 200, { data: [{ id: 'qwen-max', name: 'Qwen Max' }] }) as unknown as typeof fetch;

    const res = await request(createApp())
      .post('/api/ai/providers/fetch-models')
      .send({ baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', apiKey: 'test-key' });

    expect(res.body.success).toBe(true);
    expect(res.body.data.models).toEqual(['qwen-max']);
    expect(res.body.models[0].name).toBe('Qwen Max');
  });

  it('returns sanitized error when upstream fails', async () => {
    global.fetch = mockFetch(false, 401, { error: { message: 'Invalid API key' } }) as unknown as typeof fetch;

    const res = await request(createApp())
      .post('/api/ai/providers/fetch-models')
      .send({ baseUrl: 'https://api.deepseek.com', apiKey: 'bad-key' });

    expect(res.body.success).toBe(false);
    expect(res.body.error.message).toBe('Invalid API key');
  });

  it('rejects missing apiKey', async () => {
    const res = await request(createApp())
      .post('/api/ai/providers/fetch-models')
      .send({ baseUrl: 'https://api.deepseek.com' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
