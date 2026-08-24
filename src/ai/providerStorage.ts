/**
 * src/ai/providerStorage.ts
 * 本地 Provider 配置存储（SecureStore）。
 */

import * as SecureStore from 'expo-secure-store';
import type { ProviderConfig } from './providers/types';

const STORAGE_KEY = 'summy_ai_providers_v1';

function maskKey(key: string): string {
  if (key.length <= 4) return '****';
  return `${key.slice(0, 4)}****${key.slice(-4)}`;
}

export interface LocalProvider extends ProviderConfig {
  apiKeyMasked: string;
}

async function getStoredProviders(): Promise<ProviderConfig[]> {
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ProviderConfig[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function setStoredProviders(providers: ProviderConfig[]): Promise<void> {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(providers));
}

export async function getLocalProviders(): Promise<LocalProvider[]> {
  const providers = await getStoredProviders();
  return providers.map((p) => ({ ...p, apiKeyMasked: maskKey(p.apiKey) }));
}

export async function saveLocalProvider(config: ProviderConfig): Promise<LocalProvider> {
  const providers = await getStoredProviders();
  providers.push(config);
  await setStoredProviders(providers);
  return { ...config, apiKeyMasked: maskKey(config.apiKey) };
}

export async function updateLocalProvider(id: string, patch: Partial<ProviderConfig>): Promise<LocalProvider | null> {
  const providers = await getStoredProviders();
  const idx = providers.findIndex((p) => p.id === id);
  if (idx < 0) return null;
  providers[idx] = { ...providers[idx], ...patch };
  await setStoredProviders(providers);
  return { ...providers[idx], apiKeyMasked: maskKey(providers[idx].apiKey) };
}

export async function deleteLocalProvider(id: string): Promise<boolean> {
  const providers = await getStoredProviders();
  const next = providers.filter((p) => p.id !== id);
  if (next.length === providers.length) return false;
  await setStoredProviders(next);
  return true;
}

export async function getLocalProviderById(id: string): Promise<ProviderConfig | null> {
  const providers = await getStoredProviders();
  return providers.find((p) => p.id === id) ?? null;
}
