import { OpenAICompatibleProvider } from '../providers/OpenAICompatibleProvider';
import { fetchModelsFromProvider, testProviderConnection, analyzeImageWithProvider, analyzeReviewWithProvider, generateQuestionWithProvider } from '../localAiClient';
import type { ProviderConfig } from '../providers/types';

function mockFetch(ok: boolean, status: number, body: unknown) {
  return jest.fn().mockResolvedValue({
    ok,
    status,
    json: async () => body,
  } as Response);
}

afterEach(() => {
  jest.restoreAllMocks();
});

const configA: ProviderConfig = {
  id: 'a',
  name: 'A',
  baseUrl: 'https://a.example.com/v1',
  apiKey: 'key-a',
  models: ['vision-a'],
};

const configB: ProviderConfig = {
  id: 'b',
  name: 'B',
  baseUrl: 'https://b.example.com/v1',
  apiKey: 'key-b',
  models: ['vision-b'],
};

describe('Local AI Provider Client', () => {
  it('fetches models from provider baseUrl', async () => {
    global.fetch = mockFetch(true, 200, { data: [{ id: 'm1' }, { id: 'm2' }] }) as unknown as typeof fetch;
    const models = await fetchModelsFromProvider('https://a.example.com/v1', 'key-a');
    expect(models.map((m) => m.id)).toEqual(['m1', 'm2']);
  });

  it('test connection calls A endpoint', async () => {
    global.fetch = mockFetch(true, 200, { model: 'vision-a' }) as unknown as typeof fetch;
    const result = await testProviderConnection(configA, 'ping');
    expect(result.success).toBe(true);
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('a.example.com');
  });

  it('analyze image calls B endpoint when config B selected', async () => {
    global.fetch = mockFetch(true, 200, { choices: [{ message: { content: '{}' } }], model: 'vision-b' }) as unknown as typeof fetch;
    const result = await analyzeImageWithProvider(configB, 'base64', 'image/jpeg', 'prompt');
    expect(result.success).toBe(true);
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('b.example.com');
  });

  it('returns vision unsupported error on image-related upstream error', async () => {
    global.fetch = mockFetch(false, 400, { error: { message: 'image input not supported' } }) as unknown as typeof fetch;
    const result = await analyzeImageWithProvider(configA, 'base64', 'image/jpeg', 'prompt');
    expect(result.success).toBe(false);
    expect(result.error).toBe('当前模型不支持图片识别');
  });

  it('analyze review uses local provider', async () => {
    global.fetch = mockFetch(true, 200, { choices: [{ message: { content: '{"analysis":"ok"}' } }] }) as unknown as typeof fetch;
    const result = await analyzeReviewWithProvider(configA, { questionText: 'x' }, 'math');
    expect(result.success).toBe(true);
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('a.example.com');
  });

  it('generate question uses local provider', async () => {
    global.fetch = mockFetch(true, 200, { choices: [{ message: { content: '{"subjectId":"math"}' } }] }) as unknown as typeof fetch;
    const result = await generateQuestionWithProvider(configB, { subjectId: 'math', knowledgePoint: 'x' });
    expect(result.success).toBe(true);
    const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
    expect(url).toContain('b.example.com');
  });

  it('generate question returns clear error when choices empty', async () => {
    global.fetch = mockFetch(true, 200, { choices: [] }) as unknown as typeof fetch;
    const result = await generateQuestionWithProvider(configB, { subjectId: 'math', knowledgePoint: 'x' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('choices');
  });

  it('generate question returns clear error when message empty', async () => {
    global.fetch = mockFetch(true, 200, { choices: [{}] }) as unknown as typeof fetch;
    const result = await generateQuestionWithProvider(configB, { subjectId: 'math', knowledgePoint: 'x' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('未返回生成内容');
  });

  it('generate question returns clear error when content empty string', async () => {
    global.fetch = mockFetch(true, 200, { choices: [{ message: { content: '' } }] }) as unknown as typeof fetch;
    const result = await generateQuestionWithProvider(configB, { subjectId: 'math', knowledgePoint: 'x' });
    expect(result.success).toBe(false);
    expect(result.error).toContain('未返回生成内容');
  });

  it('generate question falls back to reasoning_content', async () => {
    global.fetch = mockFetch(true, 200, { choices: [{ message: { content: '', reasoning_content: '{"subjectId":"math"}' } }] }) as unknown as typeof fetch;
    const result = await generateQuestionWithProvider(configB, { subjectId: 'math', knowledgePoint: 'x' });
    expect(result.success).toBe(true);
    expect(result.content).toContain('subjectId');
  });
});
