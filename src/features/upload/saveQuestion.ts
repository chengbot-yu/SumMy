/**
 * features/upload/saveQuestion.ts —— 上传保存 Service。
 *
 * 职责：协调 Repository + imageStorage，完成「选图 → 保存」全流程。
 * UploadScreen 只调用本模块，不直接操作 Repository 或文件系统。
 *
 * 流程：
 *   1. 复制图片到 App 私有目录
 *   2. 创建 wrong_question 记录
 *   3. 创建 image_records 记录
 *   4. 返回结果（成功/失败）
 *
 * 失败时：已复制的文件需要清理（由调用方决定是否保留）。
 */

import type { SubjectId } from '../../core/subjects';
import { isSubjectId } from '../../core/subjects';
import { getDatabase } from '../../database/db';
import { WrongQuestionRepository } from '../../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../../database/repositories/ImageRecordRepository';
import type { SelectedImage } from './types';
import { copyImagesToStorage } from './imageStorage';

export interface SaveQuestionResult {
  success: boolean;
  questionId?: string;
  error?: string;
}

/**
 * 保存错题（含图片）到本地数据库。
 *
 * @param subjectId 科目 ID（必须是六科之一）
 * @param images 选择的图片列表
 * @returns 保存结果
 */
export async function saveQuestion(
  subjectId: SubjectId,
  images: SelectedImage[],
): Promise<SaveQuestionResult> {
  // 1. 校验输入
  if (!isSubjectId(subjectId)) {
    return { success: false, error: `非法科目: ${subjectId}` };
  }
  if (images.length === 0) {
    return { success: false, error: '请至少选择一张图片' };
  }

  try {
    // 2. 获取数据库实例
    const db = await getDatabase();
    const wqRepo = new WrongQuestionRepository(db);
    const irRepo = new ImageRecordRepository(db);

    // 3. 复制图片到 App 私有目录
    const sourceUris = images.map((img) => img.uri);
    const relativePaths = await copyImagesToStorage(sourceUris);

    // 4. 创建 wrong_question（所有图片属于同一个 question）
    const question = await wqRepo.create({ subjectId });

    // 5. 创建 image_records（按顺序）
    for (let i = 0; i < relativePaths.length; i++) {
      await irRepo.create({
        questionId: question.id,
        filePath: relativePaths[i],
        originalUri: images[i].uri,
        source: images[i].source,
        sortOrder: i,
      });
    }

    return { success: true, questionId: question.id };
  } catch (e) {
    const msg = e instanceof Error ? e.message : '保存失败';
    return { success: false, error: msg };
  }
}
