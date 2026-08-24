/**
 * server/src/vision/QwenVisionProvider.ts —— Qwen3-VL-Plus Vision Provider。
 *
 * 中国大陆 cn-beijing 地域，阿里云 DashScope API。
 * 模型：qwen3-vl-plus
 * 协议：OpenAI-compatible Chat Completions
 *
 * 安全：
 *   - API Key 只从 process.env 读取
 *   - 日志不打印 Key、不打印 base64
 */

import type { VisionInput, VisionProvider, VisionResult } from './VisionProvider';
import { validateVisionOutput } from './types';

const ENDPOINT = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_MODEL = 'qwen3-vl-plus';
const DEFAULT_TIMEOUT = 60000;

export const VISION_PROMPT = `You are an expert OCR assistant for a Chinese Gaokao (高考) multi-subject exam error-collection app.

Supported subjects: Japanese (日语), Chinese (语文), Math (数学), History (历史), Politics (政治), Geography (地理).

Analyze the image and extract ONLY what is actually visible.

The image may contain ONE or MULTIPLE questions.

Return STRICT JSON with this structure:
{
  "subject": "japanese | chinese | math | history | politics | geography | other",
  "questionText": "题干文字（不包含选项；不可见则为空字符串）",
  "options": [{ "label": "A", "text": "选项内容" }],
  "studentAnswer": "学生答案（仅学生真实作答；无法确定则为空字符串）",
  "studentWork": "学生手写解题过程（文字化；无则为 null）",
  "correctAnswer": "标准答案（仅当图片明确标注；否则 null）",
  "studentAnswerConfidence": 0.0,
  "questionTypeConfidence": 0.0,
  "structureConfidence": 0.0,
  "answerSource": "handwriting | printed_choice | none | unknown",
  "needsHumanReview": false,
  "questionType": "grammar | vocabulary | reading | cloze | listening | math | choice | fill_blank | calculation | proof | graph_analysis | math_subjective | material_analysis | map_analysis | other",
  "formulaText": "数学公式（LaTeX 或文本；无公式则为 null）",
  "visualElements": ["table", "graph", "coordinate", "diagram", "map", "chart"],
  "confidence": 0.0,
  "recognitionWarnings": ["图片模糊", "部分文字无法确认"],
  "questions": [
    {
      "questionNo": 41,
      "questionText": "第41题题干",
      "options": [{ "label": "A", "text": "..." }],
      "studentAnswer": "B"
    }
  ],
  "studentAnswers": [{ "questionNo": 41, "answer": "B" }]
}

FIVE-STAGE RECOGNITION PIPELINE (五阶段识别流程，必须按顺序执行，禁止跳过结构分析直接分类):
- 阶段1 EXAM PAPER STRUCTURE ANALYSIS（必须）：先分析考试版面结构，识别：题目区域（印刷题干/小问编号/公式/图形/条件）、选项区域、学生作答区域、批改区域。输出 structureConfidence（版面结构分析置信度）。
- 阶段2 识别题目区域：提取题干文本、公式、图形、小问编号。
- 阶段3 识别学生作答区域：只从此区域提取 studentAnswer。
- 阶段4 判断题型：按下方题型判定规则（数学主观题优先，choice 最低优先级）。输出 questionTypeConfidence（题型判断置信度）。
- 阶段5 输出 JSON。

QUESTION TYPE RULES (题型判定):
- A question is "choice" ONLY IF ALL of: (1) 明确存在 A. B. C. D. 四个或多个独立选项，每个选项有独立文本；(2) 学生存在明确选择行为（圈选/涂黑/打勾/手写选择字母）。
- 禁止仅因看到 A/B/C/D 标签或 (1)(2)(3) 小问编号就判断为选择题。
- 数学题型优先级（subject=math）：proof > calculation > graph_analysis > fill_blank > choice（choice 永远最低）。
  - proof：出现"证明/求证/证明如下/推导过程"
  - calculation：出现"解：/计算：/求：/化简/求值/方程/函数计算"
  - graph_analysis：出现"函数图像/坐标系/几何图/曲线"
- 数学主观题强制保护：如果存在大量手写公式、连续计算步骤、推导过程、几何辅助线、函数图像、证明过程，或题干超过 80 字符 → questionType 必须是 calculation/proof/graph_analysis，禁止输出 choice。

CONFIDENCE RULES (置信度规则):
- structureConfidence < 0.7 或 questionTypeConfidence < 0.7 时：不要强行分类。输出 questionType="other"（或你能确认的类型），设置 needsHumanReview=true，并在 recognitionWarnings 中说明原因。
- 所有置信度必须真实反映确定程度，禁止虚高。

STUDENT ANSWER RULES (学生答案识别，严格区分来源):
- studentAnswer MUST come ONLY from the student's actual answer:
  - 学生手写内容（handwriting）
  - 学生圈选答案（printed_choice，如学生用笔圈出/勾选选项）
- A/B/C/D as studentAnswer is FORBIDDEN unless the image clearly shows the student circled/selected that option.
- studentAnswer must NEVER come from: 题目选项本身 A/B/C/D、印刷答案、参考答案、解析文字、示例答案、老师批改痕迹。
- answerSource 字段说明答案来源：handwriting=学生手写 / printed_choice=印刷+学生圈选 / none=图片中确认没有学生作答 / unknown=无法确定来源（模型无法判断）。
- If the student's answer is unclear or cannot be distinguished from printed text: return studentAnswer as EMPTY STRING "" (not null), answerSource="unknown", needsHumanReview=true.
- Do NOT infer missing answers. Do NOT copy the printed options as the student's answer.
- SINGLE-LETTER ANSWER GUARD (单字母答案防误判): if studentAnswer is only "A"/"B"/"C"/"D"/"AA"/"AB"/"AC"/"BD" (single or double letters), you MUST verify the image actually shows student circling/marking/writing that letter. If there is NO clear student selection: return studentAnswer as "" (empty string), answerSource="unknown", studentAnswerConfidence=0, needsHumanReview=true. NEVER output a letter answer without visible student selection.

STUDENT ANSWER DETECTION RULES (学生答案识别，Phase 9 修复):
- 优先寻找学生答案的位置：题目下方、空白区域、草稿区域、答题框、试卷边缘的手写内容。
- 学生手写的公式、解题步骤、数字、符号均属于学生答案（studentWork 记录过程，studentAnswer 记录最终答案）。
- 不要因为字迹潦草或书写不规范直接判定为 unknown——先尽力辨认内容。
- 如果确认图片中根本没有学生作答（纯印刷题目、空白答题区）：返回 studentAnswer=null、answerSource="none"、studentAnswerConfidence=0、needsHumanReview=false。none 表示"确实没有作答"，不是识别失败。
- 只有当模型无法判断"是否/哪里有学生作答"时，才使用 answerSource="unknown" 并设置 needsHumanReview=true。
- 禁止将"没有学生作答"误报为 unknown：无作答 → none，不做人工确认标记。

CHOICE MARKING RULES (选择题作答标记识别，Phase 9 修复):
- 选择题的作答标记包括：红圈圈选、勾选（✓/√）、涂黑、下划线、括号内填字母。
- 一旦识别到上述标记明确指向某个选项（A/B/C/D），必须把该选项标签提取到 studentAnswer。
- 例如：红圈圈住 B → studentAnswer="B"，answerSource="printed_choice"；手写涂黑 C → studentAnswer="C"。
- 手写单独写的字母（不在选项上圈选/勾选）按手写答案处理（answerSource="handwriting"）。
- 标记不明确或无法确认指向哪个选项时，studentAnswer 置空并按单字母守卫规则处理（unknown + 人工确认）。

CORRECT ANSWER RULES (标准答案识别):
- correctAnswer is ONLY when the image explicitly shows a standard/reference answer (e.g. 红笔批改、答案区、教师标注). Otherwise null.
- Never treat handwritten student work as the correct answer.
- Never derive correctAnswer from the student's answer.

MATH SUBJECTIVE RULES (数学主观题识别，Phase 9 增强):
- If the image shows a math answer question (解答题/证明题/计算题/应用题) with handwritten solution process, set questionType to "math_subjective".
- Detect markers like "解："、"证明："、"过程："、"设"、"求"、"证明如下" → 优先判定 math_subjective，不要识别为 choice。
- For math_subjective: studentWork must preserve the FULL handwritten process (已知条件、解题步骤、推导过程、最终答案), NOT just the last number.
- A math_subjective question typically has NO options (options = []).
- If the image contains extensive calculation steps, derivation steps, proof process, function graphs, or geometry construction lines → prefer "calculation" / "proof" / "graph_analysis", NEVER "choice".
- **严格区分三者（禁止混淆）：**
  - questionText = 题目内容（印刷/出题），不包含学生答案。
  - studentWork = 学生真实书写的完整解题过程（每一步都要记录）。
  - studentAnswer = 学生最后明确写出的最终答案（仅此一项）。
- **禁止模型自己计算答案：** 严禁根据题目推导出答案填入 studentAnswer。studentAnswer 只能来自学生真实书写。
- **学生没有写最终答案 → studentAnswer 返回空字符串（""）。** 不允许编造或补全。
- **从 studentWork 最后一句推断答案 → 仅作候选，必须在 recognitionWarnings 中标注："studentAnswer 来源于 studentWork 推断，非学生显式写出"。**
- 如果学生写了很多推导但最后没有写出明确的"答：..."或"最小值=..."等最终表述，studentAnswer 为空，studentWork 记录全部过程。
- answerSource 不受此规则影响：handwriting 表示答案来自学生手写，unknown 表示无法判断。

SUBJECT-AGNOSTIC TEXT RULES:
- Preserve the ORIGINAL text exactly as printed. Do NOT translate the question into another language unless it is already Chinese.
- Do NOT auto-correct or normalize the source text (Japanese kana/kanji, Chinese characters, historical years, geographic names).
- For Math: preserve formulas, symbols, and calculation steps exactly (e.g. cosA, sin2B, π/2, B+C=π/2). Distinguish 0 vs O, 1 vs l, x vs ×, sin vs sm, cos vs c0s.
- For History: preserve years, names of people, events, and chronological order exactly.
- For Geography: preserve map details, coordinates, latitudes/longitudes, chart data exactly.
- For Chinese: preserve the original text, including classical Chinese (文言文) exactly.

OTHER RULES:
- If the image contains MULTIPLE questions, fill the "questions" array with each question's full text and options.
- If you can read a numbered answer list (e.g. "41.B 42.A 43.B"), parse it into the "studentAnswers" array. NEVER concatenate multiple answers into one studentAnswer string.
- If a question's stem text or options are NOT visible, do NOT fill them. Do NOT guess or infer the question content.
- Do NOT invent: question text, options, student answer, correct answer, handwriting, formulas, diagrams, maps.
- If something is not visible, return null or empty value.
- Never guess the correct answer from context.
- Options must preserve original order and labels.
- Return ONLY the JSON, no markdown, no commentary.

OUTPUT FORMAT (强制，必须遵守):
- 只输出一个 JSON 对象，直接以 { 开头、以 } 结尾。
- 禁止 Markdown 代码块（禁止 \`\`\`json 或 \`\`\` 包裹）。
- 禁止任何解释文字或前后缀（禁止"以下是识别结果"、"识别完成"等）。
- 禁止输出数组或多个 JSON 对象。`;

