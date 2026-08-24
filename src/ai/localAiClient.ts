/**
 * src/ai/localAiClient.ts
 * 本地 AI Provider 调用入口（无服务器代理）。
 */

import { createAIProviderClient } from './providers/factory';
import type { ModelInfo, ProviderConfig } from './providers/types';

export const LOCAL_VISION_PROMPT = `你是错题整理助手。请识别图片中的题目并返回 JSON：{"questionText":"...","options":[],"questionType":"choice","confidence":0.9}`;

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
