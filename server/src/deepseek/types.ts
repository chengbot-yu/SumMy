/**
 * server/src/deepseek/types.ts —— DeepSeek API 类型定义。
 *
 * 只定义本阶段需要的最小类型集。
 * 不引入 DeepSeek SDK，手动定义接口。
 */

/** DeepSeek 聊天消息。 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** DeepSeek 聊天请求参数。 */
export interface ChatParams {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
}

/** DeepSeek API 成功响应中的 usage 字段。 */
export interface Usage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

/** DeepSeek Client 返回的标准化响应。 */
export interface DeepSeekResponse {
  content: string;
  model: string;
  usage: Usage;
}

/** DeepSeek Client 配置。 */
export interface DeepSeekClientConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
  maxRetries?: number;
  retryDelay?: number; // 每次重试之间的延迟（毫秒），默认 1000
}

/** 统一错误类型。 */
export type DeepSeekErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'AUTH_ERROR'
  | 'RATE_LIMIT'
  | 'BAD_REQUEST'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN_ERROR';

export interface DeepSeekError {
  code: DeepSeekErrorCode;
  message: string;
}

/** DeepSeek API 原始响应结构（部分字段）。 */
export interface DeepSeekRawChoice {
  message?: { content?: string };
  finish_reason?: string;
}

export interface DeepSeekRawResponse {
  id?: string;
  model?: string;
  choices?: DeepSeekRawChoice[];
  usage?: Usage;
  error?: { message?: string; code?: string; type?: string };
}
