/**
 * database/repositories/ImageRecordRepository.ts —— 图片记录 CRUD + 文件管理。
 *
 * 图片文件保存在 App documentDirectory/images/ 目录下。
 * 数据库只存相对路径，不存 base64。
 * 删除错题时由 ON DELETE CASCADE 自动清理图片记录；本类也提供手动删除。
 *
 * SDK 57 expo-file-system：使用新的 File + Directory + Paths API。
 */

import { File, Directory, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { ImageRecordRow } from '../types';
import { generateUUID } from '../../core/uuid';

const IMAGES_SUBDIR = 'images';

export interface CreateImageRecordInput {
  questionId: string;
  filePath: string;       // 相对路径（如 images/xxx.jpg）
  originalUri: string;
  source: 'camera' | 'library';
  sortOrder: number;
  fileHash?: string;
}

export interface ImageRecord {
  id: string;
  questionId: string;
  filePath: string;
  originalUri: string;
  fileHash: string;
  sortOrder: number;
  source: string;
  createdAt: string;
}

function toRecord(row: ImageRecordRow): ImageRecord {
  return {
    id: row.id,
    questionId: row.question_id,
    filePath: row.file_path,
    originalUri: row.original_uri,
    fileHash: row.file_hash,
    sortOrder: row.sort_order,
    source: row.source,
    createdAt: row.created_at,
  };
}

/** 获取 images 目录的 Directory 对象。 */
function getImagesDirectory(): Directory {
  return new Directory(Paths.document, IMAGES_SUBDIR);
}

export class ImageRecordRepository {
  constructor(private db: SQLiteDatabase) {}

  /** 创建图片记录。 */
  async create(input: CreateImageRecordInput): Promise<ImageRecord> {
    const id = generateUUID();
    const now = new Date().toISOString();

    await this.db.runAsync(
      `INSERT INTO image_records (id, question_id, file_path, original_uri, file_hash, sort_order, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.questionId,
      input.filePath,
      input.originalUri,
      input.fileHash ?? '',
      input.sortOrder,
      input.source,
      now,
    );

    return {
      id,
      questionId: input.questionId,
      filePath: input.filePath,
      originalUri: input.originalUri,
      fileHash: input.fileHash ?? '',
      sortOrder: input.sortOrder,
      source: input.source,
      createdAt: now,
    };
  }

  /** 查询某错题的所有图片（按排序）。 */
  async listByQuestion(questionId: string): Promise<ImageRecord[]> {
    const rows = await this.db.getAllAsync<ImageRecordRow>(
      'SELECT * FROM image_records WHERE question_id = ? ORDER BY sort_order ASC',
      questionId,
    );
    return rows.map(toRecord);
  }

  /** 删除某错题的所有图片记录（级联通常已处理，此方法用于显式调用）。 */
  async deleteByQuestion(questionId: string): Promise<void> {
    await this.db.runAsync(
      'DELETE FROM image_records WHERE question_id = ?',
      questionId,
    );
  }

  /** 删除单张图片记录。 */
  async deleteById(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM image_records WHERE id = ?', id);
  }

  /**
   * 删除实际图片文件。
   * @param relativePath 相对路径（如 images/xxx.jpg）
   */
  async deleteFile(relativePath: string): Promise<void> {
    const file = new File(Paths.document, relativePath);
    if (file.exists) {
      file.delete();
    }
  }

  /**
   * 将 picker 返回的图片拷贝到 App 文档目录。
   * @param sourceUri 原始 file:// URI
   * @param fileName 目标文件名（如 <uuid>.jpg）
   * @returns 相对路径（如 images/xxx.jpg）
   */
  async copyToAppStorage(sourceUri: string, fileName: string): Promise<string> {
    const imagesDir = getImagesDirectory();
    if (!imagesDir.exists) {
      imagesDir.create();
    }

    const sourceFile = new File(sourceUri);
    const destFile = new File(imagesDir, fileName);
    await sourceFile.copy(destFile);

    return `${IMAGES_SUBDIR}/${fileName}`;
  }

  /** 获取 images 目录路径（供外部使用）。 */
  static getImagesDirUri(): string {
    return getImagesDirectory().uri;
  }
}
