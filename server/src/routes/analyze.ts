/**
 * server/src/routes/analyze.ts —— 错题分析路由（Vision + DeepSeek）。
 *
 * POST /api/ai/analyze
 *
 * Phase 4.2 闭环：
 *   客户端发送图片 base64 → Vision Model A（Qwen）→ VisionOutput
 *   → DeepSeek Model B → AnalysisOutput
 *   → 返回完整结果（客户端负责写入 SQLite）。
 *
 * Debug 模式：每个请求带 requestId，输出 [REQUEST xxx] 阶段日志，便于追踪失败点。
 */

import { Router, type Request, type Response as ExpressResponse } from 'express';
import { randomUUID } from 'node:crypto';
import { DeepSeekClient } from '../deepseek/client';
import { analyzeFromVisionOutput } from '../deepseek/analysis';
import { createPrimaryVisionProvider, createSecondaryVisionProvider } from '../vision/VisionProviderFactory';
import { normalizeVisionOutput } from '../vision/normalize';
import { calculateVisionQuality, isVisionQualityAcceptable } from '../vision/visionQuality';
import { detectMathSubjectiveStructure } from '../vision/mathRecognition';
import { runVisionConsensus } from '../vision/consensus/visionConsensus';
import { validateAnalysisInput } from '../vision/analysisInputValidation';
import { logVisionRecognition } from '../vision/visionLogger';
import { VISION_PROMPT } from '../vision/QwenVisionProvider';
import { validateVisionOutput } from '../vision/types';
import { decryptApiKey, readProviders } from './aiProviders';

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

