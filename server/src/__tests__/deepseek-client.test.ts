/**
 * server/src/__tests__/deepseek-client.test.ts —— DeepSeek Client 单元测试。
 *
 * Mock fetch，验证：
 *   - 成功响应
 *   - timeout
 *   - 401 → AUTH_ERROR（不重试）
 *   - 429 → RATE_LIMIT（重试）
 *   - 5xx → SERVER_ERROR（重试）
 *   - invalid JSON → INVALID_RESPONSE
 *   - 缺少 API Key → 启动报错
 *   - 重试次数上限
 */

const mockFetch = jest.fn();
global.fetch = mockFetch as any;

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockFetch.mockReset();
  jest.clearAllTimers();
});

afterEach(() => {
  jest.restoreAllMocks();
});

import { DeepSeekClient } from '../deepseek/client';

function mockSuccess(content = '测试成功') {
  mockFetch.mockResolvedValue({
    ok: true,
    text: async () => JSON.stringify({
      choices: [{ message: { content } }],
      model: 'deepseek-chat',
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
    }),
  });
}

function mockHttpError(status: number, body = '{}') {
  mockFetch.mockResolvedValue({
    ok: false,
    status,
    text: async () => body,
  });
}

function mockNetworkError() {
  mockFetch.mockRejectedValue(new TypeError('fetch failed'));
}

function mockTimeout() {
  mockFetch.mockRejectedValue(new DOMException('The operation was aborted.', 'AbortError'));
}

/** retryDelay: 0 让测试无延迟完成。 */
function client(overrides: Record<string, unknown> = {}) {
  return new DeepSeekClient({ apiKey: 'test-key', retryDelay: 0, maxRetries: 2, ...overrides });
}

describe('DeepSeekClient', () => {
  test('构造函数缺少 API Key 抛错', () => {
    expect(() => new DeepSeekClient({ apiKey: '' })).toThrow('API Key is required');
  });

  test('成功响应：返回 content', async () => {
    mockSuccess('Hello');
    const result = await client().chat({ messages: [{ role: 'user', content: 'hi' }] });
    expect(result.content).toBe('Hello');
    expect(result.model).toBe('deepseek-chat');
    expect(result.usage.total_tokens).toBe(30);
  });

  test('401 → AUTH_ERROR（不重试）', async () => {
    mockHttpError(401, JSON.stringify({ error: { message: 'Invalid key' } }));
    await expect(
      client().chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'AUTH_ERROR' });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('429 → RATE_LIMIT + 重试', async () => {
    mockHttpError(429, JSON.stringify({ error: { message: 'Rate limited' } }));
    await expect(
      client({ maxRetries: 2 }).chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'RATE_LIMIT' });
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  test('5xx → SERVER_ERROR + 重试', async () => {
    mockHttpError(500, 'Internal error');
    await expect(
      client({ maxRetries: 1 }).chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'SERVER_ERROR' });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test('400 → BAD_REQUEST（不重试）', async () => {
    mockHttpError(400, JSON.stringify({ error: { message: 'Bad params' } }));
    await expect(
      client().chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('invalid JSON response → INVALID_RESPONSE', async () => {
    mockFetch.mockResolvedValue({ ok: true, text: async () => 'not an object' });
    await expect(
      client().chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  test('empty choices → INVALID_RESPONSE', async () => {
    mockFetch.mockResolvedValue({ ok: true, text: async () => JSON.stringify({ choices: [] }) });
    await expect(
      client().chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  test('network error + 重试后失败', async () => {
    mockNetworkError();
    await expect(
      client({ maxRetries: 1 }).chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test('timeout + 重试后失败', async () => {
    mockTimeout();
    await expect(
      client({ maxRetries: 1, timeout: 100 }).chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test('empty messages → BAD_REQUEST', async () => {
    await expect(
      client().chat({ messages: [] }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mockFetch).toHaveBeenCalledTimes(0);
  });

  test('retry max limit: only retries maxRetries times', async () => {
    mockHttpError(500);
    await expect(
      client({ maxRetries: 3 }).chat({ messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toMatchObject({ code: 'SERVER_ERROR' });
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });
});
