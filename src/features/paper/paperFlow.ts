/**
 * features/paper/paperFlow.ts —— 试卷生成流程编排（Phase 9.5 最小前端闭环）。
 *
 * 串联：paperGenerator（错题 → Paper）→ paperPdfGenerator（Paper → A4 PDF）。
 * 提供前端创建试卷所需的最小参数模型与选择工具（纯函数，可单测）。
 */

import type { SubjectId } from '../../core/subjects';
import { subjectDisplayName } from '../../core/subjectNames';
import { generatePaper, PaperGenerationError, type GeneratePaperInput, type PaperSortMode } from './paperGenerator';
import { generatePaperPdf, PaperPdfError, type PaperPdfResult } from './pdf/paperPdfGenerator';
import type { PaperQuestionSnapshot } from '../../database/repositories/PaperQuestionRepository';
import type { PaperRecord } from '../../database/repositories/PaperRepository';

/** 前端创建试卷最小参数。 */
export interface PaperFlowInput {
  subject: SubjectId;
  questionCount: number;
  /** 用户勾选的错题 id（空 → 明确错误提示）。 */
  selectedQuestionIds: string[];
  /** 排序方式（默认 recent）。 */
  sortMode?: PaperSortMode;
  /** 是否使用 AI 根据原错题生成新练习题（默认 false）。 */
  aiGenerate?: boolean;
}

export interface PaperFlowResult {
  paper: PaperRecord;
  pdf: PaperPdfResult;
  selectedCount: number;
}

export interface PaperFlowDeps {
  generator?: typeof generatePaper;
  pdfGenerator?: typeof generatePaperPdf;
}

/**
 * 创建试卷并生成 PDF。
 * 错误语义：
 *   - 未选择错题 → PaperGenerationError「请先选择错题」
 *   - 错题不足 / 组卷失败 → PaperGenerationError（明确信息）
 *   - PDF 失败 → PaperPdfError「PDF 生成失败…」
 */
export async function createPaperAndPdf(
  input: PaperFlowInput,
  deps: PaperFlowDeps = {},
): Promise<PaperFlowResult> {
  if (!input.selectedQuestionIds || input.selectedQuestionIds.length === 0) {
    throw new PaperGenerationError('请先选择错题');
  }

  const generator = deps.generator ?? generatePaper;
  const pdfGenerator = deps.pdfGenerator ?? generatePaperPdf;

  const genInput: GeneratePaperInput = {
    subject: input.subject,
    questionCount: input.questionCount,
    questionIds: input.selectedQuestionIds,
    sortMode: input.sortMode ?? 'recent',
    aiGenerate: input.aiGenerate ?? false,
  };

  const generated = await generator(genInput);

  const pdf = await pdfGenerator({
    title: generated.paper.title,
    subjectName: subjectDisplayName(input.subject),
    questions: generated.questions.map((q) => ({
      sortOrder: q.sortOrder,
      snapshot: q.snapshot as PaperQuestionSnapshot,
    })),
  });

  return { paper: generated.paper, pdf, selectedCount: generated.selectedCount };
}

/** 选择集合切换（纯函数）：已选则移除，未选则加入。 */
export function toggleQuestionSelection(selectedIds: string[], questionId: string): string[] {
  return selectedIds.includes(questionId)
    ? selectedIds.filter((id) => id !== questionId)
    : [...selectedIds, questionId];
}

/** 选择数量合法校验：题量需在 1-50 之间（产品上限）。 */
export function validateQuestionCount(count: number): string | null {
  if (!Number.isInteger(count) || count <= 0) return '题量必须大于 0';
  if (count > 50) return '题量不能超过 50';
  return null;
}
