/**
 * database/repositories/MistakeSelectionRepository.ts —— 错题素材读取 Repository（Phase 9.2）。
 *
 * 只负责「读取」错题素材，供未来组卷引擎使用：
 *   - 按科目查询（支持 difficulty 区间筛选）
 *   - 批量查询（按 id 列表）
 *   - 安全素材解析（vision_result 缺失 / 旧数据 JSON 异常 / 多题 questions / 图片缺失 → 不 crash，返回安全空值）
 *
 * 约束：不做排序决策、不做组卷决策（本类只读）。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import type { SubjectId } from '../../core/subjects';
import { isSubjectId } from '../../core/subjects';
import type { WrongQuestionRow } from '../types';

export interface MistakeSelectionFilters {
  /** 难度区间（0-1，可选）。 */
  difficultyMin?: number;
  difficultyMax?: number;
}

/** 安全提取的题目素材（供组卷快照使用）。 */
export interface QuestionMaterial {
  questionText: string;
  options: Array<{ label: string; text: string }>;
  /** 图片引用列表（image_records.file_path；无图为空数组）。 */
  images: string[];
  questionType: string;
  formulaText: string | null;
  diagramType: string;
  diagramDescription: string;
  hint: string;
  correctAnswer: string;
  studentAnswer: string;
  knowledgePoints: string[];
  difficulty: number;
  /** 是否有可用的 vision_result。 */
  hasVisionResult: boolean;
  /** 多题模式：完整题目列表（单题为 null）。 */
  visionQuestions: Array<{
    questionText: string;
    options: Array<{ label: string; text: string }>;
    studentAnswer: string | null;
  }> | null;
}

const EMPTY_MATERIAL: QuestionMaterial = {
  questionText: '',
  options: [],
  images: [],
  questionType: '',
  formulaText: null,
    diagramType: 'none',
  diagramDescription: '',
  hint: '',
  correctAnswer: '',
  studentAnswer: '',
  knowledgePoints: [],
  difficulty: 0,
  hasVisionResult: false,
  visionQuestions: null,
};

/** 安全解析 JSON：非法返回 null（不 crash）。 */
export function safeParseJson(raw: string | null | undefined): unknown | null {
  if (!raw || raw.trim().length === 0) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** 安全提取数组字段。 */
function safeStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function safeOptions(value: unknown): Array<{ label: string; text: string }> {
  const normalizeLine = (line: string): { label: string; text: string } | null => {
    const m = line.trim().match(/^([A-H])[.、．)]\s*(.*)$/);
    if (m) return { label: m[1], text: m[2].trim() };
    return line.trim() ? { label: '', text: line.trim() } : null;
  };

  if (!Array.isArray(value)) {
    if (typeof value === 'string') {
      return value.split('\n').map(normalizeLine).filter((o): o is { label: string; text: string } => !!o && o.text.length > 0);
    }
    return [];
  }

  const result: Array<{ label: string; text: string }> = [];
  for (const o of value) {
    if (typeof o === 'string') {
      const parsed = normalizeLine(o);
      if (parsed) result.push(parsed);
    } else if (o && typeof o === 'object') {
      const obj = o as { label?: unknown; text?: unknown };
      const label = typeof obj.label === 'string' ? obj.label : '';
      const text = typeof obj.text === 'string' ? obj.text : '';
      if (label.length > 0 || text.length > 0) result.push({ label, text });
    }
  }
  return result;
}

/**
 * 从原始错题行安全提取素材。
 * 容错：vision_result 缺失 / JSON 异常 / 多题 questions / 图片缺失 → 安全空值，不 crash。
 * @param imagePaths 该题图片的 file_path 列表（可用 ImageRecordRepository.listByQuestion 获取；可传空数组）。
 */
