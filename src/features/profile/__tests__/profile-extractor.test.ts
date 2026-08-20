/**
 * features/profile/__tests__/profile-extractor.test.ts —— 知识点提取器测试（Phase 6.5）。
 *
 * 覆盖：
 *   1. 新格式 structuredKnowledgePoints 成功提取
 *   2. 旧数据 knowledge_points 成功回退
 *   3. 两者都没有 → 跳过（空数组）
 *   4. 禁止读取 errorReason / analysis 文本
 */

import { extractKnowledgePoints } from '../knowledgeExtractor';
import type { WrongQuestionRow } from '../../../database/types';

function makeRow(overrides: Partial<WrongQuestionRow> = {}): WrongQuestionRow {
  return {
    id: 'q1',
    subject_id: 'math',
    title: '二次函数',
    status: 'completed',
    vision_status: 'completed',
    vision_provider: 'qwen',
    vision_model: 'qwen3-vl-plus',
    extracted_text: '',
    ocr_confidence: 0.9,
    vision_result: '',
    analysis_status: 'completed',
    analysis_provider: 'deepseek',
    analysis_model: 'deepseek-chat',
    analysis_result: '',
    knowledge_points: '[]',
    error_reason: '',
    difficulty: 0.6,
    user_answer: '',
    correct_answer: '',
    analysis: '',
    chapter: '',
    favorite: 0,
    created_at: '2026-08-01T00:00:00.000Z',
    updated_at: '2026-08-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('extractKnowledgePoints —— 知识点提取', () => {
  test('1. 新格式：structuredKnowledgePoints 成功提取（含 category/confidence）', () => {
    const row = makeRow({
      analysis_result: JSON.stringify({
        knowledgePoints: ['旧格式知识'],
        structuredKnowledgePoints: [
          { name: '二次函数最值问题', category: 'method', confidence: 0.9 },
          { name: '导数应用', category: 'method', confidence: 0.8 },
        ],
      }),
    });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual(
      expect.objectContaining({
        subjectId: 'math',
        knowledgePoint: '二次函数最值问题',
        category: 'method',
        confidence: 0.9,
        questionId: 'q1',
        difficulty: 0.6,
        createdAt: '2026-08-01T00:00:00.000Z',
      }),
    );
    expect(result[1].knowledgePoint).toBe('导数应用');
  });

  test('1b. structuredKnowledgePoints 优先于 knowledge_points（不回退）', () => {
    const row = makeRow({
      analysis_result: JSON.stringify({
        structuredKnowledgePoints: [{ name: '新结构知识点', category: 'concept' }],
      }),
      knowledge_points: JSON.stringify(['旧数据知识点']),
    });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(1);
    expect(result[0].knowledgePoint).toBe('新结构知识点');
  });

  test('2. 旧数据：knowledge_points 回退提取', () => {
    const row = makeRow({
      analysis_result: '',
      knowledge_points: JSON.stringify(['函数单调性', '导数应用']),
    });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(2);
    expect(result[0].knowledgePoint).toBe('函数单调性');
    expect(result[0].category).toBe('');
    expect(result[0].confidence).toBe(0);
  });

  test('2b. knowledge_points 非法 JSON → 空数组（跳过）', () => {
    const row = makeRow({
      analysis_result: '',
      knowledge_points: 'not-json{{{',
    });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(0);
  });

  test('3. 两者都没有 → 空数组（跳过）', () => {
    const row = makeRow({ analysis_result: '', knowledge_points: '' });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(0);
  });

  test('3b. analysis_result 非法 JSON + knowledge_points 空 → 空数组', () => {
    const row = makeRow({ analysis_result: '{broken', knowledge_points: '' });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(0);
  });

  test('4. 禁止从 errorReason 推断知识点', () => {
    const row = makeRow({
      analysis_result: '',
      knowledge_points: '',
      error_reason: '学生混淆了二次函数的单调性，说明对函数最值问题掌握不足',
    });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(0);
  });

  test('4b. 禁止从 analysis 文本猜知识点', () => {
    const row = makeRow({
      analysis_result: '',
      knowledge_points: '',
      analysis: '这道题考查导数应用，学生答错是因为未掌握求导法则',
    });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(0);
  });

  test('4c. structuredKnowledgePoints 项缺 name → 该项跳过，其余保留', () => {
    const row = makeRow({
      analysis_result: JSON.stringify({
        structuredKnowledgePoints: [
          { category: 'method' }, // 缺 name
          { name: '有效知识点', category: 'concept', confidence: 0.7 },
        ],
      }),
    });
    const result = extractKnowledgePoints(row);
    expect(result).toHaveLength(1);
    expect(result[0].knowledgePoint).toBe('有效知识点');
  });

  test('多学科：history/geography/chinese/politics 提取逻辑一致', () => {
    const cases: Array<[string, string]> = [
      ['history', '工业革命影响'],
      ['geography', '气候类型'],
      ['chinese', '文言实词'],
      ['politics', '哲学原理'],
    ];
    for (const [subjectId, kp] of cases) {
      const row = makeRow({
        id: `q-${subjectId}`,
        subject_id: subjectId as WrongQuestionRow['subject_id'],
        analysis_result: JSON.stringify({
          structuredKnowledgePoints: [{ name: kp, category: 'concept', confidence: 0.8 }],
        }),
      });
      const result = extractKnowledgePoints(row);
      expect(result).toHaveLength(1);
      expect(result[0].subjectId).toBe(subjectId);
      expect(result[0].knowledgePoint).toBe(kp);
    }
  });
});
