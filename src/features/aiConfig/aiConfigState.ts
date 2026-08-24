/**
 * src/features/aiConfig/aiConfigState.ts —— Phase 9.14.1
 * 统一 AI 配置状态读取入口。
 *
 * 业务层只通过这里获取“当前用户选择什么 Provider / Model”。
 * 不包含 apiKey。
 */

import { API_BASE_URL } from '../../api/config';
import { getDatabase } from '../../database/db';
import { SettingsRepository } from '../../database/repositories/SettingsRepository';
import type { SafeAIProvider } from './AIProviderManager';

export type CurrentAIState =
  | {
      status: 'ok';
      providerId: string;
      providerName: string;
      model: string;
      availableModels: string[];
    }
  | {
      status: 'invalid';
      reason: 'no_selection' | 'provider_not_found' | 'model_not_found' | 'empty_models';
    }
  | {
      status: 'legacy';
      providerName: string;
      model: string;
    };

export interface AISelectionInput {
  providerId: string;
  model: string;
}

/** 纯函数：根据 Selection + Provider 列表生成展示状态。 */
export function buildCurrentAIState(
  selection: AISelectionInput | null,
  providers: SafeAIProvider[],
): CurrentAIState {
  if (!selection || !selection.providerId || !selection.model) {
    return { status: 'legacy', providerName: 'DeepSeek', model: 'deepseek-chat' };
  }

  const provider = providers.find((p) => p.id === selection.providerId);
  if (!provider) {
    return { status: 'invalid', reason: 'provider_not_found' };
  }
  if (!Array.isArray(provider.models) || provider.models.length === 0) {
    return { status: 'invalid', reason: 'empty_models' };
  }
  if (!provider.models.includes(selection.model)) {
    return { status: 'invalid', reason: 'model_not_found' };
  }

  return {
    status: 'ok',
    providerId: provider.id,
    providerName: provider.name,
    model: selection.model,
    availableModels: provider.models,
  };
}

/** 从 app_settings + Provider API 读取当前 AI 状态。 */
export async function loadCurrentAIState(): Promise<CurrentAIState> {
  let selection: AISelectionInput | null = null;
  try {
    const db = await getDatabase();
    const repo = new SettingsRepository(db);
    const providerId = await repo.get('ai_selected_provider_id');
    const model = await repo.get('ai_selected_model');
    if (providerId && model) selection = { providerId, model };
  } catch {
    selection = null;
  }

  let providers: SafeAIProvider[] = [];
  try {
    const res = await fetch(`${API_BASE_URL}/api/ai/providers`);
    const json = (await res.json()) as { data?: SafeAIProvider[] };
    providers = json.data ?? [];
  } catch {
    providers = [];
  }

  return buildCurrentAIState(selection, providers);
}
