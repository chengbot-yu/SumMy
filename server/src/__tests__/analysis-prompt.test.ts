/**
 * server/src/__tests__/analysis-prompt.test.ts —— 多题分析 Prompt 分支测试。
 *
 * 验证：当 studentAnswer 和 studentAnswers 同时存在时，
 * buildVisionPrompt 必须使用 studentAnswers（多题模式），而非 studentAnswer（单题）。
 */

import type { DeepSeekClient } from '../deepseek/client';
import { analyzeFromVisionOutput } from '../deepseek/analysis';
import { clearAnalysisCache } from '../deepseek/analysisCache';
import type { VisionOutput } from '../vision/types';

/** Mock DeepSeekClient：捕获收到的 prompt 内容。 */
function createMockClient(captured: { prompt: string }): DeepSeekClient {
  return {
    chat: async (params: { messages: Array<{ content: string }> }) => {
      captured.prompt = params.messages[0].content;
      return {
        content: JSON.stringify({
          knowledgePoints: ['テスト'],
          errorReason: 'テスト',
          difficulty: 0.5,
          analysis: 'テスト',
        }),
        model: 'deepseek-chat',
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      };
    },
  } as unknown as DeepSeekClient;
}

/** 构造同时含单题和多题字段的 VisionOutput。 */
function makeMixedVisionOutput(): VisionOutput {
  return {
    questionText: '単一問題',
    options: [],
    studentAnswer: 'B', // 旧字段：单题答案
    studentWork: null,
    correctAnswer: null,
    questionType: 'grammar',
    formulaText: null,
    visualElements: [],
    confidence: 0.9,
    studentAnswers: [
      { questionNo: 41, answer: 'B' },
      { questionNo: 42, answer: 'A' },
      { questionNo: 43, answer: 'B' },
    ],
  };
}

describe('analyzeFromVisionOutput —— 多题/单题分支优先级', () => {
  beforeEach(() => clearAnalysisCache());
  test('同时存在 studentAnswer 与 studentAnswers 时，使用 studentAnswers（多题）', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);

    await analyzeFromVisionOutput(client, {
      visionOutput: makeMixedVisionOutput(),
      subjectName: '外语',
    });

    // 应进入"只有答案列表"分支：包含编号答案列表，不使用 studentAnswer=B
    expect(captured.prompt).toContain('学生答案列表：41.B  42.A  43.B');
    expect(captured.prompt).toContain('缺少题干和选项，无法进行逐题分析');
    // 不应出现单题的"学生答案：B"拼接
    expect(captured.prompt).not.toContain('题目文本：単一問題');
    expect(captured.prompt).not.toContain('学生答案：B');
  });

  test('questions 存在且含题干时，使用多题逐题分析分支', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);

    const vo: VisionOutput = {
      ...makeMixedVisionOutput(),
      questions: [
        { questionNo: 41, questionText: '第41題の文', options: [], studentAnswer: 'B' },
        { questionNo: 42, questionText: '第42題の文', options: [], studentAnswer: 'A' },
      ],
    };

    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' });

    expect(captured.prompt).toContain('第41题：');
    expect(captured.prompt).toContain('题干：第41題の文');
    expect(captured.prompt).toContain('第42题：');
    expect(captured.prompt).toContain('题干：第42題の文');
  });

  test('仅单题字段（无 studentAnswers/questions）时，使用单题模式', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);

    const vo: VisionOutput = {
      questionText: '単一問題文',
      options: [{ label: 'A', text: 'x' }],
      studentAnswer: 'C',
      studentWork: null,
      correctAnswer: null,
      questionType: 'grammar',
      formulaText: null,
      visualElements: [],
      confidence: 0.9,
    };

    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' });

    expect(captured.prompt).toContain('题目文本：単一問題文');
    expect(captured.prompt).toContain('学生答案：C');
  });

  test('多题 questions（10题）输入 → Prompt 明确输出单对象 → 返回合法 AnalysisOutput', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);

    const questions = Array.from({ length: 10 }, (_, i) => ({
      questionNo: 41 + i,
      questionText: `第${41 + i}題の文`,
      options: [],
      studentAnswer: 'A',
    }));

    const vo: VisionOutput = {
      questionText: '', // 多题时单题字段为空（Bug 场景）
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'reading',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      questions,
    };

    const result = await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' });

    // Prompt 必须明确"单对象 / 不要输出数组"
    expect(captured.prompt).toContain('整体分析对象');
    expect(captured.prompt).toContain('不要输出数组');
    // 必须包含全部 10 题题干
    expect(captured.prompt).toContain('第41題の文');
    expect(captured.prompt).toContain('第50題の文');

    // 返回合法 AnalysisOutput（单对象结构）
    expect(result.output).toEqual({
      knowledgePoints: ['テスト'],
      errorReason: 'テスト',
      difficulty: 0.5,
      analysis: 'テスト',
    });
    expect(result.model).toBe('deepseek-chat');
  });

  test('多题 questions（10题）输入 → Prompt 不包含"为每题分别输出"旧表述', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured);

    const questions = Array.from({ length: 10 }, (_, i) => ({
      questionNo: 41 + i,
      questionText: `第${41 + i}題の文`,
      options: [],
      studentAnswer: 'A',
    }));

    const vo: VisionOutput = {
      questionText: '',
      options: [],
      studentAnswer: null,
      studentWork: null,
      correctAnswer: null,
      questionType: 'reading',
      formulaText: null,
      visualElements: [],
      confidence: 0.8,
      questions,
    };

    await analyzeFromVisionOutput(client, { visionOutput: vo, subjectName: '外语' });

    expect(captured.prompt).not.toContain('为每题分别输出分析');
  });
});
