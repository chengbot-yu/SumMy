/**
 * src/features/aiConfig/__tests__/aiConfigState.test.ts —— Phase 9.14.1
 */

import { buildCurrentAIState } from '../aiConfigState';
import type { SafeAIProvider } from '../AIProviderManager';

const providers: SafeAIProvider[] = [
  {
    id: 'relay-1',
    name: 'My Relay',
    baseUrl: 'https://relay.test/v1',
    models: ['v4flash', 'v4pro'],
    enabled: true,
    apiKeyMasked: 'sk-****',
  },
];

describe('buildCurrentAIState', () => {
  test('正常 Selection 返回 Provider + Model + 可用模型', () => {
    const state = buildCurrentAIState({ providerId: 'relay-1', model: 'v4pro' }, providers);
    expect(state).toEqual({
      status: 'ok',
      providerId: 'relay-1',
      providerName: 'My Relay',
      model: 'v4pro',
      availableModels: ['v4flash', 'v4pro'],
    });
  });

  test('Provider 删除后返回 invalid，不崩溃', () => {
    const state = buildCurrentAIState({ providerId: 'gone', model: 'v4pro' }, providers);
    expect(state.status).toBe('invalid');
    if (state.status === 'invalid') expect(state.reason).toBe('provider_not_found');
  });

  test('Model 不存在返回明确错误', () => {
    const state = buildCurrentAIState({ providerId: 'relay-1', model: 'not-exist' }, providers);
    expect(state.status).toBe('invalid');
    if (state.status === 'invalid') expect(state.reason).toBe('model_not_found');
  });

  test('无 Selection 时返回 no_selection，不隐藏 DeepSeek fallback', () => {
    const state = buildCurrentAIState(null, providers);
    expect(state.status).toBe('invalid');
    if (state.status === 'invalid') expect(state.reason).toBe('no_selection');
  });

  test('CurrentAIState 不包含 apiKey', () => {
    const state = buildCurrentAIState({ providerId: 'relay-1', model: 'v4pro' }, providers);
    expect(JSON.stringify(state)).not.toContain('apiKey');
    expect(JSON.stringify(state)).not.toContain('sk-');
  });
});
