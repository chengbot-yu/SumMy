/**
 * server/src/deepseek/questionGenerator.ts —— AI 类似题生成（Phase 7.3）。
 *
 * 根据学科注入指导，调用 DeepSeek 生成"同知识点、同能力层级、全新"的类似题。
 * 学科无关：六科（chinese/math/foreign/politics/history/geography）统一处理，
 * 按学科注入差异化指导（公式/材料/时间线等），无单科特判逻辑。
 *
 * 安全：API Key 只在 server 端；客户端不接触模型。
 */

import type { DeepSeekClient } from './client';

/** 生成类似题输入。 */
export interface GenerateQuestionInput {
  subjectId: string;
  knowledgePoint: string;
  difficulty?: number;
  sourceQuestion?: string;
  errorReason?: string;
}

/** 生成的题目。 */
export interface GeneratedQuestionOutput {
  id: string;
  subjectId: string;
  knowledgePoint: string;
  questionType: string;
  questionText: string;
  options: Array<{ label: string; text: string }> | null;
  answer: string;
  explanation: string;
  difficulty: number;
}

/** 学科 → 生成指导（展示性注入，非单科逻辑分支）。 */
const SUBJECT_GUIDES: Record<string, string> = {
  math: '数学：注重公式、函数、几何、图像与计算过程；题目应包含具体数值与推导。',
  chinese: '语文：注重阅读理解、文言文、作文结构；题目基于文本材料或语言运用。',
  foreign: '外语：注重语法、阅读、词汇；题目可用日语、英语或其他外语，保持原文语言。',
  history: '历史：注重时间线、人物、事件因果；题目基于史实与材料分析。',
  politics: '政治：注重理论概念、材料分析、时政联系；题目结合教材原理。',
  geography: '地理：注重地图、区域分析、图表、气候；题目包含地理要素。',
};

/** 默认指导（未知学科兜底）。 */
const DEFAULT_GUIDE = '根据题目所属学科特点生成，保持知识点的准确性与适当难度。';

/** 生成题目 Prompt。 */
function buildQuestionPrompt(input: GenerateQuestionInput): string {
  const guide = SUBJECT_GUIDES[input.subjectId] ?? DEFAULT_GUIDE;
  const difficulty = input.difficulty ?? 0.5;
  const sourceSection = input.sourceQuestion
    ? `\n原题参考：\n${input.sourceQuestion}`
    : '';
  const errorSection = input.errorReason
    ? `\n学生错误原因（可用于设计干扰项）：\n${input.errorReason}`
    : '';

  return `你是一位高考各学科的命题教师。请根据以下要求生成一道"类似题"。

要求：
- 知识点：${input.knowledgePoint}
- 学科：${input.subjectId}
- 目标难度：${difficulty}（0-1）
- ${guide}

命题约束：
- 必须与给定知识点一致
- 必须是全新题目，禁止直接复制原题，禁止仅修改几个数字伪造类似题
- 能力层级与原题相当（同难度区间）
- 选项（若有）必须有且仅有一个正确答案
- 正确答案与解析必须基于学科内容准确生成，禁止臆造

${sourceSection}${errorSection}

请严格按照以下 JSON 格式输出，不要输出任何其他内容：
{
  "questionType": "choice | fill_blank | calculation | proof | reading | material_analysis | other",
  "questionText": "完整题目内容",
  "options": [{ "label": "A", "text": "选项内容" }],
  "answer": "正确答案（填空/简答则写答案内容）",
  "explanation": "解析（中文，说明为什么正确）",
  "difficulty": 0.5
}

注意：
- 只输出 JSON，不要输出其他内容
- 题目文本使用学科原始语言（数学用数学符号、外语用对应语言、语文/历史/政治/地理用中文）
- options 可以是 null（无选项题型）
- 禁止编造不存在的史实、公式、地理数据`;
}

/** 校验 DeepSeek 返回的题目 JSON。 */
export function validateGeneratedQuestion(
  content: string,
  subjectId: string,
  knowledgePoint: string,
): { valid: true; output: GeneratedQuestionOutput } | { valid: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { valid: false, error: 'JSON 解析失败' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: '响应不是有效 JSON 对象' };
  }
  const obj = parsed as Record<string, unknown>;

  if (typeof obj.questionText !== 'string' || obj.questionText.trim().length === 0) {
    return { valid: false, error: '缺少 questionText' };
  }
  if (typeof obj.answer !== 'string' || obj.answer.trim().length === 0) {
    return { valid: false, error: '缺少 answer' };
  }
  if (typeof obj.explanation !== 'string' || obj.explanation.trim().length === 0) {
    return { valid: false, error: '缺少 explanation' };
  }

  // options 可选：存在时必须是数组
  let options: Array<{ label: string; text: string }> | null = null;
  if (obj.options !== undefined && obj.options !== null) {
    if (!Array.isArray(obj.options)) {
      return { valid: false, error: 'options 必须是数组或 null' };
    }
    options = [];
    for (const o of obj.options) {
      const item = o as Record<string, unknown>;
      if (typeof item?.label !== 'string' || typeof item?.text !== 'string') {
        return { valid: false, error: 'options 项缺少 label 或 text' };
      }
      options.push({ label: item.label, text: item.text });
    }
  }

  const difficulty =
    typeof obj.difficulty === 'number' && obj.difficulty >= 0 && obj.difficulty <= 1
      ? obj.difficulty
      : 0.5;

  return {
    valid: true,
    output: {
      id: `gen-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      subjectId,
      knowledgePoint,
      questionType: typeof obj.questionType === 'string' ? obj.questionType : 'other',
      questionText: obj.questionText,
      options,
      answer: obj.answer,
      explanation: obj.explanation,
      difficulty,
    },
  };
}

/** 执行类似题生成。 */
export async function generateSimilarQuestionFromClient(
  client: DeepSeekClient,
  input: GenerateQuestionInput,
): Promise<GeneratedQuestionOutput> {
  const prompt = buildQuestionPrompt(input);

  const response = await client.chat({
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 2048,
    temperature: 0.7,
  });

  const validation = validateGeneratedQuestion(response.content, input.subjectId, input.knowledgePoint);
  if (!validation.valid) {
    throw new Error(`INVALID_AI_RESPONSE: ${validation.error}`);
  }

  return validation.output;
}