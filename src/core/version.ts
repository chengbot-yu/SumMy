/**
 * core/version.ts —— 应用版本号唯一来源（SemVer）。
 * 「我的」页面显示、后续升级判断、DB 迁移版本均以此为准。
 */
export const APP_VERSION = '1.0.0';
export const APP_NAME = 'AI错题本';
export const DB_VERSION = 1; // 本地 SQLite 迁移版本（Phase 3 起递增）
