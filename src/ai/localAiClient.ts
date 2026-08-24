/**
 * src/ai/localAiClient.ts
 * 本地 AI Provider 调用入口（无服务器代理）。
 */

import { createAIProviderClient } from './providers/factory';
import type { ModelInfo, ProviderConfig } from './providers/types';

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
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
    if (!res.ok) {
      const msg = data.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) return { success: false, error: 'API Key 无效或没有权限' };
      return { success: false, error: `HTTP ${res.status}: ${msg}` };
    }
    const content = data.choices?.[0]?.message?.content;
    if (!content) return { success: false, error: 'AI Provider 返回空结果' };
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
  const client = createAIProviderClient(config);
  const prompt = `请根据以下用户错题生成一道变式题：同知识点、同题型、难度接近、不改变考查方向，不允许生成无关题目。返回 JSON：{"subjectId":"${input.subjectId}","knowledgePoint":"${input.knowledgePoint}","questionType":"${input.questionType ?? 'choice'}","questionText":"...","options":[{"label":"A","text":"..."}],"answer":"...","explanation":"...","difficulty":${input.difficulty ?? 3}}\n原错题题干：${input.sourceQuestion ?? ''}\n原错题知识点：${input.knowledgePoint ?? ''}\n原错题错误原因：${input.errorReason ?? ''}`;
  const model = config.models[0];
  if (!model) return { success: false, error: '当前 Provider 没有可用模型' };
  try {
    const res = await fetchWithTimeout(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: 2048 }),
    }, 60000);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
    if (!res.ok) {
      const msg = data.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) return { success: false, error: 'API Key 无效或没有权限' };
      return { success: false, error: `HTTP ${res.status}: ${msg}` };
    }
    const content = data.choices?.[0]?.message?.content;
    if (!content) return { success: false, error: 'AI Provider 返回空结果' };
    return { success: true, content };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { success: false, error: 'AI 请求超时，请检查网络或稍后重试' };
    }
    return { success: false, error: '网络连接失败，请检查 Base URL / 网络' };
  }
}
