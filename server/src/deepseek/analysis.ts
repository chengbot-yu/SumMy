/**
 * server/src/deepseek/analysis.ts —— 错题分析 Prompt + JSON 校验。
 *
 * 高考日语错题分析：将题目文本发送给 DeepSeek，返回结构化 JSON。
 * Model A（视觉/OCR）在 Phase 4.1 跳过，直接使用已有题目文本。
 */

import type { DeepSeekClient } from './client';
import type { VisionOutput } from '../vision/types';
import { buildAnalysisCacheKey, getCachedAnalysis, setCachedAnalysis, hashPrompt } from './analysisCache';

/** 结构化知识点（Phase 6.1 新增，可选）。 */
export interface StructuredKnowledgePoint {
  name: string;
  category?: string;      // 如 grammar / vocabulary / reading
  confidence?: number;    // 0-1
}

/** errorReason 安全长度上限（保留原限制，防止无限增长）。 */
export const ERROR_REASON_MAX_LENGTH = 500;

/** 截断标记，用于保留前后有效信息。 */
export const ERROR_REASON_TRUNCATE_MARKER = '…[已截断]…';

/**
 * 安全截断 errorReason：
 * 超过上限时保留开头主体 + 结尾关键信息，中间用标记连接。
 * 返回的字符串长度不超过 ERROR_REASON_MAX_LENGTH。
 */
export function truncateErrorReason(reason: string): string {
  if (reason.length <= ERROR_REASON_MAX_LENGTH) return reason;

  const marker = ERROR_REASON_TRUNCATE_MARKER;
  const tailLength = Math.min(120, Math.floor((ERROR_REASON_MAX_LENGTH - marker.length) / 3));
  const headLength = ERROR_REASON_MAX_LENGTH - marker.length - tailLength;
  return `${reason.slice(0, headLength)}${marker}${reason.slice(-tailLength)}`;
}

/** DeepSeek 结构化分析输出。 */
export interface AnalysisOutput {
  /** 旧字段（保留，兼容历史数据）：知识点名称数组。 */
  knowledgePoints: string[];
  errorReason: string;
  difficulty: number;
  analysis: string;

  // ── Phase 6.1 新增（全部可选，缺省时不影响旧逻辑）──
  /** 结构化知识点（含分类/置信度）。 */
  structuredKnowledgePoints?: StructuredKnowledgePoint[];
  /** 错误模式（如 ["助词混淆", "长句理解不足"]）。 */
  errorPatterns?: string[];
  /** 学习建议摘要。 */
  learningSummary?: string;

  // ── Phase 6.2 新增（全部可选，多学科支持）──
  /** 学科（如 japanese/chinese/math/history/politics/geography）。 */
  subject?: string;
  /** 题型（如 math→calculation/proof、chinese→modern_reading 等）。 */
  questionType?: string;

  // ── Phase 7.3.1 新增（可选）：标准答案（必须重新推导，禁止复制学生答案）──
  /** 标准答案（重新推导；无法确定时为"无法确定，需要人工确认"）。 */
  correctAnswer?: string;

  // ── Phase 8.2 新增（全部可选，增强分析质量）──
  /** 简短总结。 */
  summary?: string;
  /** 正确解法。 */
  solution?: string;
  /** 避免方法（如何避免再错）。 */
  avoidMethod?: string;
  /** 推荐训练方向。 */
  nextTraining?: string;
  // ── Phase 8.1 新增（错误证据）──
  /** 错误证据（具体位置+原因+证据）。 */
  errorEvidence?: Array<{ location: string; reason: string; evidence: string }>;
}

/** 分析请求参数（Phase 4.1 文本模式）。 */
export interface AnalyzeParams {
  title: string;
  subjectName: string;
}

/** 分析请求参数（Phase 4.2 Vision 模式）。 */
export interface AnalyzeFromVisionParams {
  visionOutput: VisionOutput;
  subjectName: string;
}

/** Phase 8.3：Prompt 版本（A/B 测试用）。v1 = 生产默认，v2 = 强化版。 */
export type AnalysisPromptVersion = 'v1' | 'v2';

