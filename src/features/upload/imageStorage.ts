/**
 * features/upload/imageStorage.ts —— 图片文件存储逻辑。
 *
 * 职责：将 picker/camera 返回的临时 URI 拷贝到 App 私有目录。
 * Repository 只负责 SQLite 数据，本模块只负责文件系统操作。
 *
 * 存储位置：documentDirectory/images/<uuid>.<ext>
 */

import { File, Directory, Paths } from 'expo-file-system';
import { generateUUID } from '../../core/uuid';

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
 * 从 URI 推断文件扩展名。
 * 默认 .jpg（相机拍摄的常见格式）。
 */
function inferExtension(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return '.png';
  if (lower.endsWith('.webp')) return '.webp';
  if (lower.endsWith('.gif')) return '.gif';
  return '.jpg';
}

/**
 * 将单张图片拷贝到 App 私有目录。
 * @param sourceUri 原始 file:// URI
 * @returns 相对路径（如 images/xxx.jpg）
 */
export async function copyImageToStorage(sourceUri: string): Promise<string> {
  const imagesDir = ensureImagesDir();
  const fileName = `${generateUUID()}${inferExtension(sourceUri)}`;
  const destFile = new File(imagesDir, fileName);

  const sourceFile = new File(sourceUri);
  await sourceFile.copy(destFile);

  return `${IMAGES_SUBDIR}/${fileName}`;
}

/**
 * 批量拷贝多张图片到 App 私有目录。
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
