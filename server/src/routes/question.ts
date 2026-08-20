/**
 * server/src/routes/question.ts —— AI 类似题生成路由（Phase 7.3）。
 *
 * POST /api/ai/question
 *   输入：{ subjectId, knowledgePoint, difficulty?, sourceQuestion?, errorReason? }
 *   输出：{ success, data: { question } } 或 { success: false, error }
 *
 * API Key 只在 server 端；客户端经此路由调用 DeepSeek 生成题目。
 */

import { Router, type Request, type Response } from 'express';
import { DeepSeekClient } from '../deepseek/client';
import { generateSimilarQuestionFromClient } from '../deepseek/questionGenerator';

const router = Router();

let deepseekClient: DeepSeekClient | null = null;

function getDeepseekClient(): DeepSeekClient {
  if (!deepseekClient) {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) throw new Error('DEEPSEEK_API_KEY is not configured');
    deepseekClient = new DeepSeekClient({ apiKey });
  }
  return deepseekClient;
}

/** POST /api/ai/question */
router.post('/ai/question', async (req: Request, res: Response) => {
  try {
    const { subjectId, knowledgePoint, difficulty, sourceQuestion, errorReason } = req.body;

    if (typeof subjectId !== 'string' || subjectId.trim().length === 0) {
      res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'subjectId 不能为空' } });
      return;
    }
    if (typeof knowledgePoint !== 'string' || knowledgePoint.trim().length === 0) {
      res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'knowledgePoint 不能为空' } });
      return;
    }

    const client = getDeepseekClient();
    const question = await generateSimilarQuestionFromClient(client, {
      subjectId: subjectId.trim(),
      knowledgePoint: knowledgePoint.trim(),
      difficulty: typeof difficulty === 'number' ? difficulty : undefined,
      sourceQuestion: typeof sourceQuestion === 'string' ? sourceQuestion : undefined,
      errorReason: typeof errorReason === 'string' ? errorReason : undefined,
    });

    res.json({ success: true, data: { question } });
  } catch (err: unknown) {
    const error = err as { message?: string };
    const msg = error.message ?? '未知错误';

    if (msg.includes('INVALID_AI_RESPONSE')) {
      res.status(422).json({ success: false, error: { code: 'INVALID_AI_RESPONSE', message: 'AI 生成题目结果无效' } });
      return;
    }
    if (msg.includes('TIMEOUT')) {
      res.status(504).json({ success: false, error: { code: 'AI_TIMEOUT', message: 'AI 生成题目超时' } });
      return;
    }
    if (msg.includes('RATE_LIMIT')) {
      res.status(429).json({ success: false, error: { code: 'AI_RATE_LIMIT', message: 'AI 服务请求过于频繁' } });
      return;
    }
    if (msg.includes('AUTH_ERROR')) {
      res.status(401).json({ success: false, error: { code: 'AI_AUTH_ERROR', message: 'AI 服务认证失败' } });
      return;
    }

    console.error('[Question Error]', msg);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: '服务器内部错误' } });
  }
});

export default router;
