/**
 * src/ai/localAiClient.ts
 * 本地 AI Provider 调用入口（无服务器代理）。
 */

import { createAIProviderClient } from './providers/factory';
import type { ModelInfo, ProviderConfig } from './providers/types';
import { parseProviderJson } from './parseJson';

export const LOCAL_VISION_PROMPT = `你是高中错题识别助手。只输出最终 JSON，不要思考/解释/Markdown。原样提取题目，禁止翻译、总结、改写。保留选项 A/B/C/D、数学公式、填空下划线。studentAnswer 必须严格来自图片中学生实际作答内容；如果图片中看不到学生作答，返回空字符串，禁止根据正确答案或题目推理猜测。correctAnswer 是题目本身的参考答案/标准答案，与 studentAnswer 必须独立。如果题目包含图示/地图/图表：questionText 只包含题干正文；diagramType 取 none/map/chart/table/diagram/image；diagramDescription 单独描述图示关键信息，禁止把 diagramDescription 复制进 questionText 或重复题干。普通无图题 diagramType=none, diagramDescription=""。JSON 字段：questionText、diagramType、diagramDescription、options、studentAnswer、studentWork、correctAnswer、questionType、subject、confidence、difficulty。字段缺失时填空字符串或空数组，不要失败。subject 无法判断返回"未知"。`;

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
  maxTokens?: number,
) {
  const client = createAIProviderClient(config);
  let result = await client.analyzeImage(imageBase64, mimeType, prompt, maxTokens);
  // 结构判断：无最终 content 才 retry，不依赖错误文案
  const strongerPrompt = `${prompt}\n\nReturn ONLY one valid JSON object matching the required schema. Do not provide reasoning, analysis, markdown, comments, or any other text outside the JSON object.`;
  const retries = 2;
  for (let i = 0; i < retries && !result.success && !result.content; i++) {
    result = await client.analyzeImage(imageBase64, mimeType, strongerPrompt, maxTokens);
  }
  return result;
}

