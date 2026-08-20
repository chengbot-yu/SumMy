/**
 * server/src/__tests__/answer-isolation.test.ts —— Phase 7.3.1 答案隔离 + 数学大题识别测试。
 *
 * 覆盖：
 *   - 数学大题识别（math_subjective Prompt 规则）
 *   - 答案隔离（studentAnswer 不猜测 / correctAnswer 重新推导）
 *   - correctAnswer 校验（可选 + 字符串）
 *   - 六科回归（学科指导不破坏）
 */

import type { DeepSeekClient } from '../deepseek/client';
import { analyzeFromVisionOutput, validateAnalysisJson } from '../deepseek/analysis';
import { clearAnalysisCache } from '../deepseek/analysisCache';
import type { VisionOutput } from '../vision/types';

/** Mock DeepSeekClient：捕获 prompt。 */
function createMockClient(captured: { prompt: string }): DeepSeekClient {
  return {
    chat: async (params: { messages: Array<{ content: string }> }) => {
      captured.prompt = params.messages[0].content;
      return {
        content: JSON.stringify({
          knowledgePoints: ['测试'],
          errorReason: '测试错误',
          difficulty: 0.5,
          analysis: '测试解析',
          correctAnswer: '正确答案',
        }),
        model: 'deepseek-chat',
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      };
    },
  } as unknown as DeepSeekClient;
}

function makeMathSubjectiveVO(): VisionOutput {
  return {
    questionText: '求函数 f(x)=x²-4x+3 的最小值',
    options: [],
    studentAnswer: null,
    studentWork: '解：f(x)=(x-2)²-1，故最小值为 -1',
    correctAnswer: null,
    questionType: 'math_subjective',
    formulaText: 'f(x)=(x-2)²-1',
    visualElements: [],
    confidence: 0.9,
  };
}

describe('答案隔离（DeepSeek Prompt）', () => {
  beforeEach(() => clearAnalysisCache());
  test('Prompt 含"学生答案只是待评价对象"强规则', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);
    await analyzeFromVisionOutput(client, { visionOutput: makeMathSubjectiveVO(), subjectName: '数学' });
    expect(captured.prompt).toContain('学生答案只是待评价对象');
    expect(captured.prompt).toContain('禁止把学生答案当作标准答案');
  });

  test('Prompt 含 correctAnswer 字段 + 重新推导约束', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);
    await analyzeFromVisionOutput(client, { visionOutput: makeMathSubjectiveVO(), subjectName: '数学' });
    expect(captured.prompt).toContain('correctAnswer');
    expect(captured.prompt).toContain('禁止复制学生答案');
    expect(captured.prompt).toContain('无法确定，需要人工确认');
  });

  test('数学主观题 Prompt 含 math_subjective 题型', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);
    await analyzeFromVisionOutput(client, { visionOutput: makeMathSubjectiveVO(), subjectName: '数学' });
    expect(captured.prompt).toContain('math_subjective');
  });
});

describe('correctAnswer 校验', () => {
  const base = {
    knowledgePoints: ['知识点'],
    errorReason: '错误原因',
    difficulty: 0.5,
    analysis: '解析内容',
  };

  test('correctAnswer 存在 → 解析透传', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, correctAnswer: 'x=2' }));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.correctAnswer).toBe('x=2');
  });

  test('correctAnswer 缺失 → 不失败（可选）', () => {
    const result = validateAnalysisJson(JSON.stringify(base));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.correctAnswer).toBeUndefined();
  });

  test('correctAnswer 为"无法确定，需要人工确认" → 合法字符串', () => {
    const result = validateAnalysisJson(
      JSON.stringify({ ...base, correctAnswer: '无法确定，需要人工确认' }),
    );
    expect(result.valid).toBe(true);
  });

  test('correctAnswer 非字符串 → 失败', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, correctAnswer: 42 }));
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('correctAnswer');
  });
});

describe('六科回归（答案隔离不破坏学科）', () => {
  beforeEach(() => clearAnalysisCache());
  test('六科 Prompt 均含答案隔离规则', async () => {
    const subjects = ['语文', '数学', '外语', '历史', '政治', '地理'];
    for (const s of subjects) {
      clearAnalysisCache();
      const captured = { prompt: '' };
      const client = createMockClient(captured);
      await analyzeFromVisionOutput(client, { visionOutput: makeMathSubjectiveVO(), subjectName: s });
      expect(captured.prompt).toContain('学生答案只是待评价对象');
      expect(captured.prompt).toContain('禁止复制学生答案');
    }
  });
});
