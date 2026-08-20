/**
 * server/src/__tests__/vision-fallback.test.ts —— Qwen Vision 三级 fallback 测试（Phase 7.5）。
 *
 * 覆盖：
 *   1. 第一次成功 → 直接返回
 *   2. 第一次失败、第二次成功 → fallback 正常
 *   3. 三次失败 → 返回安全结果（needsHumanReview=true，不抛错）
 *   4. 安全结果结构完整
 */

import { QwenVisionProvider } from '../vision/QwenVisionProvider';

const VALID_JSON = JSON.stringify({
  questionText: '题干',
  options: [],
  studentAnswer: 'B',
  studentWork: null,
  correctAnswer: null,
  questionType: 'choice',
  visualElements: [],
  confidence: 0.9,
});

function makeResponse(content: string, ok = true) {
  return {
    ok,
    status: ok ? 200 : 500,
    json: async () => ({ choices: [{ message: { content } }], usage: {} }),
    text: async () => (ok ? '' : 'server error'),
  } as unknown as Response;
}

describe('QwenVisionProvider 三级 fallback', () => {
  test('测试4：第一次成功 → 直接返回结果', async () => {
    const origFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue(makeResponse(VALID_JSON));

    try {
      const provider = new QwenVisionProvider({ apiKey: 'test' });
      const result = await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
      expect(result.output.questionText).toBe('题干');
      expect(result.output.needsHumanReview).toBeUndefined();
      // 只调用一次（第一级成功，无 fallback）
      expect(global.fetch).toHaveBeenCalledTimes(1);
    } finally {
      global.fetch = origFetch;
    }
  });

  test('测试4b：第一次失败、第二次成功 → fallback 正常', async () => {
    const origFetch = global.fetch;
    let callCount = 0;
    global.fetch = jest.fn().mockImplementation(async () => {
      callCount += 1;
      if (callCount === 1) throw new Error('TIMEOUT: network');
      return makeResponse(VALID_JSON);
    });

    try {
      const provider = new QwenVisionProvider({ apiKey: 'test' });
      const result = await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
      expect(result.output.questionText).toBe('题干');
      // 简化结果补安全标记
      expect(result.output.needsHumanReview).toBe(true);
      expect(callCount).toBe(2);
    } finally {
      global.fetch = origFetch;
    }
  });

  test('测试5：三次失败 → 返回安全结果（needsHumanReview=true，不抛错）', async () => {
    const origFetch = global.fetch;
    let callCount = 0;
    global.fetch = jest.fn().mockImplementation(async () => {
      callCount += 1;
      throw new Error(`fail ${callCount}`);
    });

    try {
      const provider = new QwenVisionProvider({ apiKey: 'test' });
      const result = await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
      expect(callCount).toBe(2); // 完整 + 简化各 1 次
      expect(result.output.needsHumanReview).toBe(true);
      expect(result.output.answerSource).toBe('unknown');
      expect(result.output.studentAnswerConfidence).toBe(0);
      expect(result.output.questionType).toBe('other');
      expect(result.output.studentAnswer).toBe('');
    } finally {
      global.fetch = origFetch;
    }
  });

  test('测试5b：HTTP 500 也触发 fallback', async () => {
    const origFetch = global.fetch;
    let callCount = 0;
    global.fetch = jest.fn().mockImplementation(async () => {
      callCount += 1;
      if (callCount === 1) return makeResponse('', false);
      return makeResponse(VALID_JSON);
    });

    try {
      const provider = new QwenVisionProvider({ apiKey: 'test' });
      const result = await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
      expect(result.output.questionText).toBe('题干');
      expect(callCount).toBe(2);
    } finally {
      global.fetch = origFetch;
    }
  });
});

describe('QwenVisionProvider —— JSON 容错与 confidence 转换（稳定性修复）', () => {
  async function runOnce(content: string): Promise<{ result: Awaited<ReturnType<QwenVisionProvider['recognize']>>; callCount: number }> {
    const origFetch = global.fetch;
    const mockFetch = jest.fn().mockResolvedValue(makeResponse(content));
    global.fetch = mockFetch;
    try {
      const provider = new QwenVisionProvider({ apiKey: 'test' });
      const result = await provider.recognize({ imageBase64: 'x', mimeType: 'image/jpeg' });
      return { result, callCount: mockFetch.mock.calls.length };
    } finally {
      global.fetch = origFetch;
    }
  }

  test('```json 代码块包裹 → 解析成功', async () => {
    const { result, callCount } = await runOnce('```json\n' + VALID_JSON + '\n```');
    expect(result.output.questionText).toBe('题干');
    expect(callCount).toBe(1); // 第一级成功
  });

  test('纯 ``` 代码块包裹 → 解析成功', async () => {
    const { result } = await runOnce('```\n' + VALID_JSON + '\n```');
    expect(result.output.questionText).toBe('题干');
  });

  test('JSON 前后带说明文字 → 解析成功', async () => {
    const { result } = await runOnce('以下是识别结果：\n' + VALID_JSON + '\n识别完成。');
    expect(result.output.questionText).toBe('题干');
  });

  test('说明文字 + 代码块混合 → 解析成功', async () => {
    const { result } = await runOnce('识别结果如下：\n```json\n' + VALID_JSON + '\n```\n如有问题请指正。');
    expect(result.output.questionText).toBe('题干');
  });

  test('多余空格/换行 → 解析成功', async () => {
    const { result } = await runOnce('  \n  ' + VALID_JSON + '  \n  ');
    expect(result.output.questionText).toBe('题干');
  });

  test('confidence 为字符串 "0.92" → 转换为 number 0.92', async () => {
    const content = JSON.stringify({ ...JSON.parse(VALID_JSON), confidence: '0.92' });
    const { result } = await runOnce(content);
    expect(result.output.confidence).toBe(0.92);
  });

  test('confidence 为百分比 92 → 转换为 0.92', async () => {
    const content = JSON.stringify({ ...JSON.parse(VALID_JSON), confidence: 92 });
    const { result } = await runOnce(content);
    expect(result.output.confidence).toBe(0.92);
  });

  test('confidence 为字符串 "85%" → 无法转换（含%）→ 触发 fallback，最终安全结果不崩溃', async () => {
    const content = JSON.stringify({ ...JSON.parse(VALID_JSON), confidence: '85%' });
    const { result } = await runOnce(content);
    // 85% 非法 → 两级都失败 → 安全结果
    expect(result.output.needsHumanReview).toBe(true);
    expect(result.output.confidence).toBe(0);
    expect(result.output.recognitionWarnings?.some((w) => w.includes('识别失败'))).toBe(true);
  });

  test('confidence 为 null → 非法（保持失败语义，流程不崩溃）', async () => {
    const content = JSON.stringify({ ...JSON.parse(VALID_JSON), confidence: null });
    const { result } = await runOnce(content);
    expect(result.output.needsHumanReview).toBe(true);
    expect(result.output.confidence).toBe(0);
  });

  test('confidence 为正常数字 0.92 → 保持原值', async () => {
    const content = JSON.stringify({ ...JSON.parse(VALID_JSON), confidence: 0.92 });
    const { result } = await runOnce(content);
    expect(result.output.confidence).toBe(0.92);
  });

  test('confidence 为字符串 "abc" → 非法（无法转换，保持失败语义）', async () => {
    const content = JSON.stringify({ ...JSON.parse(VALID_JSON), confidence: 'abc' });
    const { result } = await runOnce(content);
    expect(result.output.needsHumanReview).toBe(true);
    expect(result.output.confidence).toBe(0);
  });
});
