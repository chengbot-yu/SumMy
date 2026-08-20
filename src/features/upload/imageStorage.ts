/**
 * features/upload/imageStorage.ts —— 图片文件存储逻辑。
 *
 * 职责：将 picker/camera 返回的临时 URI 预处理（压缩+缩放）后拷贝到 App 私有目录。
 * Repository 只负责 SQLite 数据，本模块只负责文件系统操作。
 *
 * Phase 9 优化：存储前先预处理（最大宽度 1280px + JPEG 0.85 压缩），
 * 减少真实手机照片的体积，提高 Vision 识别稳定性。
 *
 * 存储位置：documentDirectory/images/<uuid>.jpg
 */

import { File, Directory, Paths } from 'expo-file-system';
import { generateUUID } from '../../core/uuid';
import { preprocessImage, PREPROCESS_CONFIG } from './imagePreprocess';

const IMAGES_SUBDIR = 'images';

/** 确保 images 目录存在。 */
function ensureImagesDir(): Directory {
  const dir = new Directory(Paths.document, IMAGES_SUBDIR);
  if (!dir.exists) {
    dir.create();
  }
  return dir;
}

/**
 * 将单张图片预处理（压缩+缩放）后拷贝到 App 私有目录。
 * @param sourceUri 原始 file:// URI
 * @returns 相对路径（如 images/xxx.jpg）
 */
export async function copyImageToStorage(sourceUri: string): Promise<string> {
  const imagesDir = ensureImagesDir();

  // Phase 9：预处理（resize + JPEG 压缩）
  const processed = await preprocessImage(sourceUri);
  const processedUri = processed.uri;

  // 用预处理后的 URI 拷贝到私有目录
  const fileName = `${generateUUID()}.jpg`; // 预处理输出 JPEG
  const destFile = new File(imagesDir, fileName);
  const sourceFile = new File(processedUri);
  await sourceFile.copy(destFile);

  return `${IMAGES_SUBDIR}/${fileName}`;
}

/**
 * 批量拷贝多张图片到 App 私有目录（每张先预处理）。
 * @param sourceUris 原始 URI 数组
 * @returns 相对路径数组（与输入顺序对应）
 */
export async function copyImagesToStorage(sourceUris: string[]): Promise<string[]> {
  const paths: string[] = [];
  for (const uri of sourceUris) {
    const relativePath = await copyImageToStorage(uri);
    paths.push(relativePath);
  }
  return paths;
}

/**
 * 删除 App 私有目录中的图片文件。
 * @param relativePath 相对路径（如 images/xxx.jpg）
 */
export async function deleteImageFromStorage(relativePath: string): Promise<void> {
  const file = new File(Paths.document, relativePath);
  if (file.exists) {
    file.delete();
  }
}