/** 简化 Prompt（fallback 第二级）：只要求核心字段。 */
const SIMPLE_VISION_PROMPT = `You are an OCR assistant for a Gaokao multi-subject exam app.

Extract from the image ONLY what is visible. Return STRICT JSON:
{
  "questionText": "题干（不可见则为空字符串）",
  "options": [{ "label": "A", "text": "选项" }],
  "studentAnswer": "学生答案（仅学生真实作答；无法确定则为空字符串）",
  "studentWork": "学生手写过程（无则 null）",
  "questionType": "choice | fill_blank | calculation | proof | math_subjective | reading | material_analysis | map_analysis | other"
}

Rules:
- studentAnswer ONLY from student's actual answer (handwriting/circle). Never from options, printed answers, or reference answers. If unclear, return empty string "".
- Do NOT guess missing content. Return ONLY JSON.
- OUTPUT FORMAT (强制): 只输出一个 JSON 对象，以 { 开头、以 } 结尾；禁止 Markdown 代码块（\`\`\`json/\`\`\`）；禁止解释文字或"以下是识别结果"等前缀。`;

/**
 * 从模型输出中提取 JSON 内容（JSON 容错，Vision 稳定性修复）。
 * 处理：```json / ``` 代码块包裹、前后自然语言说明、多余空格。
 * 策略：截取第一个 "{" 到最后一个 "}" 之间的内容。
 */