/** 当前生产 Prompt 版本（缺省 v1）。 */
export const ANALYSIS_PROMPT_VERSION: AnalysisPromptVersion = 'v1';

/** Phase 8.3：v2 强化指令（证据逐字引用/禁止空泛/solution 分步/avoidMethod 可执行）。 */
function buildV2StrengtheningRules(): string {
  return `

Phase 8.3 v2 Prompt 强化要求（必读）：
- errorEvidence：每项必须逐字引用学生答案/解题过程中的原文作为 evidence（禁止改写或编造）；location 必须具体到步骤（如"第二步移项"）；reason 必须说明具体原因（禁止"因为粗心""知识点不足"等空泛描述）。
- solution：必须分步骤列出（第1步/第2步…），每步说明依据。
- avoidMethod：必须给出可执行的具体操作（如"先化简再代入，注意符号变化"），禁止"多练习""认真学习"等空泛建议。
- correctAnswer：必须重新推导并给出简要推导依据。`;
}

/** 分析结果。 */
export interface AnalyzeResult {
  output: AnalysisOutput;
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  /** Phase 9.6：校验过程中的非阻断警告（如 errorReason 超长已截断）。 */
  warnings?: string[];
}

/** 构建分析 Prompt。 */
function buildPrompt(title: string, subjectName: string): string {
  return `你是一位专业的${subjectName}教师。请根据题目所属学科进行分析。请分析以下错题。

题目文本：
${title}

请严格按照以下 JSON 格式输出，不要输出任何其他内容：
{
  "knowledgePoints": ["知识点1", "知识点2"],
  "errorReason": "错误原因（中文，不超过500字）",
  "difficulty": 0.5,
  "analysis": "详细解析（中文，不超过2000字）",
  "subject": "math",
  "questionType": "calculation",
  "correctAnswer": "标准答案（重新推导）",
  "summary": "简短总结（1-2句）",
  "solution": "正确解法（关键步骤）",
  "avoidMethod": "避免方法（如何避免再错）",
  "nextTraining": "推荐训练方向",
  "errorEvidence": [
    { "location": "错误位置（如第二步积分换元）", "reason": "错误原因", "evidence": "学生写出的具体步骤" }
  ],
  "structuredKnowledgePoints": [
    { "name": "二次函数最值问题", "category": "method", "confidence": 0.9 }
  ],
  "errorPatterns": ["混淆函数单调性与最值的关系"],
  "learningSummary": "当前主要问题集中在函数图像分析，需要加强数形结合训练。"
}

要求：
1. knowledgePoints：1-10个知识点名称，数组格式
2. errorReason：分析学生为什么做错，中文解释
3. difficulty：难度评分 0-1（0=基础，1=极难）
4. analysis：详细的解题思路和正确解法，中文讲解
5. structuredKnowledgePoints：1-10项，每项含 name（知识点名称）、category（通用分类：concept/formula/method/memory/reading/reasoning/calculation/experiment/map_analysis）、confidence（0-1，置信度）。必须基于题干与解析内容生成，禁止根据不存在的信息推断。
6. errorPatterns：描述学生错误模式（如 "混淆函数单调性与最值的关系"、"阅读中忽略指代关系"）。必须是模式描述，不要写 "第26题错误" 这类单题表述。
7. learningSummary：简短学习建议。
8. subject：本题所属学科（japanese/chinese/math/history/politics/geography 等）。
9. questionType：本题题型（如 math→choice/fill_blank/proof/calculation/graph_analysis/math_subjective；chinese→modern_reading/classical_chinese/poetry/composition；history/politics→material_analysis；geography→map_analysis/climate 等）。
10. correctAnswer：标准答案，必须基于题干与解析重新推导，禁止复制学生答案。若无法从题干确定，则输出"无法确定，需要人工确认"。
11. summary：简短总结（1-2句概括本题考查点与学生错误）。
12. solution：正确解法（关键步骤，数学需指出具体计算步骤）。
13. avoidMethod：避免方法（针对本错误的可操作建议，如"先化简再代入"）。
14. nextTraining：推荐训练方向（如"强化二次函数图像平移练习"）。
15. errorEvidence：错误证据数组（每项含 location 错误位置、reason 错误原因、evidence 学生实际写出的步骤；必须引用学生答案/解题过程中的真实内容，禁止编造）。

注意：
- 只输出 JSON，不要输出其他内容
- 所有文本使用中文
- 学生答案只是待评价对象，禁止把学生答案当作标准答案
- 根据题目所属学科进行分析：数学侧重公式/函数/几何/图像/计算过程；语文侧重原文材料/文言文/作文；历史侧重年份/人物/事件关系/因果关系；政治侧重理论概念/材料分析/时政联系；地理侧重地图/经纬度/图表/区域分析；日语侧重语法/词汇/阅读/听力
- 如果题目信息不完整，基于已有信息尽力分析`;
}

