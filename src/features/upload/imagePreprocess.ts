/**
 * features/upload/imagePreprocess.ts —— 图片预处理（Phase 1 优化）。
 *
 * 目标：控制真实手机照片的体积，减少 base64 与 JSON 请求大小，
 *       降低 Qwen Vision API 的 token 压力，提高识别稳定性。
 *
 * 规则：
 *   - 最大宽度 1280px（保持比例，不裁剪）
 *   - JPEG 质量 0.85（平衡可读性与体积）
 *   - 不降低数学公式和手写字可读性（1280px 宽度足够清晰）
 *
 * 诊断字段（可选返回）：压缩前后 size/width/height。
 */

import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import { generateUUID } from '../../core/uuid';

/** 预处理结果。 */
export interface ImagePreprocessResult {
  /** 预处理后的 file:// URI。 */
  uri: string;
  /** 预处理后的相对路径（如 images/xxx.jpg）。 */
  relativePath: string;
  /** 原始图片宽度。 */
  originalWidth: number;
  /** 原始图片高度。 */
  originalHeight: number;
  /** 预处理后宽度。 */
  processedWidth: number;
  /** 预处理后高度。 */
  processedHeight: number;
  /** 原始文件大小（字节，约数，由 manipulateAsync 返回的 width/height 不含 size；需要额外读取）。 */
  originalSizeBytes?: number;
  /** 预处理后文件大小（字节，约数）。 */
  processedSizeBytes?: number;
}

/** 预处理配置。 */
export const PREPROCESS_CONFIG = {
  /** 最大宽度（px），保持比例缩放。 */
  maxWidth: 1280,
  /** JPEG 压缩质量（0-1，1=最高质量）。 */
  quality: 0.85,
  /** 输出格式。 */
  format: SaveFormat.JPEG,
} as const;

/** AI 发送副本专用压缩配置：不改变本地保存图。 */
export const AI_VISION_COMPRESS_CONFIG = {
  maxWidth: 1024,
  quality: 0.85,
  format: SaveFormat.JPEG,
} as const;

/**
 * 仅用于发送给 Vision AI 的压缩副本。
 * 不修改本地保存的图片。
 */
export async function compressImageForAI(sourceUri: string): Promise<string> {
  const original = await manipulateAsync(sourceUri, [], {
    format: SaveFormat.JPEG,
    compress: 1,
  });
  const targetWidth = original.width > AI_VISION_COMPRESS_CONFIG.maxWidth
    ? AI_VISION_COMPRESS_CONFIG.maxWidth
    : original.width;
  const result = await manipulateAsync(
    sourceUri,
    [{ resize: { width: targetWidth } }],
    {
      format: AI_VISION_COMPRESS_CONFIG.format,
      compress: AI_VISION_COMPRESS_CONFIG.quality,
    },
  );
  return result.uri;
}

/**
 * 对图片进行预处理（resize + 压缩），返回处理后的 URI。
 * 不修改原始文件，生成新文件到临时目录。
 *
 * @param sourceUri 原始 file:// URI（来自 expo-image-picker / expo-camera）
 * @returns 预处理结果（含 URI、尺寸、压缩后路径）
 */
export async function preprocessImage(sourceUri: string): Promise<ImagePreprocessResult> {
  // 先读取原始尺寸（不做 resize）
  const original = await manipulateAsync(sourceUri, [], {
    format: SaveFormat.JPEG,
    compress: 1,
  });

  // 计算目标宽度（只缩小不放大）
  const targetWidth = original.width > PREPROCESS_CONFIG.maxWidth
    ? PREPROCESS_CONFIG.maxWidth
    : original.width;

  // resize + 压缩
  const result = await manipulateAsync(
    sourceUri,
    [{ resize: { width: targetWidth } }],
    {
      format: PREPROCESS_CONFIG.format,
      compress: PREPROCESS_CONFIG.quality,
    },
  );

  return {
    uri: result.uri,
    relativePath: '', // 由调用方填入（imageStorage.copyImageToStorage）
    originalWidth: original.width,
    originalHeight: original.height,
    processedWidth: result.width,
    processedHeight: result.height,
  };
}