export async function analyzeWithUserProvider(
  providerId: string,
  imageBase64: string,
  mimeType: string,
): Promise<{ output: import('../vision/types').VisionOutput; model: string; latencyMs: number }> {
  const provider = readProviders().find((p) => p.id === providerId);
  if (!provider) throw new Error('Provider不存在');
  const model = provider.models[0];
  if (!model) throw new Error('当前 Provider 没有可用模型');
  const rawKey = decryptApiKey(provider.encryptedApiKey);

  const body = {
    model,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: VISION_PROMPT },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
        ],
      },
    ],
    max_tokens: 2048,
    temperature: 0,
  };

  const start = Date.now();
  let upstream: Response;
  try {
    upstream = await fetch(`${provider.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rawKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('当前 Provider 连接失败或超时');
  }

  if (!upstream.ok) {
    throw new Error(`当前模型不支持图片识别或上游返回 HTTP ${upstream.status}`);
  }

  const data = (await upstream.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    model?: string;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('当前模型返回空结果');

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('当前模型返回结果无法解析，请确认模型支持 Vision');
  }

  const validation = validateVisionOutput(parsed);
  if (!validation.valid) {
    throw new Error(`当前模型返回格式错误：${validation.error}`);
  }

  return {
    output: validation.output,
    model: data.model ?? model,
    latencyMs: Date.now() - start,
  };
}

/** POST /api/ai/analyze */
router.post('/ai/analyze', async (req: Request, res: ExpressResponse) => {
  const requestId = randomUUID().slice(0, 8);
  const log = (stage: string, detail = '') =>
    console.log(`[REQUEST ${requestId}] ${stage}${detail ? ` ${detail}` : ''}`);

  try {
    log('received');
    const { imageBase64, subjectName, providerId } = req.body;
    log('body', `imageBase64_len=${imageBase64?.length ?? 0} subjectName=${subjectName}`);

    // 参数校验
    if (typeof imageBase64 !== 'string' || imageBase64.length === 0) {
      log('FAILED', 'stage=validate empty image');
      res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: '图片数据不能为空' } });
      return;
    }
    if (typeof subjectName !== 'string' || subjectName.trim().length === 0) {
      log('FAILED', 'stage=validate empty subject');
      res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: '科目名称不能为空' } });
      return;
    }

    // ── Step 1: Vision（使用用户当前激活 Provider，禁止隐藏 fallback）──
    if (!providerId || typeof providerId !== 'string') {
      log('FAILED', 'stage=no provider selected');
      res.status(400).json({ success: false, error: { code: 'NO_PROVIDER', message: '未选择 AI Provider，无法分析' } });
      return;
    }

    log('vision_start', `providerId=${providerId}`);
    let visionResult: { output: import('../vision/types').VisionOutput; model: string; latencyMs: number };
    try {
      visionResult = await analyzeWithUserProvider(providerId, imageBase64, 'image/jpeg');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '当前 Provider 调用失败';
      log('FAILED', `stage=user provider vision ${msg}`);
      res.json({ success: false, error: { code: 'VISION_PROVIDER_FAILED', message: msg } });
      return;
    }
    log('vision_success', `provider=${providerId} model=${visionResult.model}`);

    const consensus = {
      agreementScore: 1,
      needsHumanReview: false,
      providers: [{ provider: visionResult.model }],
      finalResult: visionResult.output,
      reason: [] as string[],
    };

    // Phase 5.2.1：后端安全兜底 —— 答案来源优先级 studentAnswers > studentWork 解析 > studentAnswer；
    // 多题答案非空时清空顶层 studentAnswer，禁止"学生答案B覆盖10题"。
    const normalizedOutput = normalizeVisionOutput(visionResult.output);
    if (Array.isArray(normalizedOutput.studentAnswers) && normalizedOutput.studentAnswers.length > 0) {
      log('normalize', `studentAnswers=${normalizedOutput.studentAnswers.length} studentAnswer=${normalizedOutput.studentAnswer}`);
    }

    // ── Phase 7.5：Vision 质量检查（不阻断，低质量标记 needsHumanReview）──
    const quality = calculateVisionQuality(normalizedOutput);
    log('quality', `score=${quality.score.toFixed(2)} level=${quality.level}`);

    // === 诊断日志：Vision 输出结构（仅诊断，不改逻辑；questionText≤500 字符，options≤10 项） ===
    console.log('[VISION_DEBUG] questionText_length=', normalizedOutput.questionText?.length ?? 0);
    console.log('[VISION_DEBUG] questionText=', (normalizedOutput.questionText ?? '').slice(0, 500));
    console.log('[VISION_DEBUG] options_count=', normalizedOutput.options?.length ?? 0);
    console.log('[VISION_DEBUG] options=', JSON.stringify((normalizedOutput.options ?? []).slice(0, 10)));
    console.log('[VISION_DEBUG] studentAnswer=', normalizedOutput.studentAnswer);
    console.log('[VISION_DEBUG] studentAnswers=', JSON.stringify(normalizedOutput.studentAnswers ?? []));
    console.log('[VISION_DEBUG] questionType=', normalizedOutput.questionType);
    console.log('[VISION_DEBUG] confidence=', normalizedOutput.confidence);
    console.log('[VISION_DEBUG] studentAnswerConfidence=', normalizedOutput.studentAnswerConfidence);
    console.log('[VISION_DEBUG] questionTypeConfidence=', normalizedOutput.questionTypeConfidence);
    console.log('[VISION_DEBUG] questions_count=', normalizedOutput.questions?.length ?? 0);
    console.log('[VISION_DEBUG] agreement=', consensus.agreementScore);
    console.log('[VISION_DEBUG] consensus=', JSON.stringify(consensus.providers.map((p) => p.provider)));
    console.log('[VISION_DEBUG] quality_score=', quality.score);
    console.log('[VISION_DEBUG] quality_level=', quality.level);
    console.log('[VISION_DEBUG] needsHumanReview=', normalizedOutput.needsHumanReview === true);
    // === 诊断结束 ===

    if (!isVisionQualityAcceptable(quality)) {
      log('quality', 'low_score → needsHumanReview=true');
      normalizedOutput.needsHumanReview = true;
      normalizedOutput.recognitionWarnings = [
        ...(normalizedOutput.recognitionWarnings ?? []),
        '识别质量较低，建议人工确认识别结果',
      ];
    }

    // ── Phase 7.7：数学大题防误判保护（choice + 主观题特征 → 标记人工确认，不阻断、不改题型）──
    const mathDetection = detectMathSubjectiveStructure({
      subject: normalizedOutput.subject,
      questionText: normalizedOutput.questionText,
      visualElements: normalizedOutput.visualElements,
    });
    if (mathDetection.isLikelySubjective && normalizedOutput.questionType === 'choice') {
      log('math_protect', `reason=${mathDetection.reason}`);
      normalizedOutput.needsHumanReview = true;
      normalizedOutput.isSubjective = true;
      normalizedOutput.recognitionWarnings = [
        ...(normalizedOutput.recognitionWarnings ?? []),
        '检测到数学主观题结构，疑似误识别为选择题，请人工确认',
      ];
    }

    // ── Phase 7.10：DeepSeek 分析前保护（不阻断，标记警告）──
    const inputValidation = validateAnalysisInput(normalizedOutput);
    if (inputValidation.warnings.length > 0) {
      log('analysis_warn', inputValidation.warnings.join('; '));
    }

    // ── Phase 7.10：Vision 统计日志（脱敏）──
    logVisionRecognition({
      provider: visionResult.model,
      questionType: normalizedOutput.questionType,
      confidence: normalizedOutput.confidence ?? 0,
      needsHumanReview: normalizedOutput.needsHumanReview === true,
      consensusUsed: consensus.providers.length > 1,
      autoCorrectionUsed: consensus.reason.some((r) => r.includes('修正') || r.includes('自动') || r.includes('纠错')),
    });

    // ── Step 2: DeepSeek Model B ──
    log('deepseek_start');
    const dsClient = getDeepseekClient();
    const analysisResult = await analyzeFromVisionOutput(dsClient, {
      visionOutput: normalizedOutput,
      subjectName: subjectName.trim(),
    });
    log('deepseek_success');

    // ── 返回完整结果（含质量信息）──
    log('done');
    res.json({
      success: true,
      data: {
        visionResult: normalizedOutput,
        visionModel: visionResult.model,
        analysisResult: analysisResult.output,
        analysisModel: analysisResult.model,
        usage: analysisResult.usage,
        visionQuality: quality,
        visionConsensus: {
          agreementScore: consensus.agreementScore,
          needsHumanReview: consensus.needsHumanReview,
          providers: consensus.providers.map((p) => p.provider),
        },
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

    log('FAILED', `stage=${code} msg=${msg}`);
    console.error(`[REQUEST ${requestId}] ERROR stack:`, err instanceof Error ? err.stack : String(err));

    // Vision 错误映射
    if (msg.includes('TIMEOUT')) {
      res.status(504).json({ success: false, error: { code: 'VISION_TIMEOUT', message: '图片识别超时' } });
      return;
    }
    if (msg.includes('AUTH_ERROR') || msg.includes('API Key')) {
      res.status(401).json({ success: false, error: { code: 'VISION_AUTH_ERROR', message: '视觉服务认证失败' } });
      return;
    }
    if (msg.includes('RATE_LIMIT') || msg.includes('限额')) {
      res.status(429).json({ success: false, error: { code: 'VISION_RATE_LIMIT', message: '视觉服务请求过于频繁' } });
      return;
    }
    if (msg.includes('MODEL_NOT_FOUND') || msg.includes('404')) {
      res.status(404).json({ success: false, error: { code: 'VISION_MODEL_NOT_FOUND', message: '视觉模型不可用' } });
      return;
    }
    if (msg.includes('FORBIDDEN') || msg.includes('403')) {
      res.status(403).json({ success: false, error: { code: 'VISION_FORBIDDEN', message: '视觉服务权限不足' } });
      return;
    }
    if (msg.includes('BAD_REQUEST') || msg.includes('400')) {
      res.status(400).json({ success: false, error: { code: 'VISION_BAD_REQUEST', message: '图片请求参数无效' } });
      return;
    }
    if (msg.includes('INVALID_JSON') || msg.includes('INVALID_RESPONSE')) {
      res.status(422).json({ success: false, error: { code: 'VISION_INVALID', message: '图片识别结果无效' } });
      return;
    }

    // DeepSeek 错误映射
    if (code === 'AUTH_ERROR') {
      res.status(401).json({ success: false, error: { code: 'AI_AUTH_ERROR', message: 'AI 服务认证失败' } });
      return;
    }
    if (code === 'RATE_LIMIT') {
      res.status(429).json({ success: false, error: { code: 'AI_RATE_LIMIT', message: 'AI 服务请求过于频繁' } });
      return;
    }
    if (code === 'TIMEOUT') {
      res.status(504).json({ success: false, error: { code: 'AI_TIMEOUT', message: 'AI 服务响应超时' } });
      return;
    }
    if (msg.startsWith('INVALID_AI_RESPONSE')) {
      res.status(422).json({ success: false, error: { code: 'INVALID_AI_RESPONSE', message: 'AI 分析结果无效' } });
      return;
    }

    console.error('[Analyze Error]', code, msg);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: '服务器内部错误' } });
  }
});

export default router;