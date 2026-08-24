/**
 * features/paper/paperGenerator.ts —— 规则组卷引擎（Phase 9.3）。
 *
 * 输入：{ subject, questionCount, difficulty?, knowledgePoints?, questionIds?, sortMode? }
 * 输出：生成一张 Paper（papers + paper_questions snapshot）。
 *
 * 规则：
 *   1. 科目隔离（数学试卷不出现语文题）
 *   2. questionIds 优先（指定题优先，不足从候选补充）
 *   3. 难度过滤（easy/medium/hard；未指定不过滤）
 *   4. 数量控制（最多 questionCount；不足返回实际数量，不强造题）
 *   5. 去重（同一 wrong_question_id 不重复进卷）
 *   6. 排序（recent / difficulty / random；无 AI 排序）
 *
 * 错误处理：
 *   - 无符合条件候选 → PaperGenerationError（明确错误）
 *   - 候选不足 → 返回实际数量（不报错）
 *   - JSON 异常题 → 跳过
 *   - 数据库写入失败 → 事务回滚，不产生半成品试卷
 *
 * 注：数据位于客户端本地 SQLite（expo-sqlite），本引擎运行在客户端数据层
 *     （服务端无访问本地数据库能力），使用 Phase 9.2 Repository。
 */

import type { SQLiteDatabase } from 'expo-sqlite';
import type { SubjectId } from '../../core/subjects';
import { isSubjectId } from '../../core/subjects';
import { subjectDisplayName } from '../../core/subjectNames';
import { getDatabase } from '../../database/db';
import { SettingsRepository } from '../../database/repositories/SettingsRepository';
import { getLocalProviderById } from '../../ai/providerStorage';
import { generateQuestionWithProvider } from '../../ai/localAiClient';
import { parseProviderJson } from '../../ai/parseJson';
import { MistakeSelectionRepository, extractQuestionMaterial, type QuestionMaterial } from '../../database/repositories/MistakeSelectionRepository';
import { PaperRepository, type PaperRecord } from '../../database/repositories/PaperRepository';
import { PaperQuestionRepository, type PaperQuestionRecord, type PaperQuestionSnapshot } from '../../database/repositories/PaperQuestionRepository';
import { ImageRecordRepository } from '../../database/repositories/ImageRecordRepository';
import type { WrongQuestionRow } from '../../database/types';

export type PaperSortMode = 'recent' | 'difficulty' | 'random';
export type PaperDifficultyFilter = 'easy' | 'medium' | 'hard';

export interface GeneratePaperInput {
  subject: SubjectId;
  questionCount: number;
  difficulty?: PaperDifficultyFilter;
  knowledgePoints?: string[];
  /** 用户指定错题 id（优先使用；不足时从候选补充）。 */
  questionIds?: string[];
  sortMode?: PaperSortMode;
  /** 使用 AI 根据原错题生成新练习题（默认 false）。 */
  aiGenerate?: boolean;
  /** AI 生成进度回调（当前题号，总题数）。 */
  onProgress?: (current: number, total: number) => void;
}

export interface GeneratePaperResult {
  paper: PaperRecord;
  questions: PaperQuestionRecord[];
  /** 实际入卷题目数（<= questionCount）。 */
  selectedCount: number;
  requestedCount: number;
}

/** 依赖注入（测试用）；缺省从 getDatabase() 构建真实 Repository。 */
export interface PaperGeneratorDeps {
  db?: SQLiteDatabase;
  selectionRepo?: MistakeSelectionRepository;
  paperRepo?: PaperRepository;
  paperQuestionRepo?: PaperQuestionRepository;
  imageRepo?: ImageRecordRepository;
}

/** 组卷业务错误（明确错误信息）。 */
export class PaperGenerationError extends Error {}

/** 难度档位区间（difficulty 列 0-1）：easy <0.4 / medium 0.4-0.7 / hard >=0.7。 */
const DIFFICULTY_RANGES: Record<PaperDifficultyFilter, { min: number; max: number }> = {
  easy: { min: 0, max: 0.4 },
  medium: { min: 0.4, max: 0.7 },
  hard: { min: 0.7, max: 1.01 },
};

