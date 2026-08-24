/**
 * features/paper/pdf/paperPdfGenerator.ts —— A4 PDF 生成器（Phase 9.4）。
 *
 * 数据流：paper → paper_questions → snapshot → PDF Renderer → A4 PDF 文件
 *
 * 方案：expo-print HTML → PDF（本地生成，服务端 pdfkit 明确不使用——项目为本地 SQLite 架构）。
 * 要求：
 *   - A4 尺寸（@page size: A4）+ 合理页边距
 *   - 中文支持（系统中文字体栈：Microsoft YaHei / PingFang SC / Noto Sans SC）
 *   - 页面结构：试卷标题 / 科目 / 姓名/班级/日期 / 题目+选项+图片+解答空间 / 页脚
 *   - 分页：每题为独立 block，page-break-inside: avoid（防题目截断 / 图片切半 / 标题孤立）
 *   - 图片：image_records.file_path → base64 data URI → HTML img；缺失/失败跳过不报错
 *   - 公式：LaTeX 以普通文本降级显示（不引入 KaTeX）
 *
 * 错误处理：
 *   - 空试卷（0 题）→ 明确错误，禁止生成
 *   - PDF 生成失败 → PaperPdfError（明确信息）
 *   - 单题图片失败 → 跳过该题图片，不影响整张试卷
 */

import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';
import type { PaperQuestionSnapshot } from '../../../database/repositories/PaperQuestionRepository';
import { formatMathForHtml } from '../../../ai/mathFormat';
import { normalizeMathText } from '../../../ai/mathNormalize';

export interface PaperPdfQuestion {
  sortOrder: number;
  snapshot: PaperQuestionSnapshot;
  /** 已转换的图片 base64 data URI（可选）。 */
  imageDataUri?: string | null;
}

export interface PaperPdfInput {
  title: string;
  subjectName: string;
  questions: PaperPdfQuestion[];
  /** 是否显示解答空间（默认 true）。 */
  includeAnswerSpace?: boolean;
  /** 是否在题后附带答案（默认 false，用于教师版）。 */
  includeAnswer?: boolean;
}

export interface PaperPdfResult {
  /** 生成的 PDF 文件 URI。 */
  uri: string;
  numberOfPages?: number;
}

/** PDF 生成业务错误。 */
export class PaperPdfError extends Error {}

/** 图片文件读取器（可注入测试；默认 expo-file-system File）。 */
export interface FileReader {
  exists(relativePath: string): boolean;
  base64(relativePath: string): Promise<string>;
}

const defaultReader: FileReader = {
  exists(relativePath: string): boolean {
    try {
      const file = new File(Paths.document, relativePath);
      return file.exists;
    } catch {
      return false;
    }
  },
  async base64(relativePath: string): Promise<string> {
    const file = new File(Paths.document, relativePath);
    return await file.base64();
  },
};

