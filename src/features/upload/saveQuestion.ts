/**
 * features/upload/saveQuestion.ts —— 上传保存 Service。
 *
 * 修正后流程：1 张图片 = 1 个错题 + 1 个 image_record。
 * 用户选择 N 张图片 → 循环创建 N 个错题。
 * 每个错题独立显示、独立 AI 分析（Phase 5+）。
 */

import type { SubjectId } from '../../core/subjects';
import { isSubjectId, subjectNameOf } from '../../core/subjects';
import { getDatabase } from '../../database/db';
import { WrongQuestionRepository } from '../../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../../database/repositories/ImageRecordRepository';
import type { SelectedImage } from './types';
import { copyImageToStorage } from './imageStorage';

export interface SaveQuestionResult {
  success: boolean;
  savedCount: number;
  error?: string;
}

/** 自动计数器（内存级，重启归零；未来可从 DB 读取最大序号）。 */
const counters: Record<string, number> = {};

function nextTitle(subjectId: SubjectId): string {
  const name = subjectNameOf(subjectId);
  counters[subjectId] = (counters[subjectId] ?? 0) + 1;
  return `${name}错题${counters[subjectId]}`;
}

/**
 * 批量保存错题：N 张图片 → N 个错题。
 * @returns 保存结果（savedCount = 实际保存数量）
 */
export async function saveQuestions(
  subjectId: SubjectId,
  images: SelectedImage[],
): Promise<SaveQuestionResult> {
  if (!isSubjectId(subjectId)) {
    return { success: false, savedCount: 0, error: `非法科目: ${subjectId}` };
  }
  if (images.length === 0) {
    return { success: false, savedCount: 0, error: '请至少选择一张图片' };
  }

  try {
    const db = await getDatabase();
    const wqRepo = new WrongQuestionRepository(db);
    const irRepo = new ImageRecordRepository(db);

    let savedCount = 0;
    for (const img of images) {
      // 复制图片到 App 私有目录
      const relativePath = await copyImageToStorage(img.uri);

      // 创建错题（1 图 = 1 题）
      const question = await wqRepo.create({
        subjectId,
        title: nextTitle(subjectId),
      });

      // 创建图片记录
      await irRepo.create({
        questionId: question.id,
        filePath: relativePath,
        originalUri: img.uri,
        source: img.source,
        sortOrder: 0,
      });

      savedCount++;
    }

    return { success: true, savedCount };
  } catch (e) {
    const msg = e instanceof Error ? e.message : '保存失败';
    return { success: false, savedCount: 0, error: msg };
  }
}
