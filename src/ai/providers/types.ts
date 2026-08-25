/**
 * src/ai/providers/types.ts
 * Local AI Provider Adapter 类型定义。
 */

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  models: string[];
}

export interface ModelInfo {
  id: string;
  name: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface TestConnectionResult {
  success: boolean;
  model?: string;
  error?: string;
}

export interface AnalyzeImageResult {
  success: boolean;
  content?: string;
  model?: string;
  error?: string;
}

export interface AIProviderClient {
  fetchModels(): Promise<ModelInfo[]>;
  testConnection(message: string): Promise<TestConnectionResult>;
  analyzeImage(imageBase64: string, mimeType: string, prompt: string, maxTokens?: number): Promise<AnalyzeImageResult>;
}