export async function analyzeReviewWithProvider(
  config: ProviderConfig,
  reviewedVisionResult: Record<string, unknown>,
  subjectName: string,
) {
  const client = createAIProviderClient(config);
    const prompt = `请根据以下人工确认后的错题识别结果进行 AI 分析，返回 JSON。必须包含 difficulty（0-1 数字）、difficultyLabel（基础/中等/困难）和 hint（一句简短提示，不等同于完整答案；无法可靠生成时返回空字符串）。JSON：\n${JSON.stringify(reviewedVisionResult)}\n科目：${subjectName}`;
  const model = config.models[0];
  if (!model) return { success: false, error: '当前 Provider 没有可用模型' };
  const requestChat = async () => {
    console.log('[AnalysisAI] request', JSON.stringify({ model, response_format: 'none', max_tokens: 2048, promptLength: prompt.length }));
    const res = await fetchWithTimeout(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: 2048 }),
    }, 60000);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string; text?: string; output_text?: string }; finish_reason?: string }>;
      error?: { message?: string };
      output?: string;
      model?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const choice = data.choices?.[0];
    const message = choice?.message;
    const content = message?.content || message?.reasoning_content || message?.text || message?.output_text || data.output;
    console.log('[AnalysisAI] response', JSON.stringify({
      status: res.status,
      choicesLength: data.choices?.length ?? 0,
      contentLength: content?.length ?? 0,
      reasoningContentLength: message?.reasoning_content?.length ?? 0,
      finish_reason: choice?.finish_reason,
      usage: data.usage,
    }));
    if (!res.ok) {
      const msg = data.error?.message ?? `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) return { success: false, error: 'API Key 无效或没有权限' };
      return { success: false, error: `HTTP ${res.status}: ${msg}` };
    }
    if (!Array.isArray(data.choices) || data.choices.length === 0) {
      return { success: false, error: 'AI模型未返回 choices，请检查中转站响应' };
    }
    if (!content) {
      return { success: false, error: `AI模型未返回生成内容: finish_reason=${choice?.finish_reason ?? 'unknown'} usage=${JSON.stringify(data.usage ?? {})}` };
    }
    return { success: true as const, content };
  };
  try {
    console.log('[AnalysisAI] input', JSON.stringify({
      model,
      promptLength: prompt.length,
      inputLength: JSON.stringify(reviewedVisionResult).length,
      questionTextLength: typeof reviewedVisionResult.questionText === 'string' ? reviewedVisionResult.questionText.length : 0,
    }));
    const first = await requestChat();
    if (first.success) return first;

    // 空内容/异常时最多重试一次（同模型、同输入）
    const retry = await requestChat();
    if (retry.success) return retry;
    return { success: false, error: 'AI未返回有效分析结果，请重试' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { success: false, error: 'AI 请求超时，请检查网络或稍后重试' };
    }
    return { success: false, error: '网络连接失败，请检查 Base URL / 网络' };
  }
}

const TINY_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCABkAGQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9U6KKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP/2Q==';

function base64ByteLength(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

function base64Magic(b64: string): string {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const c = (ch: string) => alphabet.indexOf(ch);
  const i0 = c(clean[0]);
  const i1 = c(clean[1]);
  const i2 = clean[2] ? c(clean[2]) : 0;
  const i3 = clean[3] ? c(clean[3]) : 0;
  if (i0 < 0 || i1 < 0) return '';
  const b0 = (i0 << 2) | (i1 >> 4);
  const b1 = ((i1 & 15) << 4) | (i2 >> 2);
  const b2 = ((i2 & 3) << 6) | i3;
  return [b0, b1, b2].map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join('');
}

/** 临时 Vision 最小兼容性测试：不经过正式分析流程。 */
export async function testVisionMinimalWithProvider(
  config: ProviderConfig,
  imageBase64: string = TINY_JPEG_BASE64,
): Promise<{ success: boolean; status?: number; durationMs?: number; body?: string; error?: string }> {
  const model = config.models[0];
  const start = Date.now();
  try {
    const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    console.log('[VisionImageDebug]', JSON.stringify({ mime: 'image/jpeg', base64Length: imageBase64.length, byteLength: base64ByteLength(imageBase64), magic: base64Magic(imageBase64) }));
    console.log('[VisionMinimalTest] start', JSON.stringify({ model, endpoint, imageSizeBytes: imageBase64.length }));
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: '请描述这张图片' },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
            ],
          },
        ],
        max_tokens: 100,
      }),
    }, 60000);
    const raw = await res.text();
    const durationMs = Date.now() - start;
    if (!res.ok) {
      console.log('[VisionMinimalTest] error', JSON.stringify({ status: res.status, bodyPreview: raw.slice(0, 300), model, endpoint }));
      return { success: false, status: res.status, durationMs, body: raw.slice(0, 500), error: `HTTP ${res.status}` };
    }
    let contentLength = 0;
    let finishReason: string | undefined;
    try {
      const parsed = JSON.parse(raw) as {
        choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      };
      contentLength = parsed.choices?.[0]?.message?.content?.length ?? 0;
      finishReason = parsed.choices?.[0]?.finish_reason;
    } catch {
      // 非 JSON 响应不阻断日志
    }
    console.log('[VisionMinimalTest] result', JSON.stringify({ status: res.status, durationMs, contentLength, finishReason, body: raw.slice(0, 500) }));
    return { success: true, status: res.status, durationMs, body: raw.slice(0, 500) };
  } catch (err) {
    const durationMs = Date.now() - start;
    const message = err instanceof Error && err.name === 'AbortError' ? 'AI模型响应超时，请稍后重试' : '无法连接AI服务，请检查网络或服务地址';
    console.log('[VisionMinimalTest] result', JSON.stringify({ type: 'error', durationMs, message }));
    return { success: false, durationMs, error: message };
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

  const systemPrompt = `你是数学题目生成器。用户会提供一道错题，请生成一道同知识点、同题型、难度接近的新练习题。只输出正常题目文本即可，不需要 JSON、不需要固定模板、不需要 Markdown。`;

  const userPrompt = `请根据以下错题生成一道同知识点练习题：同科目、同知识点、同题型、难度接近。输出正常题目文本即可。\n原错题题干：${input.sourceQuestion ?? ''}\n原错题知识点：${input.knowledgePoint ?? ''}\n原错题错误原因：${input.errorReason ?? ''}`;

  const requestChat = async (messages: Array<{ role: 'system' | 'user'; content: string }>) => {
    const res = await fetchWithTimeout(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 2048,
        temperature: 0.4,
      }),
    }, 60000);
    console.log('[ExamAI] request model', JSON.stringify({ model }));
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
      hasTemplate: content.includes('题目:') && content.includes('答案:'),
    }));
    return { success: true as const, content };
  };

  try {
    const result = await requestChat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);
    return result;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { success: false, error: 'AI 请求超时，请检查网络或稍后重试' };
    }
    return { success: false, error: '网络连接失败，请检查 Base URL / 网络' };
  }
}