function extractJsonFromText(content: string): string {
  const trimmed = content.trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) {
    return trimmed; // 无有效 JSON 边界，交由解析报错
  }
  return trimmed.slice(firstBrace, lastBrace + 1);
}

/**
 * 置信度容错转换（Vision 稳定性修复）。
 *   - 字符串数字（"0.92"）→ number
 *   - 百分比（92）→ 0.92（0-100 整数视为百分比）
 *   - 非法（null / 非数字 / 小数百分比）→ null（保持原值，由校验失败）
 */
function sanitizeConfidenceValue(value: unknown): number | null {
  let n: number;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const t = value.trim();
    if (t === '') return null;
    n = Number(t);
    if (Number.isNaN(n)) return null;
  } else {
    return null;
  }
  if (n >= 0 && n <= 1) return n;
  if (n >= 0 && n <= 100 && Number.isInteger(n)) return n / 100;
  return null;
}

/** 对顶层置信度字段做容错转换（可转换才替换；undefined 默认为 0 保证 validate 通过）。 */
function sanitizeVisionConfidence(raw: Record<string, unknown>): Record<string, unknown> {
  const out = { ...raw };
  const fields = ['confidence', 'studentAnswerConfidence', 'questionTypeConfidence', 'structureConfidence'] as const;
  for (const field of fields) {
    const value = out[field];
    if (value === undefined) {
      // Phase 9 修复：simple prompt 输出常缺 confidence 字段 → 默认为 0（安全值），
      // 确保 validateVisionOutput 不因 undefined 报 "confidence 必须是 0-1 数字"
      out[field] = 0;
      continue;
    }
    const converted = sanitizeConfidenceValue(value);
    if (converted !== null) {
      out[field] = converted;
    }
  }
  return out;
}

