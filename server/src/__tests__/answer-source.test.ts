/**
 * server/src/__tests__/answer-source.test.ts —— Phase 7.4 答案来源区分规则测试。
 *
 * 覆盖：
 *   - Qwen VISION_PROMPT 禁止把选项/印刷答案/解析当学生答案
 *   - 答案来源字段（answerSource / needsHumanReview / studentAnswerConfidence）
 *   - 标准答案禁止复制学生答案
 */

import { QwenVisionProvider } from '../vision/QwenVisionProvider';

const VALID_RESPONSE = {
  choices: [
    {
      message: {
        content: JSON.stringify({
          questionText: 'x',
          options: [],
          studentAnswer: null,
          studentWork: null,
          correctAnswer: null,
          questionType: 'choice',
          visualElements: [],
          confidence: 0.8,
        }),
      },
    },
  ],
  usage: {},
};

describe('Phase 7.4 Qwen VISION_PROMPT 答案来源规则', () => {
  test('Prompt 含禁止把选项/印刷答案/解析/示例/批改痕迹当学生答案', async () => {
    let capturedPrompt = '';
    const origFetch = global.fetch;
    global.fetch = jest.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse((init?.body as string) ?? '{}');
      capturedPrompt = (body.messages[0].content[0] as { text: string }).text;
      return {
        ok: true,
        status: 200,
        json: async () => VALID_RESPONSE,
      } as unknown as Response;
    });

    try {
      const provider = new QwenVisionProvider({ apiKey: 'test-key' });
      await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
    } finally {
      global.fetch = origFetch;
    }

    expect(capturedPrompt).toContain('studentAnswer MUST come ONLY from the student');
    expect(capturedPrompt).toContain('印刷答案');
    expect(capturedPrompt).toContain('参考答案');
    expect(capturedPrompt).toContain('解析文字');
    expect(capturedPrompt).toContain('示例答案');
    expect(capturedPrompt).toContain('批改痕迹');
  });

  test('Prompt 含三个新字段 schema（answerSource/needsHumanReview/studentAnswerConfidence）', async () => {
    let capturedPrompt = '';
    const origFetch = global.fetch;
    global.fetch = jest.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse((init?.body as string) ?? '{}');
      capturedPrompt = (body.messages[0].content[0] as { text: string }).text;
      return {
        ok: true,
        status: 200,
        json: async () => VALID_RESPONSE,
      } as unknown as Response;
    });

    try {
      const provider = new QwenVisionProvider({ apiKey: 'test-key' });
      await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
    } finally {
      global.fetch = origFetch;
    }

    expect(capturedPrompt).toContain('studentAnswerConfidence');
    expect(capturedPrompt).toContain('answerSource');
    expect(capturedPrompt).toContain('needsHumanReview');
    expect(capturedPrompt).toContain('handwriting | printed_choice | none | unknown');
    // Phase 9：无作答 → none（非 unknown），并禁止误报
    expect(capturedPrompt).toContain('STUDENT ANSWER DETECTION RULES');
    expect(capturedPrompt).toContain('answerSource="none"');
    expect(capturedPrompt).toContain('禁止将"没有学生作答"误报为 unknown');
    // Phase 9：选择题作答标记规则（红圈/勾选/涂黑/下划线 → 提取 A/B/C/D）
    expect(capturedPrompt).toContain('CHOICE MARKING RULES');
    expect(capturedPrompt).toContain('红圈圈选');
    expect(capturedPrompt).toContain('studentAnswer="B"');
  });

  test('Prompt 含标准答案禁止复制学生答案规则', async () => {
    let capturedPrompt = '';
    const origFetch = global.fetch;
    global.fetch = jest.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse((init?.body as string) ?? '{}');
      capturedPrompt = (body.messages[0].content[0] as { text: string }).text;
      return {
        ok: true,
        status: 200,
        json: async () => VALID_RESPONSE,
      } as unknown as Response;
    });

    try {
      const provider = new QwenVisionProvider({ apiKey: 'test-key' });
      await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
    } finally {
      global.fetch = origFetch;
    }

    expect(capturedPrompt).toContain('Never treat handwritten student work as the correct answer');
    expect(capturedPrompt).toContain('Never derive correctAnswer from the student');
  });
});
