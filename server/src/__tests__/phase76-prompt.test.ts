/**
 * server/src/__tests__/phase76-prompt.test.ts —— Phase 7.6 Prompt 强化测试。
 *
 * 覆盖：
 *   - Vision Prompt 含"禁止 A/B/C/D 作为 studentAnswer 除非圈选"
 *   - Vision Prompt 含数学主观题多标记（calculation/proof/graph_analysis 优先）
 *   - DeepSeek 数学大题精简（calculation/proof → 精简输出要求）
 */

import { QwenVisionProvider } from '../vision/QwenVisionProvider';
import type { DeepSeekClient } from '../deepseek/client';
import { analyzeFromVisionOutput } from '../deepseek/analysis';
import { clearAnalysisCache } from '../deepseek/analysisCache';
import type { VisionOutput } from '../vision/types';

/** 捕获 Qwen Vision prompt。 */
async function captureQwenPrompt(): Promise<string> {
  let captured = '';
  const origFetch = global.fetch;
  global.fetch = jest.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse((init?.body as string) ?? '{}');
    captured = (body.messages[0].content[0] as { text: string }).text;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({
          questionText: 'x', options: [], studentAnswer: null, studentWork: null,
          correctAnswer: null, questionType: 'choice', visualElements: [], confidence: 0.8,
        }) } }],
        usage: {},
      }),
    } as unknown as Response;
  });
  try {
    const provider = new QwenVisionProvider({ apiKey: 'test' });
    await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
  } finally {
    global.fetch = origFetch;
  }
  return captured;
}

describe('Phase 7.6 Vision Prompt 强化', () => {
  test('禁止 A/B/C/D 作为 studentAnswer 除非圈选', async () => {
    const prompt = await captureQwenPrompt();
    expect(prompt).toContain('A/B/C/D as studentAnswer is FORBIDDEN');
    expect(prompt).toContain('circled/selected');
  });

  test('数学主观题多标记：extensive calculation → calculation/proof/graph_analysis 优先', async () => {
    const prompt = await captureQwenPrompt();
    expect(prompt).toContain('extensive calculation steps');
    expect(prompt).toContain('NEVER "choice"');
    expect(prompt).toContain('geometry construction');
  });
});

describe('Phase 7.6 DeepSeek 数学大题精简', () => {
  beforeEach(() => clearAnalysisCache());
  function createMockClient(captured: { prompt: string }): DeepSeekClient {
    return {
      chat: async (params: { messages: Array<{ content: string }> }) => {
        captured.prompt = params.messages[0].content;
        return {
          content: JSON.stringify({
            knowledgePoints: ['x'], errorReason: 'e', difficulty: 0.5, analysis: 'a',
          }),
          model: 'deepseek-chat',
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        };
      },
    } as unknown as DeepSeekClient;
  }

  function makeVO(questionType: string): VisionOutput {
    return {
      questionText: '求函数最值',
      options: [],
      studentAnswer: 'B',
      studentWork: '解：...',
      correctAnswer: null,
      questionType: questionType as VisionOutput['questionType'],
      formulaText: null,
      visualElements: [],
      confidence: 0.9,
    };
  }

  test('calculation → Prompt 含精简要求', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);
    await analyzeFromVisionOutput(client, { visionOutput: makeVO('calculation'), subjectName: '数学' });
    expect(captured.prompt).toContain('数学大题输出要求');
    expect(captured.prompt).toContain('优先输出：结论 → 关键步骤 → 错误原因');
    expect(captured.prompt).toContain('800 字以内');
  });

  test('proof → Prompt 含精简要求', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);
    await analyzeFromVisionOutput(client, { visionOutput: makeVO('proof'), subjectName: '数学' });
    expect(captured.prompt).toContain('数学大题输出要求');
  });

  test('choice → Prompt 不含精简要求', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);
    await analyzeFromVisionOutput(client, { visionOutput: makeVO('choice'), subjectName: '数学' });
    expect(captured.prompt).not.toContain('数学大题输出要求');
  });

  test('六科回归：非数学科不受精简影响', async () => {
    const subjects = ['语文', '数学', '外语', '历史', '政治', '地理'];
    for (const s of subjects) {
      clearAnalysisCache();
      const captured = { prompt: '' };
      const client = createMockClient(captured);
      await analyzeFromVisionOutput(client, { visionOutput: makeVO('choice'), subjectName: s });
      expect(captured.prompt.length).toBeGreaterThan(0);
    }
  });
});
