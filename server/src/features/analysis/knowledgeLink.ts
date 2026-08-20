/**
 * server/src/features/analysis/knowledgeLink.ts —— 知识点关联增强（Phase 8.3）。
 *
 * 复用 knowledge_profile / wrong_questions 数据，计算知识点关联信息。
 * 禁止新增数据库；只读现有表计算。
 */

export interface KnowledgeLink {
  knowledgePoint: string;
  importance: 'high' | 'medium' | 'low';
  errorCount: number;
  lastErrorTime: string | null;
  relatedQuestions: string[]; // 相关错题 id
  /** Phase 8.1：知识趋势（improving 进步 / stable 稳定 / declining 下滑；数据不足时为 undefined）。 */
  knowledgeTrend?: 'improving' | 'stable' | 'declining';
}

/** 输入：从 knowledge_profile 行 + 相关错题聚合。 */
export interface KnowledgeLinkInput {
  knowledgePoint: string;
  errorCount: number;
  lastErrorTime: string | null;
  mastery?: number;
  relatedQuestionIds?: string[];
  /** Phase 8.1：最近若干次作答是否错误（true=答错，按时间升序），用于计算 knowledgeTrend。 */
  recentErrors?: boolean[];
}

/** 重要性：mastery 低 / 错误多 → high。 */
function calcImportance(mastery: number | undefined, errorCount: number): KnowledgeLink['importance'] {
  if (mastery !== undefined && mastery < 0.4) return 'high';
  if (errorCount >= 3) return 'high';
  if (errorCount >= 2) return 'medium';
  return 'low';
}

/**
 * Phase 8.1：知识趋势（最近 5 次作答的错误率变化）。
 * 六科统一，无单科分支。数据不足（<2 条）返回 undefined。
 * improving = 近期错误率下降；declining = 近期错误率上升；stable = 无明显变化。
 */
function calcKnowledgeTrend(recentErrors?: boolean[]): 'improving' | 'stable' | 'declining' | undefined {
  if (!recentErrors || recentErrors.length < 2) return undefined;
  const arr = recentErrors.slice(-5);
  const mid = Math.floor(arr.length / 2);
  const first = arr.slice(0, mid);
  const second = arr.slice(mid);
  const rateFirst = first.filter(Boolean).length / first.length;
  const rateSecond = second.filter(Boolean).length / second.length;
  if (rateSecond < rateFirst) return 'improving';
  if (rateSecond > rateFirst) return 'declining';
  return 'stable';
}

/** 构建单个知识点关联信息（纯函数）。 */
export function buildKnowledgeLink(input: KnowledgeLinkInput): KnowledgeLink {
  const trend = calcKnowledgeTrend(input.recentErrors);
  return {
    knowledgePoint: input.knowledgePoint,
    importance: calcImportance(input.mastery, input.errorCount),
    errorCount: input.errorCount,
    lastErrorTime: input.lastErrorTime,
    relatedQuestions: input.relatedQuestionIds ?? [],
    ...(trend !== undefined ? { knowledgeTrend: trend } : {}),
  };
}

/** 批量构建知识点关联列表（按 errorCount 降序）。 */
export function buildKnowledgeLinks(inputs: KnowledgeLinkInput[]): KnowledgeLink[] {
  return inputs
    .map(buildKnowledgeLink)
    .sort((a, b) => b.errorCount - a.errorCount || (a.importance === 'high' ? -1 : 1) - (b.importance === 'high' ? -1 : 1));
}
