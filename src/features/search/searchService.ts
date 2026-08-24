/**
 * src/features/search/searchService.ts
 * 本地搜索服务：错题 + 试卷，全部走 Repository。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import { WrongQuestionRepository } from '../../database/repositories/WrongQuestionRepository';
import { PaperRepository } from '../../database/repositories/PaperRepository';
import type { SubjectId } from '../../core/subjects';

export type SearchResultItem =
  | {
      type: 'mistake';
      id: string;
      title: string;
      subjectId: SubjectId;
      questionText: string;
      knowledgePoints: string[];
      createdAt: string;
    }
  | {
      type: 'paper';
      id: string;
      title: string;
      subjectId: SubjectId;
      questionCount: number;
      createdAt: string;
    };

function safeParseJson(raw: string): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseKnowledgePoints(raw: string): string[] {
  const parsed = safeParseJson(raw);
  if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
  return [];
}

function extractQuestionText(raw: string): string {
  const parsed = safeParseJson(raw);
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as { questionText?: unknown };
    if (typeof obj.questionText === 'string') return obj.questionText;
  }
  return '';
}

export async function searchAll(db: SQLiteDatabase, keyword: string): Promise<SearchResultItem[]> {
  const trimmed = keyword.trim();
  if (!trimmed) return [];

  const wrongRepo = new WrongQuestionRepository(db);
  const paperRepo = new PaperRepository(db);

  const [wrongRows, paperRows] = await Promise.all([
    wrongRepo.search(trimmed),
    paperRepo.search(trimmed),
  ]);

  const mistakes: SearchResultItem[] = wrongRows.map((row) => ({
    type: 'mistake',
    id: row.id,
    title: row.title,
    subjectId: row.subjectId,
    questionText: extractQuestionText(row.visionResult) || row.extractedText || row.title,
    knowledgePoints: parseKnowledgePoints(row.knowledgePoints),
    createdAt: row.createdAt,
  }));

  const papers: SearchResultItem[] = paperRows.map((row) => ({
    type: 'paper',
    id: row.id,
    title: row.title,
    subjectId: row.subjectId,
    questionCount: row.questionCount,
    createdAt: row.createdAt,
  }));

  return [...mistakes, ...papers];
}