/**
 * 从 DeepSeek 原始响应中提取 JSON 内容（统一 JSON 清洗，DeepSeek 分析链唯一入口）。
 *
 * 处理：```json / ``` 代码块包裹、JSON 前后普通说明文字。
 * 策略：截取第一个 "{" 到最后一个 "}" 之间的内容（纯 JSON 时结果与原样一致）。
 * 所有进入 validateAnalysisJson 的 DeepSeek 输出必须经此函数统一清洗。
 */
export function extractJsonFromText(content: string): string {
  const trimmed = content.trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) {
    return trimmed; // 无有效 JSON 边界，交由 JSON.parse 报错
  }
  return trimmed.slice(firstBrace, lastBrace + 1);
}

/**
 * 诊断：打印 DeepSeek 原始输出结构（仅诊断，不影响逻辑）。
 * 输出完整长度、前/后 500 字符、JSON 边界与截断检测。
 */
function debugRawDeepSeekOutput(content: string): void {
  const trimmed = content.trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  console.log(`[DEEPSEEK_RAW_OUTPUT] content_length=${content.length}`);
  console.log(`[DEEPSEEK_RAW_OUTPUT] head=${content.slice(0, 500)}`);
  console.log(`[DEEPSEEK_RAW_OUTPUT] tail=${content.slice(-500)}`);
  console.log(`[DEEPSEEK_RAW_OUTPUT] trimmed_starts_with_brace=${trimmed.startsWith('{')}`);
  console.log(`[DEEPSEEK_RAW_OUTPUT] trimmed_ends_with_brace=${trimmed.endsWith('}')}`);
  console.log(`[DEEPSEEK_RAW_OUTPUT] has_triple_backtick=${content.includes('```')}`);
  console.log(`[DEEPSEEK_RAW_OUTPUT] first_brace_index=${firstBrace} last_brace_index=${lastBrace}`);
  if (lastBrace !== -1 && lastBrace < trimmed.length - 1) {
    console.log(`[DEEPSEEK_RAW_OUTPUT] after_last_brace=${JSON.stringify(trimmed.slice(lastBrace + 1, lastBrace + 51))}`);
  }
}

/** 校验 JSON 响应（统一流程：extractJsonFromText → JSON.parse → 字段校验）。 */
export function validateAnalysisJson(content: string): { valid: true; output: AnalysisOutput; warnings?: string[] } | { valid: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonFromText(content));
  } catch {
    return { valid: false, error: 'JSON 解析失败' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: '响应不是有效 JSON 对象' };
  }

  const obj = parsed as Record<string, unknown>;
  const warnings: string[] = [];

  // knowledgePoints
  if (!Array.isArray(obj.knowledgePoints)) {
    return { valid: false, error: '缺少 knowledgePoints 数组' };
  }
  if (obj.knowledgePoints.length < 1 || obj.knowledgePoints.length > 10) {
    return { valid: false, error: 'knowledgePoints 必须包含 1-10 项' };
  }
  if (!obj.knowledgePoints.every((kp) => typeof kp === 'string')) {
    return { valid: false, error: 'knowledgePoints 中存在非字符串项' };
  }

  // errorReason（Phase 9.6：超长不再使整题失败，改为安全截断 + warning）
  if (typeof obj.errorReason !== 'string' || obj.errorReason.length === 0) {
    return { valid: false, error: '缺少 errorReason 或为空' };
  }
  let errorReason = obj.errorReason;
  if (errorReason.length > ERROR_REASON_MAX_LENGTH) {
    const originalLength = errorReason.length;
    errorReason = truncateErrorReason(errorReason);
    const warning = `errorReason 超过 ${ERROR_REASON_MAX_LENGTH} 字符（原长度 ${originalLength}），已安全截断`;
    warnings.push(warning);
    console.warn(`[ANALYSIS_VALIDATION] ${warning}`);
  }

  // difficulty
  if (typeof obj.difficulty !== 'number' || obj.difficulty < 0 || obj.difficulty > 1) {
    return { valid: false, error: 'difficulty 必须是 0-1 之间的数字' };
  }

  // analysis
  if (typeof obj.analysis !== 'string' || obj.analysis.length === 0) {
    return { valid: false, error: '缺少 analysis 或为空' };
  }
  if (obj.analysis.length > 2000) {
    return { valid: false, error: 'analysis 超过 2000 字符' };
  }

  // ── Phase 6.1 新增字段（全部可选，缺失不失败）──

  // structuredKnowledgePoints：可选；存在时必须是对象数组
  let structuredKnowledgePoints: StructuredKnowledgePoint[] | undefined;
  if (obj.structuredKnowledgePoints !== undefined) {
    if (!Array.isArray(obj.structuredKnowledgePoints)) {
      return { valid: false, error: 'structuredKnowledgePoints 必须是数组' };
    }
    structuredKnowledgePoints = [];
    for (const item of obj.structuredKnowledgePoints) {
      const it = item as Record<string, unknown>;
      if (!it || typeof it.name !== 'string' || it.name.length === 0) {
        return { valid: false, error: 'structuredKnowledgePoints 项缺少 name' };
      }
      const category = typeof it.category === 'string' ? it.category : undefined;
      const confidence = typeof it.confidence === 'number' ? it.confidence : undefined;
      if (confidence !== undefined && (confidence < 0 || confidence > 1)) {
        return { valid: false, error: 'structuredKnowledgePoints confidence 必须在 0-1 之间' };
      }
      structuredKnowledgePoints.push({ name: it.name, category, confidence });
    }
  }

  // errorPatterns：可选；存在时必须是字符串数组
  let errorPatterns: string[] | undefined;
  if (obj.errorPatterns !== undefined) {
    if (!Array.isArray(obj.errorPatterns)) {
      return { valid: false, error: 'errorPatterns 必须是数组' };
    }
    if (!obj.errorPatterns.every((ep) => typeof ep === 'string')) {
      return { valid: false, error: 'errorPatterns 中存在非字符串项' };
    }
    errorPatterns = obj.errorPatterns as string[];
  }

  // learningSummary：可选；存在时必须是字符串
  let learningSummary: string | undefined;
  if (obj.learningSummary !== undefined) {
    if (typeof obj.learningSummary !== 'string') {
      return { valid: false, error: 'learningSummary 必须是字符串' };
    }
    learningSummary = obj.learningSummary;
  }

  // ── Phase 6.2 新增：subject / questionType（可选，存在时必须是字符串）──
  let subject: string | undefined;
  if (obj.subject !== undefined) {
    if (typeof obj.subject !== 'string') {
      return { valid: false, error: 'subject 必须是字符串' };
    }
    subject = obj.subject;
  }

  let questionType: string | undefined;
  if (obj.questionType !== undefined) {
    if (typeof obj.questionType !== 'string') {
      return { valid: false, error: 'questionType 必须是字符串' };
    }
    questionType = obj.questionType;
  }

  // ── Phase 7.3.1 新增：correctAnswer（可选，存在时必须是字符串）──
  let correctAnswer: string | undefined;
  if (obj.correctAnswer !== undefined) {
    if (typeof obj.correctAnswer !== 'string') {
      return { valid: false, error: 'correctAnswer 必须是字符串' };
    }
    correctAnswer = obj.correctAnswer;
  }

  // ── Phase 8.1 新增：errorEvidence（可选，存在时必须是对象数组）──
  let errorEvidence: Array<{ location: string; reason: string; evidence: string }> | undefined;
  if (obj.errorEvidence !== undefined) {
    if (!Array.isArray(obj.errorEvidence)) {
      return { valid: false, error: 'errorEvidence 必须是数组' };
    }
    errorEvidence = [];
    for (const item of obj.errorEvidence) {
      const e = item as Record<string, unknown>;
      if (typeof e?.location !== 'string' || typeof e?.reason !== 'string' || typeof e?.evidence !== 'string') {
        return { valid: false, error: 'errorEvidence 项缺少 location/reason/evidence' };
      }
      errorEvidence.push({ location: e.location, reason: e.reason, evidence: e.evidence });
    }
  }

  // ── Phase 8.2 新增：summary/solution/avoidMethod/nextTraining（可选字符串）──
  const optionalStrings: Array<[string, (v: string) => void]> = [
    ['summary', (v) => { summary = v; }],
    ['solution', (v) => { solution = v; }],
    ['avoidMethod', (v) => { avoidMethod = v; }],
    ['nextTraining', (v) => { nextTraining = v; }],
  ];
  let summary: string | undefined;
  let solution: string | undefined;
  let avoidMethod: string | undefined;
  let nextTraining: string | undefined;
  for (const [key, assign] of optionalStrings) {
    if (obj[key] !== undefined) {
      if (typeof obj[key] !== 'string') {
        return { valid: false, error: `${key} 必须是字符串` };
      }
      assign(obj[key] as string);
    }
  }

  return {
    valid: true,
    output: {
      knowledgePoints: obj.knowledgePoints as string[],
      errorReason,
      difficulty: obj.difficulty as number,
      analysis: obj.analysis as string,
      ...(structuredKnowledgePoints !== undefined ? { structuredKnowledgePoints } : {}),
      ...(errorPatterns !== undefined ? { errorPatterns } : {}),
      ...(learningSummary !== undefined ? { learningSummary } : {}),
      ...(subject !== undefined ? { subject } : {}),
      ...(questionType !== undefined ? { questionType } : {}),
      ...(correctAnswer !== undefined ? { correctAnswer } : {}),
      ...(summary !== undefined ? { summary } : {}),
      ...(solution !== undefined ? { solution } : {}),
      ...(avoidMethod !== undefined ? { avoidMethod } : {}),
      ...(nextTraining !== undefined ? { nextTraining } : {}),
      ...(errorEvidence !== undefined ? { errorEvidence } : {}),
    },
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

/** 执行分析。 */
export async function analyzeQuestion(
  client: DeepSeekClient,
  params: AnalyzeParams,
): Promise<AnalyzeResult> {
  const prompt = buildPrompt(params.title, params.subjectName);

  const response = await client.chat({
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 4096,
    temperature: 0.3,
  });

  const validation = validateAnalysisJson(response.content);
  if (!validation.valid) {
    // 诊断：解析失败时打印原始输出结构（仅诊断，不修复）
    debugRawDeepSeekOutput(response.content);
    throw new Error(`INVALID_AI_RESPONSE: ${validation.error}`);
  }

  return {
    output: validation.output,
    model: response.model,
    usage: response.usage,
    ...(validation.warnings !== undefined && validation.warnings.length > 0
      ? { warnings: validation.warnings }
      : {}),
  };
}

/** 构建 VisionOutput 模式的分析 Prompt。 */
function buildVisionPrompt(vo: VisionOutput, subjectName: string, version: AnalysisPromptVersion = ANALYSIS_PROMPT_VERSION): string {
  const parts: string[] = [];

  // ── 多题模式：questions 存在且含题干 ──
  if (vo.questions && vo.questions.length > 0) {
    const hasStems = vo.questions.every((q) => q.questionText && q.questionText.trim().length > 0);
    if (hasStems) {
      parts.push(`你是一位专业的${subjectName}教师。图片中包含多道错题，请逐题分析。`);
      parts.push('');
      vo.questions.forEach((q, idx) => {
        parts.push(`第${q.questionNo ?? idx + 1}题：`);
        parts.push(`题干：${q.questionText}`);
        if (q.options.length > 0) {
          parts.push(`选项：${q.options.map((o) => `${o.label}. ${o.text}`).join('  ')}`);
        }
        if (q.studentAnswer) {
          parts.push(`学生答案：${q.studentAnswer}`);
        }
        parts.push('');
      });
      parts.push(`请对以上全部题目输出一个整体分析对象。严格 JSON 格式（单对象，不要输出数组）：
{
  "knowledgePoints": ["知识点1", "知识点2"],
  "errorReason": "错误原因（中文，不超过500字）",
  "difficulty": 0.5,
  "analysis": "针对全部题目的综合分析（中文，不超过2000字）",
  "subject": "math",
  "questionType": "calculation",
  "correctAnswer": "标准答案（重新推导）",
  "summary": "简短总结（1-2句）",
  "solution": "正确解法（关键步骤）",
  "avoidMethod": "避免方法（如何避免再错）",
  "nextTraining": "推荐训练方向",
  "errorEvidence": [
    { "location": "错误位置（如第二步积分换元）", "reason": "错误原因", "evidence": "学生写出的具体步骤" }
  ],
  "structuredKnowledgePoints": [
    { "name": "二次函数最值问题", "category": "method", "confidence": 0.9 }
  ],
  "errorPatterns": ["混淆函数单调性与最值的关系"],
  "learningSummary": "当前主要问题集中在函数图像分析，需要加强数形结合训练。"
}

要求：
1. knowledgePoints：1-10个知识点名称，数组格式
2. errorReason：分析学生为什么做错，中文解释
3. difficulty：难度评分 0-1（0=基础，1=极难）
4. analysis：详细的解题思路和正确解法，中文讲解
5. structuredKnowledgePoints：1-10项，每项含 name（知识点名称）、category（通用分类：concept/formula/method/memory/reading/reasoning/calculation/experiment/map_analysis）、confidence（0-1，置信度）。必须基于题干与解析内容生成，禁止根据不存在的信息推断。
6. errorPatterns：描述学生错误模式（如 "混淆函数单调性与最值的关系"、"阅读中忽略指代关系"）。必须是模式描述，不要写 "第26题错误" 这类单题表述。
7. learningSummary：简短学习建议。
8. subject：本题所属学科（japanese/chinese/math/history/politics/geography 等）。
9. questionType：本题题型（如 math→choice/fill_blank/proof/calculation/graph_analysis/math_subjective；chinese→modern_reading/classical_chinese/poetry/composition；history/politics→material_analysis；geography→map_analysis/climate 等）。
10. correctAnswer：标准答案，必须基于题干与解析重新推导，禁止复制学生答案。若无法从题干确定，则输出"无法确定，需要人工确认"。
11. summary：简短总结（1-2句概括本题考查点与学生错误）。
12. solution：正确解法（关键步骤，数学需指出具体计算步骤）。
13. avoidMethod：避免方法（针对本错误的可操作建议，如"先化简再代入"）。
14. nextTraining：推荐训练方向（如"强化二次函数图像平移练习"）。
15. errorEvidence：错误证据数组（每项含 location 错误位置、reason 错误原因、evidence 学生实际写出的步骤；必须引用学生答案/解题过程中的真实内容，禁止编造）。

注意：
- 只输出一个 JSON 对象，不要输出数组、不要输出多个 JSON
- 所有文本使用中文
- 学生答案只是待评价对象，禁止把学生答案当作标准答案
- 根据题目所属学科进行分析：数学侧重公式/函数/几何/图像/计算过程；语文侧重原文材料/文言文/作文；历史侧重年份/人物/事件关系/因果关系；政治侧重理论概念/材料分析/时政联系；地理侧重地图/经纬度/图表/区域分析；日语侧重语法/词汇/阅读/听力
- 基于每题的题干与选项做实际分析，不要凭空编造`);
      return parts.join('\n');
    }
  }

  // ── 多题模式但缺题干：只有答案列表 → 不推断 ──
  if (vo.studentAnswers && vo.studentAnswers.length > 0) {
    const answersText = vo.studentAnswers.map((sa) => `${sa.questionNo}.${sa.answer}`).join('  ');
    parts.push(`你是一位专业的${subjectName}教师。`);
    parts.push('');
    parts.push(`图片中识别到以下编号答案，但未识别到对应的题干与选项：`);
    parts.push(`学生答案列表：${answersText}`);
    parts.push('');
    parts.push(`由于缺少题干和选项，无法进行逐题分析。`);
    parts.push(`请严格按照以下 JSON 格式输出，不要输出任何其他内容：
{
  "knowledgePoints": ["无法确定知识点"],
  "errorReason": "缺少题干与选项，无法分析错误原因",
  "difficulty": 0.5,
  "analysis": "图片仅识别到学生答案编号（${answersText}），但未识别到题干与选项内容。根据规则，不推断题目内容与正确答案，因此无法进行教学分析。请补充清晰的题干图片后重试。",
  "subject": "",
  "questionType": "",
  "structuredKnowledgePoints": [],
  "errorPatterns": [],
  "learningSummary": "缺少题干与选项，无法生成学习建议。请补充完整的题目内容图片后重新分析。"
}

要求：
- 只输出 JSON，不要输出其他内容
- 所有文本使用中文
- 禁止推断题目原文、选项或正确答案
- subject / questionType 必须为空字符串（无法从图片确认学科与题型时不得猜测）
- structuredKnowledgePoints / errorPatterns 必须为空数组，learningSummary 使用上述占位文案，不得编造知识点`);
    return parts.join('\n');
  }

  // ── 单题模式（旧逻辑） ──
  parts.push(`你是一位专业的${subjectName}教师。请分析以下错题。`);
  parts.push('');
  parts.push(`题目文本：${vo.questionText}`);

  if (vo.options.length > 0) {
    parts.push(`选项：${vo.options.map((o) => `${o.label}. ${o.text}`).join('  ')}`);
  }
  if (vo.studentAnswer) {
    parts.push(`学生答案：${vo.studentAnswer}`);
  }
  if (vo.studentWork) {
    parts.push(`学生解题过程：${vo.studentWork}`);
  }

  parts.push('');
  parts.push(`请严格按照以下 JSON 格式输出，不要输出任何其他内容：
{
  "knowledgePoints": ["知识点1", "知识点2"],
  "errorReason": "错误原因（中文，不超过500字）",
  "difficulty": 0.5,
  "analysis": "详细解析（中文，不超过2000字）",
  "subject": "math",
  "questionType": "calculation",
  "correctAnswer": "标准答案（重新推导）",
  "summary": "简短总结（1-2句）",
  "solution": "正确解法（关键步骤）",
  "avoidMethod": "避免方法（如何避免再错）",
  "nextTraining": "推荐训练方向",
  "errorEvidence": [
    { "location": "错误位置（如第二步积分换元）", "reason": "错误原因", "evidence": "学生写出的具体步骤" }
  ],
  "structuredKnowledgePoints": [
    { "name": "二次函数最值问题", "category": "method", "confidence": 0.9 }
  ],
  "errorPatterns": ["混淆函数单调性与最值的关系"],
  "learningSummary": "当前主要问题集中在函数图像分析，需要加强数形结合训练。"
}

要求：
1. knowledgePoints：1-10个知识点名称，数组格式
2. errorReason：分析学生为什么做错，中文解释
3. difficulty：难度评分 0-1（0=基础，1=极难）
4. analysis：详细的解题思路和正确解法，中文讲解
5. structuredKnowledgePoints：1-10项，每项含 name（知识点名称）、category（通用分类：concept/formula/method/memory/reading/reasoning/calculation/experiment/map_analysis）、confidence（0-1，置信度）。必须基于题干与解析内容生成，禁止根据不存在的信息推断。
6. errorPatterns：描述学生错误模式（如 "混淆函数单调性与最值的关系"、"阅读中忽略指代关系"）。必须是模式描述，不要写 "第26题错误" 这类单题表述。
7. learningSummary：简短学习建议。
8. subject：本题所属学科（japanese/chinese/math/history/politics/geography 等）。
9. questionType：本题题型（如 math→choice/fill_blank/proof/calculation/graph_analysis/math_subjective；chinese→modern_reading/classical_chinese/poetry/composition；history/politics→material_analysis；geography→map_analysis/climate 等）。
10. correctAnswer：标准答案，必须基于题干与解析重新推导，禁止复制学生答案。若无法从题干确定，则输出"无法确定，需要人工确认"。
11. summary：简短总结（1-2句概括本题考查点与学生错误）。
12. solution：正确解法（关键步骤，数学需指出具体计算步骤）。
13. avoidMethod：避免方法（针对本错误的可操作建议，如"先化简再代入"）。
14. nextTraining：推荐训练方向（如"强化二次函数图像平移练习"）。
15. errorEvidence：错误证据数组（每项含 location 错误位置、reason 错误原因、evidence 学生实际写出的步骤；必须引用学生答案/解题过程中的真实内容，禁止编造）。

注意：
- 只输出 JSON，不要输出其他内容
- 所有文本使用中文
- 学生答案只是待评价对象，禁止把学生答案当作标准答案
- 根据题目所属学科进行分析：数学侧重公式/函数/几何/图像/计算过程；语文侧重原文材料/文言文/作文；历史侧重年份/人物/事件关系/因果关系；政治侧重理论概念/材料分析/时政联系；地理侧重地图/经纬度/图表/区域分析；日语侧重语法/词汇/阅读/听力
- 如果题目信息不完整，基于已有信息尽力分析`);

  // Phase 7.6：数学大题精简输出（calculation/proof 避免超长，优先结论+关键步骤+错误原因）
  if (vo.questionType === 'calculation' || vo.questionType === 'proof') {
    parts.push(`

数学大题输出要求（必读）：
- analysis 优先输出：结论 → 关键步骤 → 错误原因。禁止冗长铺垫。
- analysis 控制在 800 字以内（原 2000 上限降低）。
- 重点评价学生的解题步骤与推导过程，指出第几步出错。
- 不要重复抄写题干。`);
  }

  // Phase 8.3：v2 强化指令（仅单题模式；多题模式与生产默认 v1 保持不变）
  if (version === 'v2') {
    parts.push(buildV2StrengtheningRules());
  }

  return parts.join('\n');
}

/** 执行 VisionOutput 模式的分析。 */
export async function analyzeFromVisionOutput(
  client: DeepSeekClient,
  params: AnalyzeFromVisionParams,
  version: AnalysisPromptVersion = ANALYSIS_PROMPT_VERSION,
): Promise<AnalyzeResult> {
  const prompt = buildVisionPrompt(params.visionOutput, params.subjectName, version);

  // Phase 8.6：分析缓存（相同题干/答案复用，TTL 24h）
  // Phase 8.2：key 增加 promptHash，Prompt 文本变化即 key 变化，防止旧结果污染
  const cacheKey = buildAnalysisCacheKey({
    questionText: params.visionOutput.questionText,
    studentAnswer: params.visionOutput.studentAnswer ?? '',
    correctAnswer: params.visionOutput.correctAnswer,
    promptHash: hashPrompt(prompt),
  });
  const cached = getCachedAnalysis(cacheKey);
  if (cached) {
    return cached as AnalyzeResult;
  }

  const response = await client.chat({
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 4096,
    temperature: 0.3,
  });

  const validation = validateAnalysisJson(response.content);
  if (!validation.valid) {
    // 诊断：解析失败时打印原始输出结构（仅诊断，不修复）
    debugRawDeepSeekOutput(response.content);
    throw new Error(`INVALID_AI_RESPONSE: ${validation.error}`);
  }

  const result: AnalyzeResult = {
    output: validation.output,
    model: response.model,
    usage: response.usage,
    ...(validation.warnings !== undefined && validation.warnings.length > 0
      ? { warnings: validation.warnings }
      : {}),
  };
  setCachedAnalysis(cacheKey, result);
  return result;
}
