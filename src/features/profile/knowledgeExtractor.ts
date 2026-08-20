/**
 * features/profile/knowledgeExtractor.ts —— 从错题行提取知识点（Phase 6.5）。
 *
 * 严格优先级：
 *   1. analysis_result.structuredKnowledgePoints[].name（新结构）
 *   2. knowledge_points（旧数据 string[]）
 *   3. 两者都不存在 → 跳过
 *
 * 禁止：
 *   - 从 errorReason 推断知识点
 *   - 从 analysis 文本猜知识点
 *   - 调用 AI 再分析
 *
 * 学科无关：对 math/chinese/foreign/politics/history/geography 一视同仁。
 */

import type { WrongQuestionRow } from '../../database/types';
import type { ExtractedKnowledgePoint } from './types';

/** analysis_result 中 structuredKnowledgePoints 项的结构（与后端 AnalysisOutput 对齐）。 */
interface StructuredKnowledgePointItem {
  name?: unknown;
  category?: unknown;
  confidence?: unknown;
}

/** 解析 analysis_result JSON（失败返回 null）。 */
function parseAnalysisResult(json: string): Record<string, unknown> | null {
  if (!json) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 从错题行提取知识点列表。
 * 返回空数组表示该错题没有可用知识点（调用方应跳过，不写入画像）。
 */
export function extractKnowledgePoints(row: WrongQuestionRow): ExtractedKnowledgePoint[] {
  const subjectId = row.subject_id;
  const questionId = row.id;
  const difficulty = typeof row.difficulty === 'number' && row.difficulty >= 0 ? row.difficulty : 0;
  const createdAt = row.created_at;

  const result: ExtractedKnowledgePoint[] = [];
  const seen = new Set<string>();

  // ── 优先级 1：analysis_result.structuredKnowledgePoints[].name ──
  const parsed = parseAnalysisResult(row.analysis_result);
  if (parsed) {
    const skp = parsed.structuredKnowledgePoints;
    if (Array.isArray(skp) && skp.length > 0) {
      for (const item of skp as StructuredKnowledgePointItem[]) {
        if (!item || typeof item.name !== 'string' || item.name.trim().length === 0) continue;
        const name = item.name.trim();
        if (seen.has(name)) continue;
        seen.add(name);
        result.push({
          subjectId,
          knowledgePoint: name,
          category: typeof item.category === 'string' ? item.category : '',
          confidence: typeof item.confidence === 'number' ? item.confidence : 0,
          questionId,
          difficulty,
          createdAt,
        });
      }
      // 结构化知识点存在且非空 → 以它为准，不继续回退
      if (result.length > 0) return result;
    }
  }

  // ── 优先级 2：knowledge_points（旧数据 string[]）──
  let legacy: unknown = [];
  if (row.knowledge_points) {
    try {
      legacy = JSON.parse(row.knowledge_points);
    } catch {
      legacy = [];
    }
  }
  if (Array.isArray(legacy)) {
    for (const kp of legacy) {
      if (typeof kp !== 'string' || kp.trim().length === 0) continue;
      const name = kp.trim();
      if (seen.has(name)) continue;
      seen.add(name);
      result.push({
        subjectId,
        knowledgePoint: name,
        category: '',
        confidence: 0,
        questionId,
        difficulty,
        createdAt,
      });
    }
  }

  // 优先级 3：都没有 → 返回空数组（调用方跳过）
  return result;
}
