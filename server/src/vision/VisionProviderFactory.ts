/**
 * server/src/vision/VisionProviderFactory.ts —— Provider 工厂。
 *
 * 根据 VISION_PROVIDER 环境变量创建对应的 VisionProvider 实例。
 * 切换 Provider 只需改 server/.env，不影响数据库/DeepSeek/UI。
 */

import type { VisionProvider } from './VisionProvider';
import { QwenVisionProvider } from './QwenVisionProvider';
import { GeminiVisionProvider } from './GeminiVisionProvider';

export function createVisionProvider(): VisionProvider {
  const provider = (process.env.VISION_PROVIDER ?? 'qwen').toLowerCase();

  switch (provider) {
    case 'gemini': {
      const key = process.env.GEMINI_API_KEY;
      if (!key) throw new Error('GEMINI_API_KEY not configured');
      return new GeminiVisionProvider({ apiKey: key });
    }
    case 'qwen':
    default: {
      const key = process.env.DASHSCOPE_API_KEY;
      if (!key) throw new Error('DASHSCOPE_API_KEY not configured');
      return new QwenVisionProvider({ apiKey: key });
    }
  }
}

/** Phase 7.9：主 Provider（默认 qwen）。 */
export function createPrimaryVisionProvider(): VisionProvider {
  const configured = (process.env.VISION_PROVIDER ?? 'qwen').toLowerCase();
  if (configured === 'gemini') {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY not configured');
    return new GeminiVisionProvider({ apiKey: key });
  }
  const key = process.env.DASHSCOPE_API_KEY;
  if (!key) throw new Error('DASHSCOPE_API_KEY not configured');
  return new QwenVisionProvider({ apiKey: key });
}

/** Phase 7.9：副 Provider（与主不同的另一个；无 Key 时返回 null）。 */
export function createSecondaryVisionProvider(): VisionProvider | null {
  const configured = (process.env.VISION_PROVIDER ?? 'qwen').toLowerCase();
  if (configured === 'gemini') {
    // 主是 Gemini → 副尝试 Qwen
    const key = process.env.DASHSCOPE_API_KEY;
    return key ? new QwenVisionProvider({ apiKey: key }) : null;
  }
  // 主是 Qwen → 副尝试 Gemini
  const key = process.env.GEMINI_API_KEY;
  return key ? new GeminiVisionProvider({ apiKey: key }) : null;
}