/** HTML 转义（防题干/答案中的特殊字符破坏模板）。 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 从文件路径推断 MIME 类型（默认 image/jpeg）。 */
function mimeFromPath(relativePath: string): string {
  const lower = relativePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

/**
 * 图片文件路径 → base64 data URI。
 * 文件不存在 / 读取失败 → 返回 null（不抛错，调用方跳过图片）。
 */
export async function filePathToDataUri(
  relativePath: string,
  reader: FileReader = defaultReader,
): Promise<string | null> {
  try {
    if (!relativePath || !reader.exists(relativePath)) return null;
    const base64 = await reader.base64(relativePath);
    return `data:${mimeFromPath(relativePath)};base64,${base64}`;
  } catch {
    return null;
  }
}

/** 构建 A4 试卷 HTML（纯函数，可单测）。 */
export function buildPaperHtml(input: PaperPdfInput): string {
  const includeAnswerSpace = input.includeAnswerSpace ?? true;
  const includeAnswer = input.includeAnswer ?? false;

  const questionsHtml = input.questions
    .map((q) => {
      const snapshot = q.snapshot;
      const parts: string[] = [];

      parts.push(`<div class="question-no">第${q.sortOrder + 1}题</div>`);

      // 题干
      if (snapshot.questionText && snapshot.questionText.trim().length > 0) {
        parts.push(`<div class="question-text">${formatMathForHtml(escapeHtml(normalizeMathText(snapshot.questionText)))}</div>`);
      }

      // 选项（如果存在）
      if (snapshot.options && snapshot.options.length > 0) {
        const optionsHtml = snapshot.options
          .map((o) => `<div class="option-line">${escapeHtml(o.label)}. ${formatMathForHtml(escapeHtml(normalizeMathText(o.text)))}</div>`)
          .join('');
        parts.push(`<div class="options">${optionsHtml}</div>`);
      }

      // 试卷为纯文字排版，不渲染任何图片

      // 公式：LaTeX 以普通文本降级显示（不引入 KaTeX）
      if (snapshot.formulaText && snapshot.formulaText.trim().length > 0) {
        parts.push(`<div class="formula">公式：${escapeHtml(snapshot.formulaText)}</div>`);
      }

      // 解答空间
      if (includeAnswerSpace) {
        const isChoice = (snapshot.options?.length ?? 0) > 0;
        parts.push(`<div class="answer-space${isChoice ? ' short' : ''}"></div>`);
      }

      // 答案（教师版）
      if (includeAnswer && snapshot.answer && snapshot.answer.trim().length > 0) {
        parts.push(`<div class="answer-zone">答案：${escapeHtml(normalizeMathText(snapshot.answer))}</div>`);
      }

      return `<div class="question-block">${parts.join('\n')}</div>`;
    })
    .join('\n');

  const footer = `${escapeHtml(input.title)} · 共 ${input.questions.length} 题`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
@page {
  size: A4;
  margin: 15mm;
}
html, body { margin: 0; padding: 0; }
body {
  font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', -apple-system, 'Segoe UI', sans-serif;
  font-size: 11pt;
  line-height: 1.6;
  color: #1a1a1a;
}
.paper-header { text-align: center; margin-bottom: 10px; }
.paper-title { font-size: 17pt; font-weight: 700; letter-spacing: 1px; }
.paper-subject { font-size: 11pt; margin-top: 4px; }
.info-row { display: flex; justify-content: space-between; margin: 10px 0 16px; font-size: 11pt; }
.info-item .underline { display: inline-block; min-width: 90px; border-bottom: 1px solid #333; }
.question-block {
  page-break-inside: avoid;
  margin-bottom: 18px;
}
.question-no { font-weight: 700; font-size: 12pt; }
.question-text { margin: 4px 0; white-space: pre-wrap; }
.options { margin: 4px 0 4px 14px; }
.option-line { margin: 1px 0; }
.question-image { max-width: 100%; max-height: 120mm; object-fit: contain; margin: 6px 0; }
.formula { margin: 4px 0; font-style: italic; color: #333; }
.answer-space { margin-top: 10px; height: 70px; border-bottom: 1px solid #999; }
.answer-space.short { height: 40px; }
.answer-zone { margin-top: 12px; border-top: 1px dashed #999; padding-top: 6px; font-size: 10pt; }
.page-footer {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 9pt;
  color: #888;
}
</style>
</head>
<body>
<div class="paper-header">
  <div class="paper-title">${escapeHtml(input.title)}</div>
  <div class="paper-subject">科目：${escapeHtml(input.subjectName)}</div>
</div>
<div class="info-row">
  <div class="info-item">姓名：<span class="underline">&nbsp;</span></div>
  <div class="info-item">班级：<span class="underline">&nbsp;</span></div>
  <div class="info-item">日期：<span class="underline">&nbsp;</span></div>
</div>
${questionsHtml}
<div class="page-footer">${footer}</div>
</body>
</html>`;
}

export interface PaperPdfGenerateOptions {
  printer?: typeof Print;
  reader?: FileReader;
}

/**
 * 生成 A4 PDF 文件（空试卷禁止生成；单题图片失败不影响整卷）。
 * 返回 PDF 文件 URI（printToFileAsync 输出）。
 */
const AI_CONTAMINATION_KEYWORDS = ['我们根据', '生成一道', '类似题', '以下是', '分析', '思路'];

function hasAiContamination(text: string): boolean {
  return AI_CONTAMINATION_KEYWORDS.some((kw) => text.includes(kw));
}

export async function generatePaperPdf(
  input: PaperPdfInput,
  opts: PaperPdfGenerateOptions = {},
): Promise<PaperPdfResult> {
  if (!input.questions || input.questions.length === 0) {
    throw new PaperPdfError('空试卷：没有题目，禁止生成 PDF');
  }

  for (const q of input.questions) {
    if (hasAiContamination(q.snapshot.questionText)) {
      console.log('[PaperGuard] blocked_ai_generated_text=true');
      throw new PaperPdfError('检测到 AI 生成说明文字，禁止写入 PDF');
    }
  }

  // 试卷为纯文字排版，不读取任何图片
  const questions = input.questions;

  const html = buildPaperHtml({ ...input, questions });

  try {
    const printer = opts.printer ?? Print;
    const result = await printer.printToFileAsync({ html });
    return { uri: result.uri, numberOfPages: result.numberOfPages };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new PaperPdfError(`PDF 生成失败: ${msg}`);
  }
}