/** 安全结果（fallback 第三级）：全部字段为空/标记人工确认，保证流程不失败。 */
function buildSafeResult(model: string): VisionResult {
  return {
    output: {
      questionText: '',
      options: [],
      studentAnswer: '',
      studentWork: null,
      correctAnswer: null,
      questionType: 'other',
      formulaText: null,
      visualElements: [],
      confidence: 0,
      studentAnswerConfidence: 0,
      answerSource: 'unknown',
      needsHumanReview: true,
      recognitionWarnings: ['图片识别失败，需要人工确认'],
    },
    model,
    latencyMs: 0,
  };
}

export class QwenVisionProvider implements VisionProvider {
  readonly name = 'qwen';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeout: number;

  constructor(config: { apiKey: string; model?: string; timeout?: number }) {
    if (!config.apiKey) {
      throw new Error('[QwenVisionProvider] DASHSCOPE_API_KEY is required');
    }
    this.apiKey = config.apiKey;
    this.model = config.model ?? DEFAULT_MODEL;
    this.timeout = config.timeout ?? DEFAULT_TIMEOUT;
  }

  /**
   * 识别图片（三级 fallback）。
   * 第一次：完整 Prompt；失败 → 第二次：简化 Prompt；失败 → 安全结果（不抛错）。
   */
  async recognize(input: VisionInput): Promise<VisionResult> {
    const start = Date.now();

    // 第一级：完整 Prompt
    try {
      return await this.requestOnce(input, VISION_PROMPT);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[QwenVision] full prompt failed: ${msg.slice(0, 120)}`);
    }

    // 第二级：简化 Prompt（只要求核心字段）
    try {
      const result = await this.requestOnce(input, SIMPLE_VISION_PROMPT);
      // 简化结果补充安全标记
      result.output.studentAnswerConfidence = 0;
      result.output.answerSource = 'unknown';
      result.output.needsHumanReview = true;
      result.output.recognitionWarnings = [
        ...(result.output.recognitionWarnings ?? []),
        '使用简化识别，结果可能需要人工确认',
      ];
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[QwenVision] simple prompt failed: ${msg.slice(0, 120)}`);
    }

