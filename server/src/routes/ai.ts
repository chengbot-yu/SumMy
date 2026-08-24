/**
 * server/src/routes/ai.ts —— AI 测试路由。
 *
 * POST /api/ai/test
 *
 * 最小闭环验证：客户端 → 后端 → DeepSeek → 后端 → 客户端。
 */

import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { DeepSeekClient } from '../deepseek/client';

const router = Router();

interface StoredProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  models: string[];
}

function readProviders(): StoredProvider[] {
  try {
    const dataFile = path.resolve(process.cwd(), 'server', 'data', 'aiProviders.json');
    if (!fs.existsSync(dataFile)) return [];
    const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8')) as { providers?: StoredProvider[] };
    return Array.isArray(parsed.providers) ? parsed.providers : [];
  } catch {
    return [];
  }
}

/** 创建 DeepSeek Client（延迟初始化，确保 env 已加载）。 */
let client: DeepSeekClient | null = null;

function getClient(): DeepSeekClient {
  if (!client) {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      throw new Error('DEEPSEEK_API_KEY is not configured');
    }
    client = new DeepSeekClient({ apiKey });
  }
  return client;
}

/** POST /api/ai/test */
router.post('/ai/test', async (req: Request, res: Response) => {
  try {
    const { message } = req.body;

    // 参数校验
    if (typeof message !== 'string') {
      res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'message must be a string' },
      });
      return;
    }
    if (message.length === 0) {
      res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'message must not be empty' },
      });
      return;
    }
    if (message.length > 1000) {
      res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'message must not exceed 1000 characters' },
      });
      return;
    }

    const { providerId } = req.body as { providerId?: string };

    // 如果指定了 Provider，使用当前选中的 Provider 测试
    if (providerId) {
      const provider = readProviders().find((p) => p.id === providerId);
      if (!provider) {
        res.status(400).json({
          success: false,
          error: { code: 'PROVIDER_NOT_FOUND', message: '当前 Provider 不存在，请重新配置' },
        });
        return;
      }
      const model = provider.models[0];
      if (!model) {
        res.status(400).json({
          success: false,
          error: { code: 'PROVIDER_NO_MODEL', message: '当前 Provider 没有可用模型' },
        });
        return;
      }

      try {
        const upstream = await fetch(`${provider.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${provider.apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: message }],
            max_tokens: 2048,
            temperature: 0.7,
          }),
          signal: AbortSignal.timeout(15000),
        });
        const data = (await upstream.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          model?: string;
          usage?: unknown;
          error?: { message?: string };
        };
        if (!upstream.ok) {
          const errMsg = data.error?.message ? data.error.message.split(provider.apiKey).join('***') : `上游返回 HTTP ${upstream.status}`;
          res.json({ success: false, error: { code: 'PROVIDER_TEST_FAILED', message: `当前 Provider 连接失败：${errMsg}` } });
          return;
        }
        res.json({
          success: true,
          data: {
            content: data.choices?.[0]?.message?.content ?? '',
            model: data.model ?? model,
            usage: data.usage,
          },
        });
        return;
      } catch (err) {
        const msg = err instanceof Error && err.name === 'TimeoutError' ? '请求超时' : '无法连接当前 Provider';
        res.json({ success: false, error: { code: 'PROVIDER_TEST_FAILED', message: `当前 Provider 连接失败：${msg}` } });
        return;
      }
    }

    // 未指定 Provider 时调用 DeepSeek
    const dsClient = getClient();
    const result = await dsClient.chat({
      messages: [
        { role: 'user', content: message },
      ],
      maxTokens: 2048,
      temperature: 0.7,
    });

    // 返回结果
    res.json({
      success: true,
      data: {
        content: result.content,
        model: result.model,
        usage: result.usage,
      },
    });
  } catch (err: unknown) {
    const error = err as { code?: string; message?: string };
    const code = error.code ?? 'UNKNOWN_ERROR';

    // === 增强错误诊断（不泄露 API Key） ===
    console.error('[AI Test Error FULL]', {
      name: err instanceof Error ? err.name : 'unknown',
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
      code: error.code,
    });
    // === 诊断结束 ===

    // 脱敏：不泄露 API Key 或内部细节
    if (code === 'AUTH_ERROR') {
      res.status(401).json({
        success: false,
        error: { code: 'DEEPSEEK_AUTH_ERROR', message: 'API Key 无效或已过期' },
      });
      return;
    }
    if (code === 'RATE_LIMIT') {
      res.status(429).json({
        success: false,
        error: { code: 'DEEPSEEK_RATE_LIMIT', message: '请求过于频繁，请稍后重试' },
      });
      return;
    }

    console.error('[AI Test Error]', code, error.message);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: '服务器内部错误，请稍后重试' },
    });
  }
});

export default router;
