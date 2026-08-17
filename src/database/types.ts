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
