/**
 * server/src/routes/review.ts —— 人工确认后重新分析路由（Phase 7.11）。
 *
 * POST /api/ai/analyze/review
 *   输入：{ reviewedVisionResult, subjectName }
 *   作用：直接用人工确认后的 Vision 结果执行 DeepSeek 分析。
 *   禁止：重新调用 Vision（用户已人工确认，避免重复消耗模型额度）。
 *
 * API Key 只在 server 端；客户端只传确认后的结构化结果。
 */

import { Router, type Request, type Response } from 'express';
import { DeepSeekClient } from '../deepseek/client';
import { analyzeFromVisionOutput } from '../deepseek/analysis';
import { validateVisionOutput } from '../vision/types';
import { validateAnalysisInput } from '../vision/analysisInputValidation';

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

/** POST /api/ai/analyze/review */
router.post('/ai/analyze/review', async (req: Request, res: Response) => {
  try {
    const { reviewedVisionResult, subjectName } = req.body;

    if (!reviewedVisionResult || typeof reviewedVisionResult !== 'object') {
      res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'reviewedVisionResult 不能为空' } });
      return;
    }
    if (typeof subjectName !== 'string' || subjectName.trim().length === 0) {
      res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: '科目名称不能为空' } });
      return;
    }

    // 校验人工确认后的 Vision 结果结构
    const validation = validateVisionOutput(reviewedVisionResult);
    if (!validation.valid) {
      res.status(422).json({ success: false, error: { code: 'INVALID_VISION_RESULT', message: `人工确认结果无效: ${validation.error}` } });
      return;
    }

    const reviewedOutput = validation.output;
    reviewedOutput.needsHumanReview = false; // 用户已确认，清除标记

    // 分析前保护（不阻断，仅警告）
    const inputValidation = validateAnalysisInput(reviewedOutput);

    const client = getDeepseekClient();
    const analysisResult = await analyzeFromVisionOutput(client, {
      visionOutput: reviewedOutput,
      subjectName: subjectName.trim(),
    });

    res.json({
      success: true,
      data: {
        visionResult: reviewedOutput,
        visionModel: 'reviewed',
        analysisResult: analysisResult.output,
        analysisModel: analysisResult.model,
        usage: analysisResult.usage,
        analysisWarnings: [
          ...inputValidation.warnings,
          ...(analysisResult.warnings ?? []),
        ],
      },
    });
  } catch (err: unknown) {
    const error = err as { code?: string; message?: string };
    const code = error.code ?? 'UNKNOWN_ERROR';
    const msg = error.message ?? '未知错误';

    if (msg.includes('INVALID_AI_RESPONSE')) {
      res.status(422).json({ success: false, error: { code: 'INVALID_AI_RESPONSE', message: 'AI 分析结果无效' } });
      return;
    }
    if (msg.includes('TIMEOUT')) {
      res.status(504).json({ success: false, error: { code: 'AI_TIMEOUT', message: 'AI 分析超时' } });
      return;
    }
    if (code === 'AUTH_ERROR') {
      res.status(401).json({ success: false, error: { code: 'AI_AUTH_ERROR', message: 'AI 服务认证失败' } });
      return;
    }
    if (code === 'RATE_LIMIT') {
      res.status(429).json({ success: false, error: { code: 'AI_RATE_LIMIT', message: 'AI 服务请求过于频繁' } });
      return;
    }

    console.error('[Review Error]', code, msg);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: '服务器内部错误' } });
  }
});

export default router;
