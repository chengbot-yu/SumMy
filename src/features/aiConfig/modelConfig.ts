/**
 * src/features/aiConfig/modelConfig.ts —— Phase 9.9.2 用户 AI 模型配置。
 *
 * 使用现有 app_settings KV 存储，不新增 migration。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { SettingsRepository } from '../../database/repositories/SettingsRepository';
import { testProviderConnection } from '../../ai/localAiClient';

export type ProviderType = 'openai-compatible' | 'custom';

export interface AIModelConfig {
  id: string;
  name: string;
  providerType: ProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  enabled: boolean;
}

export interface ProviderCapabilities {
  text: boolean;
  vision: boolean;
  jsonOutput: boolean;
}

export interface ModelConfigValidationResult {
  valid: boolean;
  errors: string[];
}

export const MODEL_CONFIG_STORAGE_KEY = 'ai_model_config';
export const TEXT_MODEL_CONFIG_STORAGE_KEY = 'text_ai_config';
export const IMAGE_MODEL_CONFIG_STORAGE_KEY = 'image_ai_config';

export function createEmptyModelConfig(): AIModelConfig {
  return {
    id: `model-${Date.now()}`,
    name: '我的模型',
    providerType: 'openai-compatible',
    baseUrl: '',
    apiKey: '',
    model: '',
    enabled: true,
  };
}

export function validateModelConfig(config: AIModelConfig): ModelConfigValidationResult {
  const errors: string[] = [];

  if (config.providerType !== 'openai-compatible' && config.providerType !== 'custom') {
    errors.push('Provider 类型非法');
  }
  if (!config.baseUrl.trim()) {
    errors.push('缺少 API Base URL');
  } else {
    try {
      const url = new URL(config.baseUrl);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        errors.push('Base URL 必须是 http/https');
      }
    } catch {
      errors.push('Base URL 不是合法 URL');
    }
  }
  if (!config.apiKey.trim()) {
    errors.push('缺少 API Key');
  }
  if (!config.model.trim()) {
    errors.push('缺少 Model');
  }

  return { valid: errors.length === 0, errors };
}

export function maskApiKey(apiKey: string): string {
  if (!apiKey) return '';
  if (apiKey.length <= 8) return '****';
  return `${apiKey.slice(0, 3)}${'*'.repeat(Math.min(12, apiKey.length - 7))}${apiKey.slice(-4)}`;
}

export async function loadModelConfig(db: SQLiteDatabase): Promise<AIModelConfig | null> {
  const repo = new SettingsRepository(db);
  const raw = await repo.get(MODEL_CONFIG_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AIModelConfig;
  } catch {
    return null;
  }
}

export async function saveModelConfig(db: SQLiteDatabase, config: AIModelConfig): Promise<void> {
  const repo = new SettingsRepository(db);
  await repo.set(MODEL_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export async function loadTextModelConfig(db: SQLiteDatabase): Promise<AIModelConfig | null> {
  const repo = new SettingsRepository(db);
  const raw = await repo.get(TEXT_MODEL_CONFIG_STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as AIModelConfig;
    } catch {
      // fallthrough
    }
  }
  // 兼容旧配置：把旧单配置作为文字 AI 配置
  const legacy = await repo.get(MODEL_CONFIG_STORAGE_KEY);
  if (legacy) {
    try {
      return JSON.parse(legacy) as AIModelConfig;
    } catch {
      return null;
    }
  }
  return null;
}

export async function saveTextModelConfig(db: SQLiteDatabase, config: AIModelConfig): Promise<void> {
  const repo = new SettingsRepository(db);
  await repo.set(TEXT_MODEL_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export async function loadImageModelConfig(db: SQLiteDatabase): Promise<AIModelConfig | null> {
  const repo = new SettingsRepository(db);
  const raw = await repo.get(IMAGE_MODEL_CONFIG_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AIModelConfig;
  } catch {
    return null;
  }
}

export async function saveImageModelConfig(db: SQLiteDatabase, config: AIModelConfig): Promise<void> {
  const repo = new SettingsRepository(db);
  await repo.set(IMAGE_MODEL_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export interface ModelConnectionTestResult {
  success: boolean;
  capabilities?: ProviderCapabilities;
  model?: string;
  message?: string;
}

export async function testModelConfig(config: AIModelConfig): Promise<ModelConnectionTestResult> {
  try {
    const result = await testProviderConnection(
      {
        id: config.id,
        name: config.name,
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        models: config.model ? [config.model] : [],
      },
      '请返回一个简短的测试结果',
    );
    return {
      success: result.success,
      capabilities: result.success ? { text: true, vision: false, jsonOutput: true } : undefined,
      model: result.model,
      message: result.error,
    };
  } catch {
    return { success: false, message: '网络连接异常' };
  }
}

export async function testTextModelConfig(config: AIModelConfig): Promise<ModelConnectionTestResult> {
  return testModelConfig(config);
}

export async function testImageModelConfig(config: AIModelConfig): Promise<ModelConnectionTestResult> {
  return testModelConfig(config);
}
