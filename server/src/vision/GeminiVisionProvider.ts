/**
 * server/src/vision/GeminiVisionProvider.ts —— Gemini Vision Provider。
 *
 * 当前仅用于独立能力验证（Phase 4.2 Step 2），
 * 不接入正式错题分析流程。
 *
 * 模型：gemini-2.5-flash（备用 gemini-2.5-flash-lite）
 * API：REST generateContent
 *
 * 安全：
 *   - API Key 只从 process.env.GEMINI_API_KEY 读取
 *   - 日志不打印 Key、不打印完整图片 base64
 */

import type { VisionInput, VisionProvider, VisionResult } from './VisionProvider';
import { validateVisionOutput } from './types';

const GENERATIVE_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT = 60000;

/** Gemini 图片识别 Prompt（学科无关，强调不猜测）。 */
const VISION_PROMPT = `You are an expert OCR assistant for a Chinese Gaokao (高考) multi-subject exam error-collection app.

Supported subjects: Japanese (日语), Chinese (语文), Math (数学), History (历史), Politics (政治), Geography (地理).

Analyze the image and extract ONLY what is actually visible.

Return STRICT JSON with this exact structure:
{
  "subject": "japanese | chinese | math | history | politics | geography | other",
  "questionText": "题干文字（不包含选项；不可见则为空字符串）",
  "options": [
    { "label": "A", "text": "选项内容" }
  ],
  "studentAnswer": "学生答案（仅学生真实作答；无法确定则为空字符串）",
  "studentWork": "学生手写解题过程（文字化；无则为 null）",
  "correctAnswer": "标准答案（仅当图片明确标注；否则 null）",
  "studentAnswerConfidence": 0.0,
  "questionTypeConfidence": 0.0,
  "structureConfidence": 0.0,
  "answerSource": "handwriting | printed_choice | unknown",
  "needsHumanReview": false,
  "questionType": "grammar | vocabulary | reading | cloze | listening | math | choice | fill_blank | calculation | proof | graph_analysis | math_subjective | material_analysis | map_analysis | other",
  "formulaText": "数学公式（LaTeX 或文本；无公式则为 null）",
  "visualElements": ["table", "graph", "coordinate", "diagram", "map", "chart"],
  "confidence": 0.0
}

CRITICAL RULES:
- Only report information actually visible in the image.
- Do NOT invent: question text, options, student answer, correct answer, handwriting, diagrams, formulas, maps.
- If something is not visible, return null or empty value.
- Never guess the correct answer from context.
- Preserve the ORIGINAL text exactly as printed (Japanese kana/kanji, Chinese characters, historical years, geographic names, math formulas). Do NOT translate or auto-correct.
- Options must preserve original order and labels.

FIVE-STAGE RECOGNITION PIPELINE (must execute in order, do NOT skip structure analysis):
- Stage 1 EXAM PAPER STRUCTURE ANALYSIS: analyze regions 区域1 题干 / 区域2 选项 / 区域3 学生作答 / 区域4 批改. Output structureConfidence.
- Stage 2 extract question region.
- Stage 3 extract student answer region (only this region feeds studentAnswer).
- Stage 4 judge questionType (math subjective priority, choice lowest). Output questionTypeConfidence.
- Stage 5 output JSON.

QUESTION TYPE RULES:
- A question is "choice" ONLY IF: multiple independent printed options (A. B. C. D.) exist AND the student answer is an obvious circled/selected/marked option. Do NOT classify as choice just from A/B/C/D labels or (1)(2)(3) numbering.
- For subject=math, type priority: proof > calculation > graph_analysis > fill_blank > choice (choice lowest).
  - proof: 证明/求证/证明如下/推导过程
  - calculation: 解：/计算：/求：/化简/求值/方程/函数计算
  - graph_analysis: 函数图像/坐标系/几何图/曲线
- Math subjective hard guard: extensive handwritten formulas, continuous calculation steps, derivation, geometry construction, function graphs, proof process, or questionText > 80 chars → questionType MUST be calculation/proof/graph_analysis, NEVER choice.

STUDENT ANSWER RULES:
- studentAnswer MUST come ONLY from the student's actual answer (手写内容 / 圈选答案). NEVER from 题目选项本身、印刷答案、参考答案、解析文字、示例答案、老师批改痕迹.
- A/B/C/D as studentAnswer is FORBIDDEN unless the image clearly shows the student circled/selected that option.
- SINGLE-LETTER GUARD: if studentAnswer is only "A"/"B"/"C"/"D"/"AA"/"AB"/"AC"/"BD" etc., verify the image actually shows student circling/marking/writing it. If no clear student selection: return studentAnswer as "" (empty), answerSource="unknown", studentAnswerConfidence=0, needsHumanReview=true.
- answerSource: handwriting=学生手写 / printed_choice=印刷+学生圈选 / unknown=无法确定来源.
- If unclear or indistinguishable from printed text: return studentAnswer as EMPTY STRING "" (not null), answerSource="unknown", needsHumanReview=true.
- Do NOT infer missing answers. Do NOT copy printed options as the student's answer.

CONFIDENCE RULES:
- structureConfidence < 0.7 or questionTypeConfidence < 0.7 → do NOT force classification: output questionType="other" (or what you can confirm), set needsHumanReview=true, explain in recognitionWarnings.

CORRECT ANSWER RULES:
- correctAnswer is ONLY when the image explicitly shows a standard/reference answer. Otherwise null.
- Never treat handwritten student work as the correct answer. Never derive correctAnswer from studentAnswer.

MATH SUBJECTIVE RULES:
- If the image shows a math answer question (解答题/证明题/计算题/应用题) with handwritten solution, set questionType to "math_subjective" (NOT choice).
- Detect markers like "解："、"证明："、"过程："、"设"、"求" → math_subjective.
- For math_subjective: studentWork must preserve the FULL handwritten process, NOT just the final number; options must be empty.
- If the image contains extensive calculation steps, derivation, proof process, function graphs, or geometry construction → prefer "calculation" / "proof" / "graph_analysis", NEVER "choice".

ANSWER ISOLATION RULES:
- studentAnswer is ONLY what the student explicitly wrote/selected. If no student answer is clearly visible, return empty string "".
- Do NOT guess studentAnswer. Never treat handwritten student work as the correct answer.
- Return ONLY the JSON, no markdown, no commentary.`;

