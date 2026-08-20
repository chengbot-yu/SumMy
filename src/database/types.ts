/**
 * database/types.ts —— 数据库行类型定义。
 *
 * 与 SQL 表结构一一对应。所有字段名使用 snake_case（数据库风格）。
 * 应用层 Service/Repository 接口使用 camelCase，Repository 内部做转换。
 */

import type { SubjectId } from '../core/subjects';

// ── subjects ──────────────────────────────────────────────

export interface SubjectRow {
  id: SubjectId;
  name: string;
}

// ── wrong_questions ───────────────────────────────────────

/** 错题主状态：整体处理进度。 */
export type WrongQuestionStatus = 'pending' | 'processing' | 'completed' | 'failed';

/** 视觉模型处理状态（Model A）。 */
export type VisionStatus = '' | 'pending' | 'processing' | 'completed' | 'failed';

/** AI 分析处理状态（Model B）。 */
export type AnalysisStatus = '' | 'pending' | 'processing' | 'completed' | 'failed';

export interface WrongQuestionRow {
  id: string;
  subject_id: SubjectId;
  title: string;
  status: WrongQuestionStatus;

  // ── 视觉模型预留（Model A：Vision / OCR）──
  vision_status: VisionStatus;
  vision_provider: string;      // 如 'gpt-4o'、'qwen-vl' 等（未来填入）
  vision_model: string;         // 具体模型版本（未来填入）
  extracted_text: string;       // OCR 提取的文本
  ocr_confidence: number;       // OCR 置信度 0-1
  vision_result: string;        // Vision 完整结构化 JSON（Phase 4.2 新增）

  // ── AI 分析预留（Model B：通用 LLM）──
  analysis_status: AnalysisStatus;
  analysis_provider: string;    // 如 'deepseek'、'openai' 等（未来填入）
  analysis_model: string;       // 具体模型版本（未来填入）
  analysis_result: string;      // AI 分析全文（JSON 或纯文本）
  knowledge_points: string;     // JSON 数组：知识点列表
  error_reason: string;         // 错误原因
  difficulty: number;           // 难度 0-1

  // ── 用户数据 ──
  user_answer: string;
  correct_answer: string;
  analysis: string;             // 解析
  chapter: string;              // 章节
  favorite: number;             // 收藏标记：0=未收藏，1=已收藏（Phase 5.1）

  created_at: string;           // ISO 8601
  updated_at: string;           // ISO 8601
}

// ── image_records ─────────────────────────────────────────

export interface ImageRecordRow {
  id: string;
  question_id: string;
  file_path: string;            // 相对路径（相对于 documentDirectory）
  original_uri: string;         // 原始 picker URI 备份
  file_hash: string;            // 预留：完整性校验
  sort_order: number;
  source: 'camera' | 'library';
  created_at: string;
}

// ── app_settings ──────────────────────────────────────────

export interface AppSettingsRow {
  key: string;
  value: string;
}

// ── knowledge_profile（Phase 6.4 学习画像）──────────────

/** 掌握度趋势（由画像计算服务维护）。 */
export type MasteryTrend = 'unknown' | 'strong' | 'medium' | 'weak';

/** 学习画像行：按 (subject_id, knowledge_point) 聚合的知识点掌握度。 */
export interface KnowledgeProfileRow {
  id: string;
  subject_id: string;
  knowledge_point: string;
  category: string;
  wrong_count: number;
  correct_count: number;
  total_attempts: number;
  mastery: number;           // 0-1
  trend: MasteryTrend;
  last_wrong_at: string | null;
  last_correct_at: string | null;
  created_at: string;
  updated_at: string;
}

// ── training_attempts（Phase 7.3 训练作答记录）────────────

/** 训练作答记录行：一次类似题训练的结果。 */
export interface TrainingAttemptRow {
  id: string;
  subject_id: string;
  knowledge_point: string;
  question_id: string;
  is_correct: number;        // 0/1
  difficulty: number;
  created_at: string;
}

// ── papers / paper_questions（Phase 9.1 试卷存储）──────────

/** 试卷状态：draft 草稿 / completed 已生成。 */
export type PaperStatus = 'draft' | 'completed';

/** 试卷行：一次组卷生成的基本信息。 */
export interface PaperRow {
  id: string;
  title: string;
  subject_id: string;
  question_count: number;
  /** 组卷参数 JSON（如 {subject, difficulty, knowledgePoints, questionCount}）。 */
  config: string;
  status: PaperStatus;
  created_at: string;
  updated_at: string;
}

/** 试卷题目行：试卷包含的错题（snapshot 为素材快照 JSON，防错题后续修改影响历史试卷）。 */
export interface PaperQuestionRow {
  id: string;
  paper_id: string;
  wrong_question_id: string;
  sort_order: number;
  /** 题目素材快照 JSON（questionText/options/image/answer/knowledgePoints/difficulty）。 */
  snapshot: string;
  created_at: string;
}
