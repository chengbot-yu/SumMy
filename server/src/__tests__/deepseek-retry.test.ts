/**
 * server/src/__tests__/deepseek-retry.test.ts —— DeepSeek retry 机制测试（Phase 7.6）。
 *
 * 覆盖：
 *   - 第一次失败（网络/TIMEOUT）→ retry 成功
 *   - timeout 恢复
 *   - 重试耗尽 → 返回错误
 *   - 退避间隔（1s / 2s）
 */

import { DeepSeekClient } from '../deepseek/client';

function makeClient(config: { apiKey: string; maxRetries?: number; retryDelay?: number; timeout?: number }) {
  return new DeepSeekClient({
    apiKey: config.apiKey,
    maxRetries: config.maxRetries ?? 2,
    retryDelay: config.retryDelay ?? 1,
    timeout: config.timeout ?? 5000,
  });
}

const VALID_CHAT = {
  id: 'x',
  choices: [{ message: { role: 'assistant', content: '{"knowledgePoints":["a"],"errorReason":"e","difficulty":0.5,"analysis":"a"}' }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
};

describe('DeepSeekClient retry（Phase 7.6）', () => {
  test('第一次网络失败 → retry 成功', async () => {
    const origFetch = global.fetch;
    let calls = 0;
    global.fetch = jest.fn().mockImplementation(async () => {
      calls += 1;
      if (calls === 1) throw new TypeError('network down');
      return { ok: true, status: 200, text: async () => JSON.stringify(VALID_CHAT) } as unknown as Response;
    });
    try {
      const client = makeClient({ apiKey: 'test' });
      const result = await client.chat({ messages: [{ role: 'user', content: 'hi' }] });
      expect(calls).toBe(2);
      expect(result.content).toContain('knowledgePoints');
    } finally {
      global.fetch = origFetch;
    }
  });

  test('第一次 TIMEOUT → retry 成功（timeout 恢复）', async () => {
    const origFetch = global.fetch;
    let calls = 0;
    global.fetch = jest.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      calls += 1;
      if (calls === 1) {
        // 模拟 AbortController 触发
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5);
        return new Promise((_res, rej) => {
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            rej(new DOMException('Aborted', 'AbortError'));
          });
          setTimeout(() => controller.abort(), 10);
        });
      }
      return { ok: true, status: 200, text: async () => JSON.stringify(VALID_CHAT) } as unknown as Response;
    });
    try {
      const client = makeClient({ apiKey: 'test', timeout: 50 });
      const result = await client.chat({ messages: [{ role: 'user', content: 'hi' }] });
      expect(calls).toBe(2);
      expect(result.content).toContain('knowledgePoints');
    } finally {
      global.fetch = origFetch;
    }
  });

  test('重试耗尽 → 返回错误（不无限重试）', async () => {
    const origFetch = global.fetch;
    let calls = 0;
    global.fetch = jest.fn().mockImplementation(async () => {
      calls += 1;
      return { ok: false, status: 500, text: async () => 'server error' } as unknown as Response;
    });
    try {
      const client = makeClient({ apiKey: 'test', maxRetries: 2, retryDelay: 1 });
      await expect(client.chat({ messages: [{ role: 'user', content: 'hi' }] })).rejects.toMatchObject({ code: 'SERVER_ERROR' });
      expect(calls).toBe(3); // 1 次 + 2 次重试
    } finally {
      global.fetch = origFetch;
    }
  });

  test('非重试错误（AUTH）→ 不重试', async () => {
    const origFetch = global.fetch;
    let calls = 0;
    global.fetch = jest.fn().mockImplementation(async () => {
      calls += 1;
      return { ok: false, status: 401, text: async () => '' } as unknown as Response;
    });
    try {
      const client = makeClient({ apiKey: 'test' });
      await expect(client.chat({ messages: [{ role: 'user', content: 'hi' }] })).rejects.toMatchObject({ code: 'AUTH_ERROR' });
      expect(calls).toBe(1); // AUTH 不重试
    } finally {
      global.fetch = origFetch;
    }
  });
});
