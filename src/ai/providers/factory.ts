/**
 * src/ai/providers/factory.ts
 * Provider Adapter 工厂。
 */

import { OpenAICompatibleProvider } from './OpenAICompatibleProvider';
import type { AIProviderClient, ProviderConfig } from './types';

export function createAIProviderClient(config: ProviderConfig): AIProviderClient {
  return new OpenAICompatibleProvider(config);
}