export function extractQuestionMaterial(
  row: WrongQuestionRow,
  imagePaths: string[] = [],
): QuestionMaterial {
  const material: QuestionMaterial = { ...EMPTY_MATERIAL, images: imagePaths };

  // 基础列（独立列，最可靠）
  material.difficulty = typeof row.difficulty === 'number' ? row.difficulty : 0;
    material.correctAnswer = row.correct_answer ?? '';
  const ar = safeParseJson(row.analysis_result);
  if (ar && typeof ar === 'object' && typeof (ar as Record<string, unknown>).hint === 'string') {
    material.hint = (ar as Record<string, string>).hint;
  }
  const kpJson = safeParseJson(row.knowledge_points);
  material.knowledgePoints = safeStringArray(kpJson);

  // vision_result（JSON 嵌套字段）
  const vr = safeParseJson(row.vision_result);
  if (!vr || typeof vr !== 'object') {
    // 无 vision_result（旧数据）：退回 extracted_text 作为题干
    material.questionText = row.extracted_text ?? '';
    return material;
  }
  const vo = vr as Record<string, unknown>;
  material.hasVisionResult = true;

  // 单题字段
  if (typeof vo.questionText === 'string') {
    material.questionText = vo.questionText;
  }
  material.options = safeOptions(vo.options);
    if (typeof vo.questionType === 'string') {
    material.questionType = vo.questionType;
  }
  if (typeof vo.diagramType === 'string' && vo.diagramType.length > 0) {
    material.diagramType = vo.diagramType;
  }
  if (typeof vo.diagramDescription === 'string') {
    material.diagramDescription = vo.diagramDescription;
  }
  if (typeof vo.formulaText === 'string' && vo.formulaText.length > 0) {
    material.formulaText = vo.formulaText;
  }
  if (typeof vo.correctAnswer === 'string' && vo.correctAnswer.length > 0) {
    material.correctAnswer = vo.correctAnswer;
  }
  if (typeof vo.studentAnswer === 'string') {
    material.studentAnswer = vo.studentAnswer;
  }

  // 多题模式：questions 数组（题干在数组内）
  if (Array.isArray(vo.questions) && vo.questions.length > 0) {
    material.visionQuestions = vo.questions
      .filter((q): q is { questionText?: unknown; options?: unknown; studentAnswer?: unknown } => !!q && typeof q === 'object')
      .map((q) => ({
        questionText: typeof q.questionText === 'string' ? q.questionText : '',
        options: safeOptions(q.options),
        studentAnswer: typeof q.studentAnswer === 'string' ? q.studentAnswer : null,
      }))
      .filter((q) => q.questionText.length > 0);
  }

  return material;
}

export class MistakeSelectionRepository {
  constructor(private db: SQLiteDatabase) {}

  /** 按科目查询错题原始行（可选 difficulty 区间筛选；不含组卷决策排序）。 */
  async listRawBySubject(subjectId: SubjectId, filters?: MistakeSelectionFilters): Promise<WrongQuestionRow[]> {
    if (!isSubjectId(subjectId)) {
      throw new Error(`[MistakeSelectionRepo] 非法科目: ${subjectId}`);
    }

    const conditions: string[] = ['subject_id = ?'];
    const values: (string | number)[] = [subjectId];
    if (filters?.difficultyMin !== undefined) {
      conditions.push('difficulty >= ?');
      values.push(filters.difficultyMin);
    }
    if (filters?.difficultyMax !== undefined) {
      conditions.push('difficulty <= ?');
      values.push(filters.difficultyMax);
    }

    return await this.db.getAllAsync<WrongQuestionRow>(
      `SELECT * FROM wrong_questions WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`,
      ...values,
    );
  }

  /** 批量查询：按错题 id 列表读取原始行（id 不存在自动跳过，不报错）。 */
  async listRawByIds(ids: string[]): Promise<WrongQuestionRow[]> {
    const unique = [...new Set(ids.filter((id) => id.length > 0))];
    if (unique.length === 0) return [];

    const placeholders = unique.map(() => '?').join(', ');
    return await this.db.getAllAsync<WrongQuestionRow>(
      `SELECT * FROM wrong_questions WHERE id IN (${placeholders})`,
      ...unique,
    );
  }
}
