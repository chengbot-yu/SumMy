/**
 * core/subjectNames.ts —— 科目显示名统一映射（Phase 7.2）。
 *
 * UI 层唯一科目名称来源：禁止在组件中散落"数学/语文"等字符串。
 * 覆盖当前六科 + 未来学科（japanese/english/physics/chemistry/biology）。
 *
 * 注意：这是展示层映射，宽松处理未知 id（返回原值兜底）；
 *       数据库隔离层仍用 core/subjects.ts 的严格六科约束。
 */

/** 学科 id → 显示名（含未来学科）。 */
const SUBJECT_DISPLAY_NAMES: Record<string, string> = {
  chinese: '语文',
  math: '数学',
  foreign: '外语',
  politics: '政治',
  history: '历史',
  geography: '地理',
  // 未来学科
  japanese: '日语',
  english: '英语',
  physics: '物理',
  chemistry: '化学',
  biology: '生物',
};

/**
 * 取科目显示名。
 * 未知 id 返回原值（兜底，不抛错——UI 层宽容，避免未知学科导致崩溃）。
 */
export function subjectDisplayName(subjectId: string): string {
  return SUBJECT_DISPLAY_NAMES[subjectId] ?? subjectId;
}

/** 是否已知学科（含未来）。 */
export function isKnownSubject(subjectId: string): boolean {
  return subjectId in SUBJECT_DISPLAY_NAMES;
}
