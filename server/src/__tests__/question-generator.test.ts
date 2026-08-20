/**
 * server/src/__tests__/question-generator.test.ts —— AI 类似题生成测试（Phase 7.3）。
 *
 * 覆盖：
 *   - 六科学科 Prompt 注入（math/chinese/foreign/history/politics/geography）
 *   - JSON 解析成功
 *   - 非法输出处理（非 JSON / 缺 questionText / 缺 answer / 缺 explanation）
 *   - options 可选（null / 数组）
 *   - difficulty 兜底
 *   - 禁止复制原题（Prompt 含约束）
 */

import type { DeepSeekClient } from '../deepseek/client';
import { generateSimilarQuestionFromClient, validateGeneratedQuestion } from '../deepseek/questionGenerator';

/** Mock DeepSeekClient：捕获 prompt，返回可配置内容。 */
function createMockClient(captured: { prompt: string }, responseContent: string): DeepSeekClient {
  return {
    chat: async (params: { messages: Array<{ content: string }> }) => {
      captured.prompt = params.messages[0].content;
      return {
        content: responseContent,
        model: 'deepseek-chat',
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      };
    },
  } as unknown as DeepSeekClient;
}

const VALID_QUESTION_JSON = JSON.stringify({
  questionType: 'choice',
  questionText: '若函数 f(x)=x²-4x+3，则 f(x) 的最小值是？',
  options: [
    { label: 'A', text: '-1' },
    { label: 'B', text: '1' },
    { label: 'C', text: '3' },
    { label: 'D', text: '0' },
  ],
  answer: 'A',
  explanation: 'f(x)=(x-2)²-1，最小值 -1',
  difficulty: 0.6,
});

describe('questionGenerator —— 六科学科 Prompt', () => {
  const cases: Array<[string, string]> = [
    ['math', '数学：注重公式、函数、几何、图像与计算过程'],
    ['chinese', '语文：注重阅读理解、文言文、作文结构'],
    ['foreign', '外语：注重语法、阅读、词汇'],
    ['history', '历史：注重时间线、人物、事件因果'],
    ['politics', '政治：注重理论概念、材料分析、时政联系'],
    ['geography', '地理：注重地图、区域分析、图表、气候'],
  ];

  test.each(cases)('%s 学科注入对应指导', async (subjectId, guideFragment) => {
    const captured = { prompt: '' };
    const client = createMockClient(captured, VALID_QUESTION_JSON);
    await generateSimilarQuestionFromClient(client, {
      subjectId,
      knowledgePoint: '测试知识点',
    });
    expect(captured.prompt).toContain('测试知识点');
    expect(captured.prompt).toContain(guideFragment);
  });

  test('未知学科 → 默认指导兜底', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured, VALID_QUESTION_JSON);
    await generateSimilarQuestionFromClient(client, {
      subjectId: 'unknown_subject',
      knowledgePoint: 'x',
    });
    expect(captured.prompt).toContain('根据题目所属学科特点生成');
  });

  test('Prompt 含禁止复制原题约束', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured, VALID_QUESTION_JSON);
    await generateSimilarQuestionFromClient(client, {
      subjectId: 'math',
      knowledgePoint: '二次函数',
      sourceQuestion: '原题：求 f(x)=x² 最小值',
    });
    expect(captured.prompt).toContain('禁止直接复制原题');
    expect(captured.prompt).toContain('禁止仅修改几个数字伪造类似题');
    expect(captured.prompt).toContain('原题参考');
  });

  test('errorReason 传入用于设计干扰项', async () => {
    const captured = { prompt: '' };
    const client = createMockClient(captured, VALID_QUESTION_JSON);
    await generateSimilarQuestionFromClient(client, {
      subjectId: 'math',
      knowledgePoint: '二次函数',
      errorReason: '学生混淆了顶点式与一般式',
    });
    expect(captured.prompt).toContain('学生错误原因');
    expect(captured.prompt).toContain('学生混淆了顶点式与一般式');
  });
});

describe('validateGeneratedQuestion —— JSON 校验', () => {
  const base = { subjectId: 'math', knowledgePoint: '二次函数' };

  test('合法 JSON → 解析成功（含 options/difficulty）', () => {
    const result = validateGeneratedQuestion(VALID_QUESTION_JSON, base.subjectId, base.knowledgePoint);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.questionText).toContain('最小值');
      expect(result.output.options).toHaveLength(4);
      expect(result.output.answer).toBe('A');
      expect(result.output.difficulty).toBe(0.6);
      expect(result.output.subjectId).toBe('math');
      expect(result.output.knowledgePoint).toBe('二次函数');
      expect(result.output.id).toMatch(/^gen-/);
    }
  });

  test('options 为 null（无选项题型）→ 通过', () => {
    const json = JSON.stringify({
      questionType: 'calculation',
      questionText: '计算 ∫x²dx',
      options: null,
      answer: 'x³/3 + C',
      explanation: '幂函数积分公式',
      difficulty: 0.5,
    });
    const result = validateGeneratedQuestion(json, 'math', '微积分');
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.options).toBeNull();
  });

  test('非法 JSON → 失败', () => {
    const result = validateGeneratedQuestion('not-json{{{', base.subjectId, base.knowledgePoint);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('JSON');
  });

  test('缺 questionText → 失败', () => {
    const json = JSON.stringify({ answer: 'A', explanation: 'x', options: [] });
    const result = validateGeneratedQuestion(json, base.subjectId, base.knowledgePoint);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('questionText');
  });

  test('缺 answer → 失败', () => {
    const json = JSON.stringify({ questionText: '题', explanation: 'x', options: [] });
    const result = validateGeneratedQuestion(json, base.subjectId, base.knowledgePoint);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('answer');
  });

  test('缺 explanation → 失败', () => {
    const json = JSON.stringify({ questionText: '题', answer: 'A', options: [] });
    const result = validateGeneratedQuestion(json, base.subjectId, base.knowledgePoint);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('explanation');
  });

  test('difficulty 非法 → 兜底 0.5', () => {
    const json = JSON.stringify({
      questionText: '题', answer: 'A', explanation: 'x',
      options: [], difficulty: 5,
    });
    const result = validateGeneratedQuestion(json, base.subjectId, base.knowledgePoint);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.difficulty).toBe(0.5);
  });

  test('options 项缺 label → 失败', () => {
    const json = JSON.stringify({
      questionText: '题', answer: 'A', explanation: 'x',
      options: [{ text: '无label' }],
    });
    const result = validateGeneratedQuestion(json, base.subjectId, base.knowledgePoint);
    expect(result.valid).toBe(false);
  });
});
