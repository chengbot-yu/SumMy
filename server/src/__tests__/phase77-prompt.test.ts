/**
 * server/src/__tests__/phase77-prompt.test.ts —— Phase 7.7 Prompt 结构识别规则测试。
 *
 * 覆盖：
 *   - Vision Prompt 含 EXAM STRUCTURE RECOGNITION RULES（区域分析）
 *   - 数学题型优先级（proof > calculation > graph_analysis > fill_blank > choice）
 *   - choice 严格条件（必须有多独立选项 + 明显圈选）
 */

import { QwenVisionProvider } from '../vision/QwenVisionProvider';
import { GeminiVisionProvider } from '../vision/GeminiVisionProvider';

const VALID_JSON = JSON.stringify({
  questionText: 'x', options: [], studentAnswer: null, studentWork: null,
  correctAnswer: null, questionType: 'choice', visualElements: [], confidence: 0.8,
});

async function capturePrompt(provider: QwenVisionProvider | GeminiVisionProvider): Promise<string> {
  let captured = '';
  const origFetch = global.fetch;
  global.fetch = jest.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse((init?.body as string) ?? '{}');
    // OpenAI 兼容格式（Qwen）
    if (body.messages) {
      captured = (body.messages[0].content[0] as { text: string }).text;
    }
    // Gemini 格式
    if (body.contents) {
      captured = (body.contents[0].parts[0] as { text: string }).text;
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: VALID_JSON } }],
        candidates: [{ content: { parts: [{ text: VALID_JSON }] } }],
        usage: {},
      }),
    } as unknown as Response;
  });
  try {
    await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
  } finally {
    global.fetch = origFetch;
  }
  return captured;
}

describe('Phase 7.7 Vision Prompt 结构识别', () => {
  test('Qwen Prompt 含五阶段识别流程', async () => {
    const prompt = await capturePrompt(new QwenVisionProvider({ apiKey: 'test' }));
    expect(prompt).toContain('FIVE-STAGE RECOGNITION PIPELINE');
    expect(prompt).toContain('阶段3 识别学生作答区域');
    expect(prompt).toContain('学生作答区域');
  });

  test('Qwen Prompt 含数学题型优先级', async () => {
    const prompt = await capturePrompt(new QwenVisionProvider({ apiKey: 'test' }));
    expect(prompt).toContain('proof > calculation > graph_analysis > fill_blank > choice');
    expect(prompt).toContain('禁止仅因看到 A/B/C/D 标签');
  });

  test('Qwen Prompt 含 choice 严格条件', async () => {
    const prompt = await capturePrompt(new QwenVisionProvider({ apiKey: 'test' }));
    expect(prompt).toContain('A question is "choice" ONLY IF');
    expect(prompt).toContain('学生存在明确选择行为');
  });

  test('Gemini Prompt 含五阶段识别流程', async () => {
    const prompt = await capturePrompt(new GeminiVisionProvider({ apiKey: 'test' }));
    expect(prompt).toContain('FIVE-STAGE RECOGNITION PIPELINE');
    expect(prompt).toContain('区域3');
  });

  test('Gemini Prompt 含数学题型优先级', async () => {
    const prompt = await capturePrompt(new GeminiVisionProvider({ apiKey: 'test' }));
    expect(prompt).toContain('proof > calculation > graph_analysis > fill_blank > choice');
  });
});
