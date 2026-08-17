/**
 * core/uuid.ts —— 纯 TypeScript UUID v4 生成。
 *
 * React Native / Hermes 不支持 global.crypto.randomUUID()，
 * 因此使用纯 JS 实现（基于 Math.random，非加密安全，但足以作为数据库主键）。
 */

/** 生成 UUID v4 字符串。 */
export function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
