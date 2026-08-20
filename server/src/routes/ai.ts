/**
 * server/src/routes/ai.ts —— AI 测试路由。
 *
 * POST /api/ai/test
 *
 * 最小闭环验证：客户端 → 后端 → DeepSeek → 后端 → 客户端。
 */

import { Router, type Request, type Response } from 'express';
import { DeepSeekClient } from '../deepseek/client';

const router = Router();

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

    // 调用 DeepSeek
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
