/**
 * src/api/ai.ts —— 客户端 AI 测试调用。
 *
 * 只调用自己的 Backend，不直连 DeepSeek。
 * Key 只存在于 server/.env，客户端完全不接触。
 */

import { API_BASE_URL } from './config';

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
  error?: {
    code: string;
    message: string;
  };
}

/**
 * 调用后端 AI 测试接口。
 * @param message 测试消息
 * @returns 测试结果
 */
export async function testAiConnection(message: string): Promise<AiTestResult> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/ai/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: data.error ?? { code: 'UNKNOWN', message: '请求失败' },
      };
    }

    return data as AiTestResult;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '网络连接失败';
    return {
      success: false,
      error: { code: 'NETWORK_ERROR', message: `无法连接到服务器: ${msg}` },
    };
  }
}
