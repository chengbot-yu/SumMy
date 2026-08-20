/**
 * server/src/deepseek/client.ts —— 统一 DeepSeek Client。
 *
 * 所有 DeepSeek API 调用必须经过本模块。
 * 不在业务代码中直接 fetch DeepSeek。
 *
 * 安全：
 *   - API Key 只从 process.env 读取，不传入日志
 *   - 错误信息脱敏后返回
 *   - 响应 JSON 严格校验
 */

import type {
  ChatParams,
  ChatMessage,
  DeepSeekClientConfig,
  DeepSeekResponse,
  DeepSeekError,
  DeepSeekErrorCode,
  DeepSeekRawResponse,
  Usage,
} from './types';

const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_TIMEOUT = 60000;
const DEFAULT_MAX_RETRIES = 2;

export class DeepSeekClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly maxRetries: number;
  private readonly retryDelay: number;

  constructor(config: DeepSeekClientConfig) {
    if (!config.apiKey) {
      throw new Error('[DeepSeekClient] API Key is required. Set DEEPSEEK_API_KEY in environment.');
    }
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    this.timeout = config.timeout ?? DEFAULT_TIMEOUT;
    this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryDelay = config.retryDelay ?? 1000;
    this.log('DeepSeekClient initialized', 'info');
    this.log(`API key configured: true`, 'info');
  }

  /** 发送聊天请求。 */
  async chat(params: ChatParams): Promise<DeepSeekResponse> {
    const { messages, maxTokens = 2048, temperature = 0.7 } = params;

    if (!messages.length) {
      throw this.error('BAD_REQUEST', 'messages array is empty');
    }

    // === 请求日志（不打印 API Key / 消息内容） ===
    const messageLength = messages.reduce((sum, m) => sum + m.content.length, 0);
    this.log(`[DeepSeek Request] model=deepseek-chat messages=${messages.length} contentLen=${messageLength} maxTokens=${maxTokens}`, 'info');
    // === 日志结束 ===

    const body = {
      model: 'deepseek-chat',
      messages,
      max_tokens: maxTokens,
      temperature,
    };

    return this.requestWithRetry(body);
  }

  /** 带重试的请求。 */
  private async requestWithRetry(
    body: Record<string, unknown>,
    attempt: number = 0,
  ): Promise<DeepSeekResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      this.log(`Request attempt ${attempt + 1}/${this.maxRetries + 1}`, 'info');

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timer);

      // === 响应日志（只打印状态与 body 预览，不打印 Key） ===
      const rawBody = await response.text().catch(() => '');
      this.log(`[DeepSeek Response] status=${response.status} bodyPreview=${rawBody.slice(0, 200)}`, 'info');
      // === 日志结束 ===

      // HTTP 错误
      if (!response.ok) {
        const error = this.mapHttpError(response.status, rawBody);
        if (this.isRetryable(error.code) && attempt < this.maxRetries) {
          this.log(`Retryable error: ${error.code}, retrying...`, 'warn');
          await this.delay(this.retryDelay * (attempt + 1)); // 简单退避
          return this.requestWithRetry(body, attempt + 1);
        }
        throw error;
      }

      // 解析响应（body 已读取为文本，需要转 JSON）
      let data: unknown;
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw this.error('INVALID_RESPONSE', '响应不是有效 JSON');
      }
      return this.validateResponse(data);
    } catch (err: unknown) {
      clearTimeout(timer);

      // AbortController 超时（必须在 code 检查之前，因为 DOMException 也有 code 属性）
      if (err instanceof Error && err.name === 'AbortError') {
        if (attempt < this.maxRetries) {
          this.log('Request timed out, retrying...', 'warn');
          return this.requestWithRetry(body, attempt + 1);
        }
        throw this.error('TIMEOUT', `Request timed out after ${this.timeout}ms`);
      }

      // 已经是 DeepSeekError（从上面抛出）
      if (err && typeof err === 'object' && 'code' in err && typeof (err as any).code === 'string') {
        throw err;
      }

      // 网络错误
      if (err instanceof TypeError && attempt < this.maxRetries) {
        this.log(`Network error: ${err.message}, retrying...`, 'warn');
        await this.delay(this.retryDelay * (attempt + 1));
        return this.requestWithRetry(body, attempt + 1);
      }
      if (err instanceof Error) {
        throw this.error('NETWORK_ERROR', err.message);
      }

      throw this.error('UNKNOWN_ERROR', 'An unknown error occurred');
    }
  }

  /** 将 HTTP 状态码映射为错误类型。 */
  private mapHttpError(status: number, rawBody: string): DeepSeekError {
    let serverMsg = '';
    try {
      const parsed = JSON.parse(rawBody) as DeepSeekRawResponse;
      serverMsg = parsed.error?.message ?? '';
    } catch {
      serverMsg = rawBody.slice(0, 200);
    }

    if (status === 401 || status === 403) {
      return this.error('AUTH_ERROR', 'API Key 无效或已过期');
    }
    if (status === 429) {
      return this.error('RATE_LIMIT', '请求过于频繁，请稍后重试');
    }
    if (status === 400) {
      return this.error('BAD_REQUEST', serverMsg || '请求参数错误');
    }
    if (status >= 500) {
      return this.error('SERVER_ERROR', `服务暂时不可用 (${status})`);
    }
    return this.error('UNKNOWN_ERROR', `HTTP ${status}`);
  }

  /** 校验并标准化 DeepSeek 响应。 */
  private validateResponse(data: unknown): DeepSeekResponse {
    if (!data || typeof data !== 'object') {
      throw this.error('INVALID_RESPONSE', '响应不是有效 JSON 对象');
    }

    const obj = data as Record<string, unknown>;

    // 检查错误
    if (obj.error) {
      const errMsg = typeof obj.error === 'object' && obj.error !== null
        ? String((obj.error as Record<string, unknown>).message ?? 'Unknown')
        : 'Unknown';
      throw this.error('BAD_REQUEST', `DeepSeek 返回错误: ${errMsg}`);
    }

    // 检查 choices
    if (!Array.isArray(obj.choices) || obj.choices.length === 0) {
      throw this.error('INVALID_RESPONSE', '响应中缺少 choices 数组');
    }

    const choice = obj.choices[0] as Record<string, unknown>;

    // === finish_reason 日志（仅诊断，不改接口）：length 表示输出被 token 上限截断 ===
    const finishReason = typeof choice.finish_reason === 'string' ? choice.finish_reason : '';
    if (finishReason) {
      this.log(`[DeepSeek Response] finish_reason=${finishReason}`, 'info');
    }
    if (finishReason === 'length') {
      this.log('[DeepSeek WARNING] output truncated by token limit', 'warn');
    }
    // === finish_reason 日志结束 ===

    const msg = choice.message as Record<string, unknown> | undefined;
    const content = msg?.content;

    if (typeof content !== 'string' || content.length === 0) {
      throw this.error('INVALID_RESPONSE', '响应中缺少有效的 content');
    }

    // 检查 usage
    const usage = (obj.usage ?? {}) as Record<string, number>;

    return {
      content,
      model: typeof obj.model === 'string' ? obj.model : 'unknown',
      usage: {
        prompt_tokens: usage.prompt_tokens ?? 0,
        completion_tokens: usage.completion_tokens ?? 0,
        total_tokens: usage.total_tokens ?? 0,
      },
    };
  }

  /** 判断错误是否可重试。 */
  private isRetryable(code: DeepSeekErrorCode): boolean {
    return code === 'NETWORK_ERROR' || code === 'TIMEOUT' || code === 'RATE_LIMIT' || code === 'SERVER_ERROR';
  }

  /** 构造标准化错误对象（不包含敏感信息）。 */
  private error(code: DeepSeekErrorCode, message: string): DeepSeekError {
    return { code, message };
  }

  /** 延迟（毫秒）。 */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** 安全日志：不打印 API Key。 */
  private log(message: string, level: 'info' | 'warn' | 'error'): void {
    const prefix = `[DeepSeek][${level.toUpperCase()}]`;
    if (level === 'error') {
      console.error(`${prefix} ${message}`);
    } else if (level === 'warn') {
      console.warn(`${prefix} ${message}`);
    } else {
      console.log(`${prefix} ${message}`);
    }
  }
}