function passesDifficulty(diff: number, filter?: PaperDifficultyFilter): boolean {
  if (!filter) return true;
  const range = DIFFICULTY_RANGES[filter];
  return diff >= range.min && diff < range.max;
}

function matchesKnowledgePoints(actual: string[], requested?: string[]): boolean {
  if (!requested || requested.length === 0) return true;
  return actual.some((kp) => requested.some((req) => kp.includes(req) || req.includes(kp)));
}

/** 素材是否可用：题干非空或有完整多题列表；否则视为异常题（JSON 异常/无内容）跳过。 */
function isMaterialUsable(material: QuestionMaterial): boolean {
  return material.questionText.trim().length > 0 || (material.visionQuestions?.length ?? 0) > 0;
}

/** Fisher-Yates 洗牌（返回新数组）。 */
function shuffle<T>(source: T[]): T[] {
  const arr = [...source];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface Candidate {
  row: WrongQuestionRow;
  sortKey: number;
}

async function getActiveProviderConfig(db: SQLiteDatabase) {
  const repo = new SettingsRepository(db);
  const [providerId, examModel, analysisModel, selectedModel] = await Promise.all([
    repo.get('ai_selected_provider_id'),
    repo.get('ai_exam_model'),
    repo.get('ai_analysis_model'),
    repo.get('ai_selected_model'),
  ]);
  if (!providerId) return null;
  const provider = await getLocalProviderById(providerId);
  if (!provider) return null;
  const model = examModel || analysisModel || selectedModel;
  if (!model) throw new PaperGenerationError('请先选择 AI 模型');
  return { ...provider, models: [model] };
}

/**
 * 生成试卷（核心组卷逻辑）。
 * 失败语义：
 *   - 输入非法（科目/questionCount）→ PaperGenerationError
 *   - 无符合条件候选 → PaperGenerationError（明确错误）
 *   - 候选不足 → 返回实际数量
 *   - 数据库写入失败 → 事务回滚，reject PaperGenerationError
 */
export async function generatePaper(
  input: GeneratePaperInput,
  deps: PaperGeneratorDeps = {},
): Promise<GeneratePaperResult> {
  if (!isSubjectId(input.subject)) {
    throw new PaperGenerationError(`非法科目: ${input.subject}`);
  }
  if (!Number.isInteger(input.questionCount) || input.questionCount <= 0) {
    throw new PaperGenerationError('questionCount 必须是正整数');
  }

  const db = deps.db ?? (await getDatabase());
  const selectionRepo = deps.selectionRepo ?? new MistakeSelectionRepository(db);
  const paperRepo = deps.paperRepo ?? new PaperRepository(db);
  const paperQuestionRepo = deps.paperQuestionRepo ?? new PaperQuestionRepository(db);
  const imageRepo = deps.imageRepo ?? new ImageRecordRepository(db);

  const usedIds = new Set<string>();
  const selected: Candidate[] = [];

  // ── 1. 用户指定题目优先（科目隔离 + 难度/知识点/可用性过滤 + 去重）──
  if (input.questionIds && input.questionIds.length > 0) {
    const specified = await selectionRepo.listRawByIds(input.questionIds);
    for (const row of specified) {
      if (selected.length >= input.questionCount) break;
      if (usedIds.has(row.id)) continue;
      if (row.subject_id !== input.subject) continue; // 科目隔离：跨科题剔除
      if (!passesDifficulty(row.difficulty, input.difficulty)) continue;
      const material = extractQuestionMaterial(row);
      if (!isMaterialUsable(material)) continue;      // JSON 异常题跳过
      if (!matchesKnowledgePoints(material.knowledgePoints, input.knowledgePoints)) continue;
      usedIds.add(row.id);
      selected.push({ row, sortKey: Date.parse(row.created_at) || 0 });
    }
  }

  // ── 2. 候选补充（不足 questionCount 时从科目候选获取）──
  if (selected.length < input.questionCount) {
    const range = input.difficulty ? DIFFICULTY_RANGES[input.difficulty] : undefined;
    const candidates = await selectionRepo.listRawBySubject(
      input.subject,
      range ? { difficultyMin: range.min, difficultyMax: range.max } : undefined,
    );
    for (const row of candidates) {
      if (selected.length >= input.questionCount) break;
      if (usedIds.has(row.id)) continue;
      if (!passesDifficulty(row.difficulty, input.difficulty)) continue;
      const material = extractQuestionMaterial(row);
      if (!isMaterialUsable(material)) continue;
      if (!matchesKnowledgePoints(material.knowledgePoints, input.knowledgePoints)) continue;
      usedIds.add(row.id);
      selected.push({ row, sortKey: Date.parse(row.created_at) || 0 });
    }
  }

  if (selected.length === 0) {
    throw new PaperGenerationError(`无符合条件候选：科目 ${input.subject} 没有可用错题`);
  }

  // ── 3. 排序（recent / difficulty / random；无 AI 排序）──
  const sortMode: PaperSortMode = input.sortMode ?? 'recent';
  let ordered: Candidate[];
  if (sortMode === 'recent') {
    ordered = [...selected].sort((a, b) => b.sortKey - a.sortKey);
  } else if (sortMode === 'difficulty') {
    ordered = [...selected].sort((a, b) => a.row.difficulty - b.row.difficulty);
  } else {
    ordered = shuffle(selected);
  }

  // ── 4. 数量截断 + snapshot 构建（含图片引用）──
  const finalRows = ordered.slice(0, input.questionCount);
  const items: Array<{ wrongQuestionId: string; snapshot: PaperQuestionSnapshot }> = [];
  if (input.aiGenerate) {
    const provider = await getActiveProviderConfig(db);
    if (!provider) {
      throw new PaperGenerationError('请先配置并选择 AI Provider，才能使用 AI 生成新题');
    }
    for (const [index, { row }] of finalRows.entries()) {
      input.onProgress?.(index + 1, finalRows.length);
      const images = await imageRepo.listByQuestion(row.id);
      const material = extractQuestionMaterial(row, images.map((img) => img.filePath));
      if (!material.questionText.trim()) {
        throw new PaperGenerationError('缺少错题内容，无法生成针对性练习');
      }
      const gen = await generateQuestionWithProvider(provider, {
        subjectId: row.subject_id,
        knowledgePoint: material.knowledgePoints[0] ?? '',
        sourceQuestion: material.questionText,
        questionType: material.questionType || undefined,
      });
      if (!gen.success || !gen.content) {
        throw new PaperGenerationError(`AI 生成题目失败: ${gen.error ?? '未知错误'}`);
      }
      // 开发诊断：只记录安全信息，不记录用户错题原文
      const rawPreview = gen.content
        .slice(0, 200)
        .replace(/(questionText|question|title|answer|solution|correctAnswer)["']?\s*[:=]\s*["'][^"']*/gi, '$1: "<hidden>"');
      const rawTail = gen.content
        .slice(-120)
        .replace(/(questionText|question|title|answer|solution|correctAnswer)["']?\s*[:=]\s*["'][^"']*/gi, '$1: "<hidden>"');
      console.log('[ExamAI] raw', JSON.stringify({ length: gen.content.length, preview: rawPreview }));
      console.log('[ExamAI] raw shape', JSON.stringify({
        hasBrace: gen.content.includes('{'),
        firstBrace: gen.content.indexOf('{'),
        lastBrace: gen.content.lastIndexOf('}'),
        hasFence: gen.content.includes('```'),
        tail: rawTail,
      }));

      // 开发诊断：parser 入口信息
      console.log('[ExamAI] parser entry', JSON.stringify({
        contentType: typeof gen.content,
        isArray: Array.isArray(gen.content),
        contentLength: typeof gen.content === 'string' ? gen.content.length : undefined,
      }));

      let raw: unknown;
      try {
        raw = parseProviderJson(gen.content);
      } catch (err) {
        console.log('[ExamAI] parse error', err instanceof Error ? err.message : String(err));
        throw new PaperGenerationError('AI返回格式无法解析，请检查模型输出格式');
      }

      // 开发诊断：只记录结构，不记录内容
      if (raw && typeof raw === 'object') {
        const obj = raw as Record<string, unknown>;
        console.log(
          '[ExamAI] output structure',
          JSON.stringify({
            type: Array.isArray(raw) ? 'array' : 'object',
            topKeys: Object.keys(obj),
            questionsLength: Array.isArray(obj.questions) ? (obj.questions as unknown[]).length : undefined,
            hasData: !!obj.data,
          }),
        );
      }

      let normalized = raw as Record<string, unknown>;
      if (Array.isArray(normalized)) {
        normalized = (normalized[0] ?? {}) as Record<string, unknown>;
      }
      if (normalized.data && typeof normalized.data === 'object' && !Array.isArray(normalized.data)) {
        normalized = normalized.data as Record<string, unknown>;
      }
      if (!normalized.questionText && Array.isArray(normalized.questions) && (normalized.questions as unknown[]).length > 0) {
        normalized = (normalized.questions as Record<string, unknown>[])[0] ?? {};
      }

      // 字段映射：question/title → questionText；correctAnswer/solution → answer；choices → options
      const mapped: Record<string, unknown> = { ...normalized };
      if (!mapped.questionText && typeof mapped.question === 'string') mapped.questionText = mapped.question;
      if (!mapped.questionText && typeof mapped.title === 'string') mapped.questionText = mapped.title;
      if (!mapped.answer && typeof mapped.correctAnswer === 'string') mapped.answer = mapped.correctAnswer;
      if (!mapped.answer && typeof mapped.solution === 'string') mapped.answer = mapped.solution;
      if (!mapped.options && Array.isArray(mapped.choices)) mapped.options = mapped.choices;

      const generated = mapped as {
        subjectId?: string;
        questionText?: string;
        options?: Array<{ label?: string; text?: string }>;
        answer?: string;
        difficulty?: number;
        questionType?: string;
      };
      const missing: string[] = [];
      if (!generated.questionText) missing.push('questionText');
      if (!generated.answer) missing.push('answer');
      if (missing.length > 0) {
        throw new PaperGenerationError(`AI返回成功，但题目字段缺失: ${missing.join('、')}`);
      }
      if (generated.subjectId && generated.subjectId !== row.subject_id) {
        throw new PaperGenerationError('AI 生成题目科目与原错题不一致，已取消保存');
      }
      items.push({
        wrongQuestionId: row.id,
        snapshot: {
          questionText: generated.questionText!,
          options: (generated.options ?? []).filter((o): o is { label: string; text: string } => typeof o.label === 'string' && typeof o.text === 'string'),
          image: null,
          answer: generated.answer!,
          knowledgePoints: material.knowledgePoints,
          difficulty: typeof generated.difficulty === 'number' ? generated.difficulty : material.difficulty,
        },
      });
    }
  } else {
    for (const { row } of finalRows) {
      const images = await imageRepo.listByQuestion(row.id);
      const material = extractQuestionMaterial(row, images.map((img) => img.filePath));
      items.push({
        wrongQuestionId: row.id,
        snapshot: {
          questionText: material.questionText,
          options: material.options,
          image: material.images[0] ?? null,
          answer: material.correctAnswer,
          knowledgePoints: material.knowledgePoints,
          difficulty: material.difficulty,
          ...(material.formulaText ? { formulaText: material.formulaText } : {}),
        },
      });
    }
  }

  // ── 5. 创建 paper + 写入 paper_questions（事务：失败不产生半成品）──
  const config: Record<string, unknown> = {
    subject: input.subject,
    questionCount: input.questionCount,
    difficulty: input.difficulty,
    knowledgePoints: input.knowledgePoints,
    sortMode,
  };
  const title = `${subjectDisplayName(input.subject)}错题卷`;

  try {
    let paper: PaperRecord | null = null;
    await db.withTransactionAsync(async () => {
      const created = await paperRepo.createPaper({
        title,
        subjectId: input.subject,
        config,
        status: 'completed',
      });
      await paperQuestionRepo.addQuestions(created.id, items);
      await paperRepo.updateQuestionCount(created.id, items.length);
      paper = created;
    });
    const questions = await paperQuestionRepo.getQuestionsByPaperId(paper!.id);
    return {
      paper: paper!,
      questions,
      selectedCount: items.length,
      requestedCount: input.questionCount,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new PaperGenerationError(`生成试卷失败（已回滚，未产生半成品）: ${msg}`);
  }
}
