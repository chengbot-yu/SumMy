/**
 * features/upload/imageSelection.ts —— 图片选择状态（纯 TS，无 RN 依赖，可单测）。
 *
 * 职责：维护「已选图片列表」的不可变状态转换：
 *   - 追加（第二次/第 N 次选择时累加，不覆盖已有选择）
 *   - 按 URI 去重（防止同一张图片重复加入）
 *   - 删除单张
 *   - 清空
 *
 * 设计约束（对应开发规范第十四节「重新选择」与第十六节「内存与性能」）：
 *   - 只存 URI 与元数据，不把图片二进制放进 JS state；
 *   - 去重采用 URI 精确匹配（可靠、零成本），不引入内容指纹算法；
 *   - 全部操作为纯函数，便于单元测试与后续接入持久化。
 */

import type { SelectedImage } from './types';

/** 单张图片的可信校验：URI 必须是非空字符串，否则丢弃。 */
export function isValidImageUri(uri: unknown): uri is string {
  return typeof uri === 'string' && uri.trim().length > 0;
}

/** 把不可信输入转换为合法的 SelectedImage；非法输入返回 null。 */
export function toSelectedImage(
  uri: unknown,
  source: SelectedImage['source'],
  addedAt: number = Date.now(),
): SelectedImage | null {
  if (!isValidImageUri(uri)) {
    return null;
  }
  return { uri, source, addedAt };
}

/** 追加一组图片：合法项加入，非法项丢弃；已存在 URI 去重，保留先加入者。 */
export function appendImages(
  current: SelectedImage[],
  incoming: Array<SelectedImage | null>,
): SelectedImage[] {
  const seen = new Set(current.map((img) => img.uri));
  const next = [...current];
  for (const img of incoming) {
    // 防御性校验：即使调用方传入了畸形对象（如空 uri），也一律丢弃。
    if (!img || !isValidImageUri(img.uri)) continue;
    if (seen.has(img.uri)) continue; // 重复项去重
    seen.add(img.uri);
    next.push(img);
  }
  return next;
}

/** 删除指定 URI 的图片；不存在则原样返回（幂等）。 */
export function removeImageByUri(current: SelectedImage[], uri: string): SelectedImage[] {
  return current.filter((img) => img.uri !== uri);
}

/** 清空所有选择。 */
export function clearImages(): SelectedImage[] {
  return [];
}

/** 统计某来源的图片数量（用于日志/提示）。 */
export function countBySource(images: SelectedImage[], source: SelectedImage['source']): number {
  return images.filter((img) => img.source === source).length;
}
