/**
 * src/ai/localAiClient.ts
 * 本地 AI Provider 调用入口（无服务器代理）。
 */

import { createAIProviderClient } from './providers/factory';
import type { ModelInfo, ProviderConfig } from './providers/types';
import { parseProviderJson } from './parseJson';

export const LOCAL_VISION_PROMPT = `你是错题整理助手。请识别图片中的题目并只返回 JSON，不要 Markdown，不要额外说明。必须包含字段：questionText、options、studentAnswer、studentWork、correctAnswer、questionType、confidence。如果学生未作答，studentAnswer 返回 null。JSON 格式：{"questionText":"...","options":[],"studentAnswer":"...","studentWork":"...","correctAnswer":"...","questionType":"choice","confidence":0.9}`;

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchModelsFromProvider(baseUrl: string, apiKey: string): Promise<ModelInfo[]> {
  const client = createAIProviderClient({ id: 'temp', name: 'temp', baseUrl, apiKey, models: [] });
  return client.fetchModels();
}

export async function testProviderConnection(config: ProviderConfig, message: string) {
  const client = createAIProviderClient(config);
  return client.testConnection(message);
}

export async function diagnoseProviderConnection(config: ProviderConfig) {
  const result = await testProviderConnection(config, '请返回一个简短的测试结果');
  if (result.success) {
    return {
      success: true,
      category: 'ok',
      provider: config.name,
      model: result.model ?? config.models[0] ?? '',
      message: '连接成功',
    };
  }

  const err = result.error ?? '';
  const lower = err.toLowerCase();
  if (/401|403|api key|authentication|invalid key|unauthorized/i.test(lower)) {
    return { success: false, category: 'api_key', provider: config.name, model: config.models[0] ?? '', message: 'API Key 错误或没有权限' };
  }
  if (/balance|payment|overdue|quota|access denied|账户|余额|欠费/i.test(lower)) {
    return { success: false, category: 'balance_permission', provider: config.name, model: config.models[0] ?? '', message: '账户余额/权限问题，请检查账号状态' };
  }
  if (/model not found|model_not_found|does not exist|invalid model|模型不存在|model.*not.*exist/i.test(lower)) {
    return { success: false, category: 'model_not_found', provider: config.name, model: config.models[0] ?? '', message: '模型不存在，请检查模型名称' };
  }
  return { success: false, category: 'network', provider: config.name, model: config.models[0] ?? '', message: '网络连接失败，请检查 Base URL / 网络' };
}

export async function analyzeImageWithProvider(
  config: ProviderConfig,
  imageBase64: string,
  mimeType: string,
  prompt: string = LOCAL_VISION_PROMPT,
) {
  const client = createAIProviderClient(config);
  return client.analyzeImage(imageBase64, mimeType, prompt);
}

export async function analyzeReviewWithProvider(
  config: ProviderConfig,
  reviewedVisionResult: Record<string, unknown>,
  subjectName: string,
) {
  const client = createAIProviderClient(config);
  const prompt = `请根据以下人工确认后的错题识别结果进行 AI 分析，返回 JSON：\n${JSON.stringify(reviewedVisionResult)}\n科目：${subjectName}`;
  const model = config.models[0];
  if (!model) return { success: false, error: '当前 Provider 没有可用模型' };
  try {
    const res = await fetchWithTimeout(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: 2048 }),
    }, 60000);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string; text?: string; output_text?: string } }>;
      error?: { message?: string };
      output?: string;
      model?: string;
    };
    if (!res.ok) {
      const msg = data.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) return { success: false, error: 'API Key 无效或没有权限' };
      return { success: false, error: `HTTP ${res.status}: ${msg}` };
    }
    if (!Array.isArray(data.choices) || data.choices.length === 0) {
      return { success: false, error: 'AI模型未返回 choices，请检查中转站响应' };
    }
    const message = data.choices[0]?.message;
    const content = message?.content || message?.reasoning_content || message?.text || message?.output_text || data.output;
    if (!content) {
      return { success: false, error: 'AI模型未返回生成内容，请检查模型能力或中转站响应' };
    }
    return { success: true, content };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { success: false, error: 'AI 请求超时，请检查网络或稍后重试' };
    }
    return { success: false, error: '网络连接失败，请检查 Base URL / 网络' };
  }
}

