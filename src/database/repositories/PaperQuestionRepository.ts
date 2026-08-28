/**
 * database/repositories/PaperQuestionRepository.ts —— 试卷题目 Repository（Phase 9.2）。
 *
 * 负责 paper_questions 表操作（试卷包含的错题 + 素材快照）。
 * snapshot 为 JSON 文本列：保存生成试卷时的题目素材（questionText/options/image/answer/
 * knowledgePoints/difficulty），即使原错题后续被修改/删除，历史试卷保持原样。
 * 支持 sort_order（题号顺序）与批量写入。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { generateUUID } from '../../core/uuid';
import type { PaperQuestionRow } from '../types';

/** 题目素材快照（组卷时保存，防错题后续变化影响试卷）。 */
export interface PaperQuestionSnapshot {
  questionText: string;
  options: Array<{ label: string; text: string }>;
  /** 图片引用（image_records.file_path 相对路径；无图为 null）。 */
  image: string | null;
  answer: string;
  /** 学生实际作答（可选；与 answer 严格区分）。 */
    studentAnswer?: string;
  diagramType?: string;
  diagramDescription?: string;
  hint?: string;
  knowledgePoints: string[];
  difficulty: number;
  /** 公式 LaTeX 文本（可选；PDF 渲染时以普通文本降级显示）。 */
  formulaText?: string;
}

export interface PaperQuestionRecord {
  id: string;
  paperId: string;
  wrongQuestionId: string;
  sortOrder: number;
  snapshot: PaperQuestionSnapshot;
  createdAt: string;
}

export interface AddPaperQuestionInput {
  paperId: string;
  wrongQuestionId: string;
  snapshot?: Partial<PaperQuestionSnapshot>;
  sortOrder?: number;
}

/** 安全解析 snapshot JSON：非法/缺失返回空快照（不 crash）。 */
function safeParseSnapshot(raw: string): PaperQuestionSnapshot {
  const empty: PaperQuestionSnapshot = {
    questionText: '', options: [], image: null, answer: '', knowledgePoints: [], difficulty: 0,
  };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<PaperQuestionSnapshot>;
    return {
      questionText: typeof parsed.questionText === 'string' ? parsed.questionText : '',
      options: Array.isArray(parsed.options) ? parsed.options as Array<{ label: string; text: string }> : [],
      image: typeof parsed.image === 'string' ? parsed.image : null,
      answer: typeof parsed.answer === 'string' ? parsed.answer : '',
      knowledgePoints: Array.isArray(parsed.knowledgePoints) ? parsed.knowledgePoints as string[] : [],
      difficulty: typeof parsed.difficulty === 'number' ? parsed.difficulty : 0,
            ...(typeof parsed.studentAnswer === 'string' ? { studentAnswer: parsed.studentAnswer } : {}),
      ...(typeof parsed.diagramType === 'string' ? { diagramType: parsed.diagramType } : {}),
      ...(typeof parsed.diagramDescription === 'string' ? { diagramDescription: parsed.diagramDescription } : {}),
      ...(typeof parsed.hint === 'string' ? { hint: parsed.hint } : {}),
      ...(typeof parsed.formulaText === 'string' ? { formulaText: parsed.formulaText } : {}),
    };
  } catch {
    return empty;
  }
}

function toRecord(row: PaperQuestionRow): PaperQuestionRecord {
  return {
    id: row.id,
    paperId: row.paper_id,
    wrongQuestionId: row.wrong_question_id,
    sortOrder: row.sort_order,
    snapshot: safeParseSnapshot(row.snapshot),
    createdAt: row.created_at,
  };
}

function buildSnapshot(snapshot?: Partial<PaperQuestionSnapshot>): PaperQuestionSnapshot {
  return {
    questionText: snapshot?.questionText ?? '',
    options: snapshot?.options ?? [],
    image: snapshot?.image ?? null,
    answer: snapshot?.answer ?? '',
    knowledgePoints: snapshot?.knowledgePoints ?? [],
    difficulty: snapshot?.difficulty ?? 0,
    ...(snapshot?.formulaText !== undefined ? { formulaText: snapshot.formulaText } : {}),
  };
}

export class PaperQuestionRepository {
  constructor(private db: SQLiteDatabase) {}

  /** 向试卷添加单道题目。 */
  async addQuestion(input: AddPaperQuestionInput): Promise<PaperQuestionRecord> {
    const id = generateUUID();
    const now = new Date().toISOString();
    const sortOrder = input.sortOrder ?? 0;
    const snapshot = buildSnapshot(input.snapshot);

    await this.db.runAsync(
      `INSERT INTO paper_questions (id, paper_id, wrong_question_id, sort_order, snapshot, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      input.paperId,
      input.wrongQuestionId,
      sortOrder,
      JSON.stringify(snapshot),
      now,
    );

    return { id, paperId: input.paperId, wrongQuestionId: input.wrongQuestionId, sortOrder, snapshot, createdAt: now };
  }

  /** 批量添加题目（按数组顺序分配 sort_order）。 */
  async addQuestions(
    paperId: string,
    items: Array<{ wrongQuestionId: string; snapshot?: Partial<PaperQuestionSnapshot>; sortOrder?: number }>,
  ): Promise<PaperQuestionRecord[]> {
    const records: PaperQuestionRecord[] = [];
    for (const [index, item] of items.entries()) {
      const record = await this.addQuestion({
        paperId,
        wrongQuestionId: item.wrongQuestionId,
        snapshot: item.snapshot,
        sortOrder: item.sortOrder ?? index,
      });
      records.push(record);
    }
    return records;
  }

  /** 读取某试卷的全部题目（按 sort_order 升序）。 */
  async getQuestionsByPaperId(paperId: string): Promise<PaperQuestionRecord[]> {
    const rows = await this.db.getAllAsync<PaperQuestionRow>(
      'SELECT * FROM paper_questions WHERE paper_id = ? ORDER BY sort_order ASC',
      paperId,
    );
    return rows.map(toRecord);
  }

  /** 删除某试卷的全部题目（重建试卷时用；删除试卷由 papers 级联处理）。 */
  async deleteQuestions(paperId: string): Promise<void> {
    await this.db.runAsync('DELETE FROM paper_questions WHERE paper_id = ?', paperId);
  }
}
