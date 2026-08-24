import request from 'supertest';
import express from 'express';
import fs from 'fs';
import path from 'path';
import aiProvidersRouter from '../routes/aiProviders';
import aiRoutes from '../routes/ai';
import { analyzeWithUserProvider } from '../routes/analyze';

const dataFile = path.resolve(process.cwd(), 'server', 'data', 'aiProviders.json');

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

beforeEach(() => {
  try {
    fs.unlinkSync(dataFile);
  } catch {
    // ignore
  }
});

afterEach(() => {
  jest.restoreAllMocks();
  try {
    fs.unlinkSync(dataFile);
  } catch {
    // ignore
  }
});

describe('Provider persistence', () => {
  it('POST saves provider and GET returns it with masked key', async () => {
    const app = createApp();
    const post = await request(app)
      .post('/api/ai/providers')
      .send({ name: 'Deepseek', baseUrl: 'https://api.deepseek.com', apiKey: 'sk-test-secret', models: ['deepseek-chat'] });

    expect(post.status).toBe(200);
    expect(post.body.success).toBe(true);
    expect(post.body.data.name).toBe('Deepseek');
    expect(post.body.data.apiKeyMasked).not.toContain('sk-test-secret');

    const get = await request(app).get('/api/ai/providers');
    expect(get.body.success).toBe(true);
    expect(get.body.data).toHaveLength(1);
    expect(get.body.data[0].name).toBe('Deepseek');
    expect(get.body.data[0].models).toEqual(['deepseek-chat']);
  });

  it('rejects missing fields', async () => {
    const res = await request(createApp())
      .post('/api/ai/providers')
      .send({ baseUrl: 'https://api.deepseek.com' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('deletes provider and returns success', async () => {
    const app = createApp();
    const post = await request(app).post('/api/ai/providers').send({ name: 'Temp', baseUrl: 'https://x.com/v1', apiKey: 'key', models: ['m'] });
    const id = post.body.data.id;

    const del = await request(app).delete(`/api/ai/providers/${id}`);
    expect(del.body.success).toBe(true);

    const get = await request(app).get('/api/ai/providers');
    expect(get.body.data).toHaveLength(0);
  });

  it('keeps multiple providers without overwriting', async () => {
    const app = createApp();
    await request(app).post('/api/ai/providers').send({ name: 'Deepseek', baseUrl: 'https://api.deepseek.com', apiKey: 'key-a', models: ['deepseek-chat'] });
    await request(app).post('/api/ai/providers').send({ name: 'Qwen', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', apiKey: 'key-b', models: ['qwen-max'] });

    const get = await request(app).get('/api/ai/providers');
    expect(get.body.data).toHaveLength(2);
    expect(get.body.data.map((p: { name: string }) => p.name)).toEqual(['Deepseek', 'Qwen']);
  });
});

describe('AI connection test uses selected provider', () => {
  it('calls the selected provider, not DeepSeek', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api', aiRoutes);
    app.use('/api/ai', aiProvidersRouter);

    await request(app).post('/api/ai/providers').send({
      name: 'Relay',
      baseUrl: 'https://relay.example.com/v1',
      apiKey: 'relay-key',
      models: ['relay-model'],
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: 'ok' } }],
        model: 'relay-model',
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    } as Response) as unknown as typeof fetch;

    const get = await request(app).get('/api/ai/providers');
    const providerId = get.body.data[0].id;

    const res = await request(app)
      .post('/api/ai/test')
      .send({ message: 'ping', providerId });

    expect(res.body.success).toBe(true);
    expect(res.body.data.model).toBe('relay-model');
    const fetchMock = global.fetch as jest.Mock;
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('relay.example.com');
    expect(calledUrl).not.toContain('api.deepseek.com');
  });
});

describe('Vision analyze uses selected provider', () => {
  it('switches to provider B when providerId points to B', async () => {
    const app = createApp();
    await request(app).post('/api/ai/providers').send({ name: 'A', baseUrl: 'https://a.example.com/v1', apiKey: 'key-a', models: ['vision-a'] });
    await request(app).post('/api/ai/providers').send({ name: 'B', baseUrl: 'https://b.example.com/v1', apiKey: 'key-b', models: ['vision-b'] });
    const get = await request(app).get('/api/ai/providers');
    const providerB = get.body.data.find((p: { name: string }) => p.name === 'B');

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ questionText: '题目', options: [], questionType: 'choice', confidence: 0.9 }) } }],
        model: 'vision-b',
      }),
    } as Response) as unknown as typeof fetch;

    const result = await analyzeWithUserProvider(providerB.id, 'base64data', 'image/jpeg');
    expect(result.model).toBe('vision-b');
    const calledUrl = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('b.example.com');
  });

  it('calls provider A baseUrl when providerId points to A', async () => {
    const app = createApp();
    await request(app).post('/api/ai/providers').send({ name: 'A', baseUrl: 'https://a.example.com/v1', apiKey: 'key-a', models: ['vision-model'] });
    const get = await request(app).get('/api/ai/providers');
    const providerId = get.body.data[0].id;

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ questionText: '题目', options: [], questionType: 'choice', confidence: 0.9 }) } }],
        model: 'vision-model',
      }),
    } as Response) as unknown as typeof fetch;

    const result = await analyzeWithUserProvider(providerId, 'base64data', 'image/jpeg');
    expect(result.model).toBe('vision-model');
    const calledUrl = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('a.example.com');
  });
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
