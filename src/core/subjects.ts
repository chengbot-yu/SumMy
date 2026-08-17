/**
 * core/subjects.ts —— 六学科常量层（硬性科目隔离的单一事实来源）
 *
 * 设计约束（来自开发规范第六节「严格科目隔离」）：
 *  - 全库只允许六个科目；
 *  - 任何错题/试卷都必须有且仅有一个 subjectId 指向本层；
 *  - 跨科目行为（组卷、统计、查询）一律被本层显式拒绝，防止在 UI 层被绕过。
 *
 * 该模块不含任何 UI / 数据库 / AI 依赖，可被 UI、逻辑、数据层、AI Prompt、测试安全共享。
 */

export const SUBJECTS = [
  { id: 'chinese', name: '语文', key: 'chinese' },
  { id: 'math', name: '数学', key: 'math' },
  { id: 'foreign', name: '外语', key: 'foreign' },
  { id: 'politics', name: '政治', key: 'politics' },
  { id: 'history', name: '历史', key: 'history' },
  { id: 'geography', name: '地理', key: 'geography' },
] as const;

export type SubjectId = (typeof SUBJECTS)[number]['id'];
export type SubjectName = (typeof SUBJECTS)[number]['name'];

const SUBJECT_IDS: ReadonlySet<string> = new Set(SUBJECTS.map((s) => s.id));
const SUBJECT_NAMES: ReadonlySet<string> = new Set(SUBJECTS.map((s) => s.name));

/** 判断一个字符串是否为合法科目 id。 */
export function isSubjectId(value: string): value is SubjectId {
  return SUBJECT_IDS.has(value);
}

/** 判断一个字符串是否为合法科目中文名。 */
export function isSubjectName(value: string): value is SubjectName {
  return SUBJECT_NAMES.has(value);
}

/**
 * 严格：把任意字符串安全转换为合法科目 id。
 * 非法输入返回 null（调用方必须处理，不能用非法值继续）。
 */
export function toSubjectId(value: string | null | undefined): SubjectId | null {
  if (value && isSubjectId(value)) {
    return value;
  }
  return null;
}

/** 取某个科目的中文名；非法科目抛错，防止污染下游。 */
export function subjectNameOf(id: SubjectId): SubjectName {
  const found = SUBJECTS.find((s) => s.id === id);
  if (!found) {
    throw new Error(`[subjects] 非法科目 id: ${String(id)}`);
  }
  return found.name;
}

/**
 * 严格科目隔离：判定 model 的科目是否为 subject。
 * 两个科目必须完全一致才算通过；不一致（含非法）一律 false。
 */
export function belongsToSubject(model: { subjectId: unknown }, subject: SubjectId): boolean {
  return toSubjectId(model.subjectId as string) === subject;
}

/**
 * 严格科目隔离：返回只属于某一科目的模型列表。
 * 任何跨科目混入都会被剔除——这是数据层与 UI 层都要走的统一过滤。
 */
export function filterBySubject<T extends { subjectId: unknown }>(models: T[], subject: SubjectId): T[] {
  return models.filter((m) => toSubjectId(m.subjectId as string) === subject);
}

/** 生成 Prompt 用的科目限定说明，便于 AI 也遵守隔离。 */
export function subjectPromptConstraint(subject: SubjectId): string {
  const name = subjectNameOf(subject);
  return `本任务仅涉及「${name}」学科。禁止混入或引用其他任何学科的内容、题目或知识点。`;
}
