/**
 * src/ai/providers/OpenAICompatibleProvider.ts
 * OpenAI-compatible Provider 客户端，支持 DeepSeek / Qwen / 中转站。
 */

import type {
  AIProviderClient,
  AnalyzeImageResult,
  ModelInfo,
  ProviderConfig,
  TestConnectionResult,
} from './types';

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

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

type ChatMessageLike = {
  content?: unknown;
  reasoning?: unknown;
  thinking?: unknown;
  text?: unknown;
  output_text?: unknown;
};

/** 安全提取 Provider 最终文本字段：content（string/数组）→ output_text → text → output。 */
function extractChatTextFromMessage(message: ChatMessageLike | undefined): string {
  if (!message) return '';
  const fromContent = message.content;
  let text = '';
  if (typeof fromContent === 'string') {
    text = fromContent;
  } else if (Array.isArray(fromContent)) {
    for (const part of fromContent) {
      if (typeof part === 'string') {
        text += part;
      } else if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
        text += (part as { text: string }).text;
      }
    }
  }
  if (text.trim()) return text;
  if (typeof message.output_text === 'string' && message.output_text.trim()) return message.output_text;
  if (typeof message.text === 'string' && message.text.trim()) return message.text;
  return '';
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export class OpenAICompatibleProvider implements AIProviderClient {
  constructor(private readonly config: ProviderConfig) {}

  async fetchModels(): Promise<ModelInfo[]> {
    const res = await fetchWithTimeout(`${normalizeBaseUrl(this.config.baseUrl)}/models`, {
      method: 'GET',
      headers: authHeaders(this.config.apiKey),
    }, 15000);
    if (!res.ok) {
      throw new Error(`获取模型失败: HTTP ${res.status}`);
    }
    const json = (await res.json()) as { data?: Array<{ id?: string; name?: string }> };
    return (json.data ?? [])
      .map((m) => ({ id: m.id ?? '', name: m.name ?? m.id ?? '' }))
      .filter((m) => m.id.length > 0);
  }

  async testConnection(message: string): Promise<TestConnectionResult> {
    try {
      const model = this.config.models[0];
      if (!model) {
        return { success: false, error: '当前 Provider 没有可用模型' };
      }
      const res = await fetchWithTimeout(`${normalizeBaseUrl(this.config.baseUrl)}/chat/completions`, {
        method: 'POST',
        headers: authHeaders(this.config.apiKey),
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: message }],
          max_tokens: 64,
        }),
      }, 15000);
      const data = (await res.json()) as { model?: string; error?: { message?: string } };
      if (!res.ok) {
        return { success: false, error: data.error?.message ?? `HTTP ${res.status}` };
      }
      return { success: true, model: data.model ?? model };
    } catch {
      return { success: false, error: '网络连接失败或超时' };
    }
  }

  async analyzeImage(imageBase64: string, _mimeType: string, prompt: string, maxTokens?: number): Promise<AnalyzeImageResult> {
    const startTime = Date.now();
    const timeoutMs = 60000;
    try {
      const model = this.config.models[0];
      if (!model) {
        return { success: false, error: '当前 Provider 没有可用模型' };
      }
      // OpenAI-compatible vision 使用 content 数组；强制统一 JPEG MIME
      if (!imageBase64) {
        return { success: false, error: '图片 base64 内容为空，无法发送 Vision 请求' };
      }
      const imageDataUrl = `data:image/jpeg;base64,${imageBase64}`;
      console.log('[VisionImageDebug]', JSON.stringify({ mime: 'image/jpeg', base64Length: imageBase64.length, byteLength: base64ByteLength(imageBase64), magic: base64Magic(imageBase64) }));
      const body = {
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
        max_tokens: maxTokens ?? 4096,
        temperature: 0,
      };
      const endpoint = `${normalizeBaseUrl(this.config.baseUrl)}/chat/completions`;
      console.log('[VisionAI] start', JSON.stringify({
        providerName: this.config.name,
        baseUrlHost: this.config.baseUrl.replace(/(https?:\/\/[^/]+).*/, '$1'),
        model,
        endpoint,
        imageSizeBytes: imageBase64.length,
        timeoutMs,
      }));
      const res = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: authHeaders(this.config.apiKey),
        body: JSON.stringify(body),
      }, timeoutMs);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: unknown; reasoning_content?: string; reasoning?: string; thinking?: string; text?: string; output_text?: string }; finish_reason?: string }>;
        model?: string;
        error?: { message?: string };
        output?: unknown;
        output_text?: unknown;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const durationMs = Date.now() - startTime;
      const firstMessage = data.choices?.[0]?.message;
      const contentType = typeof firstMessage?.content === 'string'
        ? 'string'
        : Array.isArray(firstMessage?.content)
          ? 'array'
          : typeof firstMessage?.content;
      const finalText = extractChatTextFromMessage(firstMessage) || extractChatTextFromMessage({ content: data.output_text }) || extractChatTextFromMessage({ content: data.output });
      console.log('[VisionAI] response raw', JSON.stringify({
        status: res.status,
        choicesLength: data.choices?.length ?? 0,
        messageKeys: firstMessage ? Object.keys(firstMessage) : [],
        contentType,
        contentLength: finalText.length,
        reasoningContentLength: firstMessage?.reasoning_content?.length ?? firstMessage?.reasoning?.length ?? firstMessage?.thinking?.length ?? 0,
        finish_reason: data.choices?.[0]?.finish_reason,
        usage: data.usage,
      }));
      if (!res.ok) {
        const msg = data.error?.message ?? `HTTP ${res.status}`;
        console.log('[VisionAI] error', JSON.stringify({ type: 'http', status: res.status, durationMs, bodyPreview: JSON.stringify(data).slice(0, 300) }));
        if (msg.includes('image') || msg.includes('vision') || msg.includes('multimodal')) {
          return { success: false, error: '当前模型不支持图片识别' };
        }
        return { success: false, error: `HTTP ${res.status}: ${msg || '请求失败'}` };
      }
      console.log('[VisionAI] success', JSON.stringify({ status: res.status, durationMs }));
      const content = finalText;
      if (!content) {
        const finishReason = data.choices?.[0]?.finish_reason;
        const reasoningLength = firstMessage?.reasoning_content?.length ?? firstMessage?.reasoning?.length ?? firstMessage?.thinking?.length ?? 0;
        if (reasoningLength > 0) {
          return { success: false, error: 'Vision模型生成了推理但没有最终答案，请调整输出格式' };
        }
        return { success: false, error: `AI模型未返回有效内容: finish_reason=${finishReason ?? 'unknown'} reasoningLength=${reasoningLength}` };
      }
      return { success: true, content, model: data.model ?? model };
    } catch (err) {
      const durationMs = Date.now() - startTime;
      if (err instanceof Error && err.name === 'AbortError') {
        console.log('[VisionAI] error', JSON.stringify({ type: 'timeout', durationMs, message: 'AI模型响应超时，请稍后重试' }));
        return { success: false, error: 'AI模型响应超时，请稍后重试' };
      }
      console.log('[VisionAI] error', JSON.stringify({ type: 'network', durationMs, message: '无法连接AI服务，请检查网络或服务地址' }));
      return { success: false, error: '无法连接AI服务，请检查网络或服务地址' };
    }
  }
}