export class GeminiVisionProvider implements VisionProvider {
  readonly name = 'gemini';
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeout: number;

  constructor(config: { apiKey: string; model?: string; timeout?: number }) {
    if (!config.apiKey) {
      throw new Error('[GeminiVisionProvider] GEMINI_API_KEY is required');
    }
    this.apiKey = config.apiKey;
    this.model = config.model ?? DEFAULT_MODEL;
    this.timeout = config.timeout ?? DEFAULT_TIMEOUT;
  }

  async recognize(input: VisionInput): Promise<VisionResult> {
    const start = Date.now();
    const url = `${GENERATIVE_ENDPOINT}/${this.model}:generateContent`;

    const body = {
      contents: [
        {
          parts: [
            { text: VISION_PROMPT },
            {
              inline_data: {
                mime_type: input.mimeType,
                data: input.imageBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0,
        maxOutputTokens: 2048,
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const latencyMs = Date.now() - start;

      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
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
        throw new Error('TIMEOUT: Gemini request timed out');
      }
      if (err && typeof err === 'object' && 'code' in err) {
        throw err;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /** 从 Gemini 响应中提取模型文本。 */
  private extractText(data: unknown): unknown {
    if (!data || typeof data !== 'object') {
      throw new Error('INVALID_RESPONSE: response is not an object');
    }
    const root = data as Record<string, unknown>;
    const candidates = root.candidates;
    if (!Array.isArray(candidates) || candidates.length === 0) {
      throw new Error('INVALID_RESPONSE: no candidates');
    }
    const parts = (candidates[0] as Record<string, unknown>).content as { parts?: Array<{ text?: string }> } | undefined;
    const text = parts?.parts?.[0]?.text;
    if (typeof text !== 'string') {
      throw new Error('INVALID_RESPONSE: no text content');
    }

    // 去除可能的 markdown 包裹
    const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();

    try {
      return JSON.parse(cleaned);
    } catch {
      throw new Error('INVALID_JSON: model output is not valid JSON');
    }
  }

  /** 提取 token 统计。 */
  private extractUsage(data: unknown): { promptTokens?: number; completionTokens?: number } | undefined {
    try {
      const root = data as Record<string, unknown>;
      const meta = root.usageMetadata as Record<string, number> | undefined;
      if (!meta) return undefined;
      return {
        promptTokens: meta.promptTokenCount ?? undefined,
        completionTokens: meta.candidatesTokenCount ?? undefined,
      };
    } catch {
      return undefined;
    }
  }

  /** HTTP 错误映射（不包含 Key）。 */
  private mapHttpError(status: number, rawBody: string): Error {
    if (status === 401 || status === 403) {
      return new Error('AUTH_ERROR: Gemini API Key 无效或无权限');
    }
    if (status === 404) {
      return new Error('MODEL_UNAVAILABLE: 模型不可用或不存在');
    }
    if (status === 429) {
      return new Error('RATE_LIMIT: Gemini 请求过于频繁或免费额度已用完');
    }
    if (status >= 500) {
      return new Error(`SERVER_ERROR: Gemini 服务暂时不可用 (${status})`);
    }
    const snippet = rawBody.slice(0, 200);
    return new Error(`HTTP_${status}: ${snippet}`);
  }
}