export async function generateQuestionWithProvider(
  config: ProviderConfig,
  input: {
    subjectId: string;
    knowledgePoint: string;
    difficulty?: number;
    sourceQuestion?: string;
    errorReason?: string;
    questionType?: string;
  },
) {
  const model = config.models[0];
  if (!model) return { success: false, error: '当前 Provider 没有可用模型' };

  const systemPrompt = `你是数学题目生成器。用户会提供一道错题，你必须只输出一个 JSON 对象，禁止任何解释、解题过程、Markdown、代码块或前后文字。JSON 必须包含：questionText、questionType、options、answer、analysis。所有字段值必须是字符串或数组。数学公式必须作为 JSON 字符串，例如 "questionText":"求数列a_n的通项公式"。示例：{"questionText":"...","questionType":"choice","options":[{"label":"A","text":"..."}],"answer":"...","analysis":"..."}`;

  const userPrompt = `请根据以下用户错题生成一道变式题：同知识点、同题型、难度接近、不改变考查方向，不允许生成无关题目。只能返回 JSON，禁止 Markdown、解释文字、多余字段。JSON 必须包含：questionText、questionType、options、answer、analysis。示例：{"subjectId":"${input.subjectId}","knowledgePoint":"${input.knowledgePoint}","questionType":"${input.questionType ?? 'choice'}","questionText":"...","options":[{"label":"A","text":"..."}],"answer":"...","analysis":"...","difficulty":${input.difficulty ?? 3}}\n原错题题干：${input.sourceQuestion ?? ''}\n原错题知识点：${input.knowledgePoint ?? ''}\n原错题错误原因：${input.errorReason ?? ''}`;

  const requestChat = async (messages: Array<{ role: 'system' | 'user'; content: string }>) => {
    const res = await fetchWithTimeout(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 2048,
        temperature: 0.4,
        response_format: { type: 'json_object' },
      }),
    }, 60000);
    console.log('[ExamAI] request model', JSON.stringify({ model }));
    console.log('[ExamAI] response_format sent', JSON.stringify({ type: 'json_object' }));
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string; text?: string; output_text?: string } }>;
      error?: { message?: string };
      output?: string;
      model?: string;
    };
    if (!res.ok) {
      const msg = data.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) return { success: false, error: 'API Key 无效或没有权限' };
      return { success: false, error: `HTTP ${res.status}: ${msg}` };
    }
    if (!Array.isArray(data.choices) || data.choices.length === 0) {
      return { success: false, error: 'AI模型未返回 choices，请检查中转站响应' };
    }
    const message = data.choices[0]?.message;
    const content = message?.content || message?.reasoning_content || message?.text || message?.output_text || data.output;
    if (!content) {
      return { success: false, error: 'AI模型未返回生成内容，请检查模型能力或中转站响应' };
    }
    const safePreview = content.slice(0, 100).replace(/(questionText|question|title|answer|solution|correctAnswer)["']?\s*[:=]\s*["'][^"']*/gi, '$1: "<hidden>"');
    console.log('[ExamAI] response', JSON.stringify({
      model: data.model ?? model,
      keys: Object.keys(data),
      contentLength: content.length,
      preview: safePreview,
      hasFence: content.includes('```'),
      startsWithBrace: /^\s*[\[{]/.test(content),
      hasBrace: content.includes('{'),
    }));
    return { success: true as const, content };
  };

  try {
    const first = await requestChat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);
    if (!first.success) return first;

    // 第一次返回必须可解析为 JSON；否则重试一次
    try {
      parseProviderJson(first.content!);
      return first;
    } catch {
      const retry = await requestChat([
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
        { role: 'user', content: '你刚才没有按照要求返回 JSON。请重新输出，只允许 JSON，不要解释文字或 Markdown。' },
      ]);
      if (!retry.success) return retry;
      try {
        parseProviderJson(retry.content!);
        return retry;
      } catch {
        return { success: false, error: 'AI 连续两次未返回合法 JSON，请检查模型或中转站配置' };
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { success: false, error: 'AI 请求超时，请检查网络或稍后重试' };
    }
    return { success: false, error: '网络连接失败，请检查 Base URL / 网络' };
  }
}
