/**
 * src/api/ai.ts —— 客户端 AI 调用封装。
 *
 * 只调用自己的 Backend，不直连 DeepSeek / Qwen。
 * Key 只存在于 server/.env，客户端完全不接触。
 *
 * 安全解析：所有响应必须先验证是否为 JSON，禁止直接 JSON.parse HTML。
 */

import type { AIModelConfig } from '../features/aiConfig/modelConfig';
import { getDatabase } from '../database/db';
import { SettingsRepository } from '../database/repositories/SettingsRepository';
import { getLocalProviderById } from '../ai/providerStorage';
import { analyzeImageWithProvider, analyzeReviewWithProvider, generateQuestionWithProvider, testProviderConnection } from '../ai/localAiClient';
import { parseProviderJson } from '../ai/parseJson';

/** 安全解析响应：非 JSON（如 HTML 错误页）时返回 null，不抛异常。 */
async function safeParseJson(response: Response): Promise<unknown | null> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
}

// ── 测试接口 ──────────────────────────────────────────────

export interface AiTestResult {
  success: boolean;
  data?: {
    content: string;
    model: string;
    usage: {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
    };
  };
  error?: { code: string; message: string };
}

export async function testAiConnection(message: string, providerId?: string): Promise<AiTestResult> {
  try {
    const provider = providerId ? await getLocalProviderById(providerId) : await getActiveProvider();
    if (!provider) {
      return { success: false, error: { code: 'NO_PROVIDER', message: '请先配置并选择 AI Provider' } };
    }
    const result = await testProviderConnection(provider, message);
    if (!result.success) {
      return { success: false, error: { code: 'LOCAL_AI_ERROR', message: result.error ?? 'AI 调用失败' } };
    }
    return {
      success: true,
      data: {
        content: message,
        model: result.model ?? provider.models[0] ?? '',
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '网络连接失败';
    return { success: false, error: { code: 'NETWORK_ERROR', message: `无法连接到 AI Provider: ${msg}` } };
  }
}

// ── 分析接口 ──────────────────────────────────────────────

export interface AnalyzeResult {
  success: boolean;
  data?: {
    visionResult?: {
      questionText: string;
      options: Array<{ label: string; text: string }>;
      studentAnswer: string | null;
      studentWork: string | null;
      correctAnswer: string | null;
      questionType: string;
      formulaText: string | null;
      visualElements: string[];
      confidence: number;
      /** 多题模式：完整题目列表（可选，与后端 VisionOutput.questions 对齐）。 */
      questions?: Array<{
        questionNo?: number;
        questionText: string;
        options: Array<{ label: string; text: string }>;
        studentAnswer: string | null;
      }>;
      /** 多题模式：编号答案列表（可选，与后端 VisionOutput.studentAnswers 对齐）。 */
      studentAnswers?: Array<{ questionNo: number; answer: string }>;
      /** 识别质量警告（可选，与后端 VisionOutput.recognitionWarnings 对齐）。 */
      recognitionWarnings?: string[];
      /** Phase 7.4 新增（可选）：学生答案置信度/来源/人工复核标记。 */
      studentAnswerConfidence?: number;
      answerSource?: 'handwriting' | 'printed_choice' | 'unknown';
      needsHumanReview?: boolean;
    };
    visionModel?: string;
    /** Phase 7.5：Vision 识别质量评分（与后端 visionQuality.ts 对齐）。 */
    visionQuality?: {
      score: number;
      level: 'good' | 'warning' | 'poor';
      reasons: string[];
    };
    /** Phase 7.9：Vision 双 Provider 共识信息（与后端 analyze.ts 返回对齐）。 */
    visionConsensus?: {
      agreementScore: number;
      needsHumanReview: boolean;
      providers: string[];
    };
    /** Phase 7.10：DeepSeek 分析前输入保护警告（可选，与后端返回对齐）。 */
    analysisWarnings?: string[];
    analysisResult?: {
      knowledgePoints: string[];
      errorReason: string;
      difficulty: number;
      analysis: string;
      /** Phase 6.1 新增（可选，与后端 AnalysisOutput 对齐）。 */
      structuredKnowledgePoints?: Array<{
        name: string;
        category?: string;
        confidence?: number;
      }>;
      errorPatterns?: string[];
      learningSummary?: string;
      /** Phase 6.2 新增（可选，多学科支持）。 */
      subject?: string;
      questionType?: string;
      /** Phase 7.3.1 新增（可选）：标准答案（重新推导）。 */
      correctAnswer?: string;
      /** Phase 8.2 新增（可选，增强分析质量）。 */
      summary?: string;
      solution?: string;
      avoidMethod?: string;
      nextTraining?: string;
      /** Phase 8.1 新增（可选）：错误证据。 */
      errorEvidence?: Array<{ location: string; reason: string; evidence: string }>;
    };
    analysisModel?: string;
    usage?: {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
    };
  };
  error?: { code: string; message: string };
}

/** 调用后端 AI 分析接口（Vision + DeepSeek）。 */
export async function analyzeQuestion(
  imageBase64: string,
  _subjectName: string,
  _imageConfig?: AIModelConfig | null,
  providerId?: string,
): Promise<AnalyzeResult> {
  try {
    const provider = providerId ? await getLocalProviderById(providerId) : await getActiveProvider();
    if (!provider) {
      return { success: false, error: { code: 'NO_PROVIDER', message: '请先配置并选择 AI Provider' } };
    }
    const local = await analyzeImageWithProvider(provider, imageBase64, 'image/jpeg');
    if (!local.success || !local.content) {
      return { success: false, error: { code: 'LOCAL_AI_ERROR', message: local.error ?? 'AI 调用失败' } };
    }
    let visionResult: Record<string, unknown>;
    try {
      visionResult = parseProviderJson(local.content) as Record<string, unknown>;
    } catch {
      return { success: false, error: { code: 'INVALID_RESPONSE', message: 'AI Provider 返回结果无法解析' } };
    }
    return {
      success: true,
      data: {
        visionResult: visionResult as never,
        visionModel: local.model,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '网络连接失败';
    return { success: false, error: { code: 'NETWORK_ERROR', message: `无法连接到 AI Provider: ${msg}` } };
  }
}

// ── Phase 7.11：人工确认后重新分析（不重跑 Vision） ──────────

/** 调用人工确认后的分析接口（reviewedVisionResult → DeepSeek）。 */
export async function analyzeReview(
  reviewedVisionResult: Record<string, unknown>,
  subjectName: string,
): Promise<AnalyzeResult> {
  try {
    const provider = await getActiveProvider();
    if (!provider) {
      return { success: false, error: { code: 'NO_PROVIDER', message: '请先配置并选择 AI Provider' } };
    }
    const local = await analyzeReviewWithProvider(provider, reviewedVisionResult, subjectName);
    if (!local.success || !local.content) {
      return { success: false, error: { code: 'LOCAL_AI_ERROR', message: local.error ?? 'AI 调用失败' } };
    }
    let analysisResult: Record<string, unknown>;
    try {
      analysisResult = parseProviderJson(local.content) as Record<string, unknown>;
    } catch (err) {
      console.log('[AnalysisParseError]', JSON.stringify({
        contentLength: local.content?.length ?? 0,
        preview: local.content?.slice(0, 300),
        reason: err instanceof Error ? err.message : String(err),
      }));
      return { success: false, error: { code: 'INVALID_RESPONSE', message: `Analysis 解析失败：${err instanceof Error ? err.message : 'AI Provider 返回结果无法解析'}` } };
    }
    console.log('[AnalysisAI] difficulty debug', JSON.stringify({
      hasDifficulty: analysisResult.difficulty !== undefined || analysisResult.difficultyScore !== undefined || analysisResult.difficulty_level !== undefined,
      difficultyValue: analysisResult.difficulty ?? analysisResult.difficultyScore ?? analysisResult.difficulty_level ?? null,
      responseKeys: Object.keys(analysisResult),
    }));
    return {
      success: true,
      data: {
        visionResult: reviewedVisionResult as never,
        analysisResult: analysisResult as never,
        analysisModel: provider.models[0],
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '网络连接失败';
    return { success: false, error: { code: 'NETWORK_ERROR', message: `无法连接到 AI Provider: ${msg}` } };
  }
}

// ── Phase 7.3：AI 类似题生成 ──────────────────────────────

export interface GeneratedQuestion {
  id: string;
  subjectId: string;
  knowledgePoint: string;
  questionType: string;
  questionText: string;
  options: Array<{ label: string; text: string }> | null;
  answer: string;
  explanation: string;
  difficulty: number;
}

export interface GenerateQuestionApiResult {
  success: boolean;
  data?: { question?: GeneratedQuestion };
  error?: { code: string; message: string };
}

/** 调用后端 AI 类似题生成接口。 */
export async function generateQuestion(input: {
  subjectId: string;
  knowledgePoint: string;
  difficulty?: number;
  sourceQuestion?: string;
  errorReason?: string;
}): Promise<GenerateQuestionApiResult> {
  try {
    const provider = await getActiveProvider();
    if (!provider) {
      return { success: false, error: { code: 'NO_PROVIDER', message: '请先配置并选择 AI Provider' } };
    }
    const local = await generateQuestionWithProvider(provider, input);
    if (!local.success || !local.content) {
      return { success: false, error: { code: 'LOCAL_AI_ERROR', message: local.error ?? 'AI 调用失败' } };
    }
    let question: GeneratedQuestion;
    try {
      question = parseProviderJson(local.content) as GeneratedQuestion;
    } catch {
      return { success: false, error: { code: 'INVALID_RESPONSE', message: 'AI Provider 返回结果无法解析' } };
    }
    return { success: true, data: { question } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '网络连接失败';
    return { success: false, error: { code: 'NETWORK_ERROR', message: `无法连接到 AI Provider: ${msg}` } };
  }
}

async function getActiveProvider() {
  const db = await getDatabase();
  const repo = new SettingsRepository(db);
  const providerId = await repo.get('ai_selected_provider_id');
  if (!providerId) return null;
  return getLocalProviderById(providerId);
}