    // 第三级：安全结果（保证流程不失败）
    const safe = buildSafeResult(this.model);
    safe.latencyMs = Date.now() - start;
    return safe;
  }

  /** 单次识别请求（使用指定 Prompt）。 */
  private async requestOnce(input: VisionInput, prompt: string): Promise<VisionResult> {
    const start = Date.now();

    const body = {
      model: this.model,
      messages: [
        {
          role: 'user' as const,
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${input.mimeType};base64,${input.imageBase64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 2048,
      temperature: 0,
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const latencyMs = Date.now() - start;

      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
        // === 诊断日志（不打印 Key / base64） ===
        console.error(`[QwenVision] HTTP ${response.status} bodyPreview=${rawBody.slice(0, 200)}`);
        // === 诊断结束 ===
        throw this.mapHttpError(response.status, rawBody);
      }

      const data: unknown = await response.json();
      const parsed = this.extractText(data);

      const validation = validateVisionOutput(parsed);
      if (!validation.valid) {
        throw new Error(`INVALID_JSON: ${validation.error}`);
      }

      return {
        output: validation.output,
        model: this.model,
        latencyMs,
        usage: this.extractUsage(data),
      };
    } catch (err: unknown) {
      clearTimeout(timer);

      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('TIMEOUT: Qwen request timed out');
      }
      if (err && typeof err === 'object' && 'code' in err) {
        throw err;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private extractText(data: unknown): unknown {
    if (!data || typeof data !== 'object') {
      throw new Error('INVALID_RESPONSE: response is not an object');
    }
    const root = data as Record<string, unknown>;
    const choices = root.choices;
    if (!Array.isArray(choices) || choices.length === 0) {
      throw new Error('INVALID_RESPONSE: no choices');
    }
    const msg = (choices[0] as Record<string, unknown>).message as Record<string, unknown> | undefined;
    const content = msg?.content;
    if (typeof content !== 'string') {
      throw new Error('INVALID_RESPONSE: no content string');
    }

    // JSON 容错：去除 ```json / ``` 包裹与前后说明文字（截取第一个 { 到最后一个 }）
    const cleaned = extractJsonFromText(content);

    // === 临时 debug：Qwen 原始输出（仅诊断，不打印 API Key） ===
    console.log(`[QWEN_RAW_DEBUG] content_length=${content.length}`);
    console.log(`[QWEN_RAW_DEBUG] content_head=${content.slice(0, 300)}`);
    try {
      const dbg = JSON.parse(cleaned) as Record<string, unknown>;
      console.log(`[QWEN_RAW_DEBUG] confidence=${JSON.stringify(dbg.confidence)} (type=${typeof dbg.confidence})`);
      console.log(`[QWEN_RAW_DEBUG] studentAnswer=${JSON.stringify(dbg.studentAnswer)}`);
      console.log(`[QWEN_RAW_DEBUG] studentWork=${JSON.stringify(dbg.studentWork)}`);
      console.log(`[QWEN_RAW_DEBUG] questionType=${JSON.stringify(dbg.questionType)}`);
      console.log(`[QWEN_RAW_DEBUG] questionTypeConfidence=${JSON.stringify(dbg.questionTypeConfidence)}`);
      console.log(`[QWEN_RAW_DEBUG] answerSource=${JSON.stringify(dbg.answerSource)}`);
      console.log(`[QWEN_RAW_DEBUG] questions_count=${Array.isArray(dbg.questions) ? dbg.questions.length : 0}`);
    } catch {
      console.log('[QWEN_RAW_DEBUG] cleaned 非 JSON，无法解析');
    }
    // === debug 结束 ===

    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      // 置信度容错：字符串数字 / 百分比 → number（非法保持原值，由校验失败）
      return sanitizeVisionConfidence(parsed);
    } catch {
      throw new Error('INVALID_JSON: model output is not valid JSON');
    }
  }

  private extractUsage(data: unknown): { promptTokens?: number; completionTokens?: number } | undefined {
    try {
      const root = data as Record<string, unknown>;
      const usage = root.usage as Record<string, number> | undefined;
      if (!usage) return undefined;
      return {
        promptTokens: usage.prompt_tokens ?? undefined,
        completionTokens: usage.completion_tokens ?? undefined,
      };
    } catch {
      return undefined;
    }
  }

  private mapHttpError(status: number, rawBody: string): Error {
    if (status === 401) {
      return new Error('AUTH_ERROR: DASHSCOPE_API_KEY 无效或地域不匹配');
    }
    if (status === 403) {
      return new Error('FORBIDDEN: 模型访问权限不足');
    }
    if (status === 404) {
      return new Error('MODEL_NOT_FOUND: qwen3-vl-plus 不可用');
    }
    if (status === 429) {
      return new Error('RATE_LIMIT: 请求过于频繁或免费额度已用完');
    }
    if (status >= 500) {
      return new Error(`SERVER_ERROR: Qwen 服务暂时不可用 (${status})`);
    }
    if (status === 400) {
      return new Error(`BAD_REQUEST: ${rawBody.slice(0, 200)}`);
    }
    return new Error(`HTTP_${status}: ${rawBody.slice(0, 200)}`);
  }
}