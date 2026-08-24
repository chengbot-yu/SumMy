import * as SecureStore from 'expo-secure-store';
import {
  deleteLocalProvider,
  getLocalProviderById,
  getLocalProviders,
  saveLocalProvider,
} from '../providerStorage';
import type { ProviderConfig } from '../providers/types';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const store = SecureStore as unknown as {
  getItemAsync: jest.Mock;
  setItemAsync: jest.Mock;
  deleteItemAsync: jest.Mock;
};

const config: ProviderConfig = {
  id: 'p1',
  name: 'DeepSeek',
  baseUrl: 'https://api.deepseek.com',
  apiKey: 'sk-secret',
  models: ['deepseek-chat'],
};

beforeEach(() => {
  store.getItemAsync.mockReset();
  store.setItemAsync.mockReset();
  store.deleteItemAsync.mockReset();
  store.getItemAsync.mockResolvedValue(null);
});

describe('Local Provider Storage', () => {
  it('saves and reads provider with masked key', async () => {
    store.getItemAsync.mockResolvedValue(JSON.stringify([config]));
    const providers = await getLocalProviders();
    expect(providers).toHaveLength(1);
    expect(providers[0].apiKeyMasked).not.toContain('sk-secret');
    expect(providers[0].apiKeyMasked).toContain('sk-s');
  });

  it('saves new provider without overwriting existing', async () => {
    store.getItemAsync.mockResolvedValue(JSON.stringify([config]));
    await saveLocalProvider({ ...config, id: 'p2', name: 'Qwen' });
    const saved = JSON.parse(store.setItemAsync.mock.calls[0][1] as string) as ProviderConfig[];
    expect(saved).toHaveLength(2);
  });

  it('deletes provider', async () => {
    store.getItemAsync.mockResolvedValue(JSON.stringify([config]));
    const ok = await deleteLocalProvider('p1');
    expect(ok).toBe(true);
    const saved = JSON.parse(store.setItemAsync.mock.calls[0][1] as string) as ProviderConfig[];
    expect(saved).toHaveLength(0);
  });

  it('returns null for missing provider', async () => {
    store.getItemAsync.mockResolvedValue(JSON.stringify([config]));
    const found = await getLocalProviderById('missing');
    expect(found).toBeNull();
  });
});
