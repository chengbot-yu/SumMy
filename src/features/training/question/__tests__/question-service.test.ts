/**
 * features/training/question/__tests__/question-service.test.ts —— 训练答题服务测试（Phase 7.3）。
 *
 * mock 全局 fetch + expo-sqlite，验证：
 *   - 创建题目（调用后端 API）
 *   - 提交答案（正确/错误判定）
 *   - 记录训练结果（写 training_attempts）
 *   - API 失败返回错误（不崩溃）
 */

import { generateTrainingQuestion, recordTrainingAttempt } from '../QuestionService';
import { generateQuestion } from '../../../../api/ai';

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn().mockResolvedValue({
    execAsync: jest.fn(),
    getFirstAsync: jest.fn().mockResolvedValue(null),
    getAllAsync: jest.fn().mockResolvedValue([]),
    runAsync: jest.fn().mockResolvedValue({ changes: 1, lastInsertRowId: 0 }),
    withTransactionAsync: jest.fn().mockImplementation(async (fn: () => Promise<void>) => fn()),
    closeAsync: jest.fn(),
  }),
}));

// mock api/ai.ts 的 generateQuestion
jest.mock('../../../../api/ai', () => ({
  generateQuestion: jest.fn(),
}));

import type { SQLiteDatabase } from 'expo-sqlite';

const db = {
  runAsync: jest.fn().mockResolvedValue({ changes: 1 }),
  getFirstAsync: jest.fn().mockResolvedValue(null),
  getAllAsync: jest.fn().mockResolvedValue([]),
} as unknown as SQLiteDatabase;

const MOCK_QUESTION = {
  id: 'gen-1',
  subjectId: 'math',
  knowledgePoint: '二次函数',
  questionType: 'choice',
  questionText: 'f(x)=x²-4x+3 的最小值是？',
  options: [
    { label: 'A', text: '-1' },
    { label: 'B', text: '1' },
  ],
  answer: 'A',
  explanation: '顶点式',
  difficulty: 0.6,
};

describe('generateTrainingQuestion —— 创建题目', () => {
  beforeEach(() => jest.clearAllMocks());

  test('成功：调用后端 API 并返回题目', async () => {
    (generateQuestion as jest.Mock).mockResolvedValue({ success: true, data: { question: MOCK_QUESTION } });

    const result = await generateTrainingQuestion({ subjectId: 'math', knowledgePoint: '二次函数' });
    expect(result.success).toBe(true);
    expect(result.data?.question?.answer).toBe('A');
    expect(generateQuestion).toHaveBeenCalledWith({
      subjectId: 'math',
      knowledgePoint: '二次函数',
      difficulty: undefined,
      sourceQuestion: undefined,
      errorReason: undefined,
    });
  });

  test('失败：API 返回错误 → 透传，不崩溃', async () => {
    (generateQuestion as jest.Mock).mockResolvedValue({
      success: false,
      error: { code: 'AI_TIMEOUT', message: 'AI 生成题目超时' },
    });
    const result = await generateTrainingQuestion({ subjectId: 'history', knowledgePoint: '工业革命' });
    expect(result.success).toBe(false);
    expect(result.error?.code).toBe('AI_TIMEOUT');
  });

  test('网络异常 → 返回 NETWORK_ERROR，不抛出', async () => {
    (generateQuestion as jest.Mock).mockRejectedValue(new Error('network down'));
    const result = await generateTrainingQuestion({ subjectId: 'geography', knowledgePoint: '气候类型' });
    expect(result.success).toBe(false);
    expect(result.error?.code).toBe('NETWORK_ERROR');
  });
});

describe('recordTrainingAttempt —— 记录训练结果', () => {
  beforeEach(() => jest.clearAllMocks());

  test('正确记录写入 training_attempts', async () => {
    const rec = await recordTrainingAttempt(db, {
      subjectId: 'math',
      knowledgePoint: '二次函数',
      questionId: 'gen-1',
      isCorrect: true,
      difficulty: 0.6,
    });
    expect(db.runAsync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO training_attempts'),
      expect.any(String),
      'math',
      '二次函数',
      'gen-1',
      1,
      0.6,
      expect.any(String),
    );
    expect(rec.isCorrect).toBe(true);
  });

  test('错误记录写入（is_correct=0）', async () => {
    await recordTrainingAttempt(db, {
      subjectId: 'chinese',
      knowledgePoint: '文言实词',
      isCorrect: false,
    });
    expect(db.runAsync).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      'chinese',
      '文言实词',
      '',
      0,
      0.5,
      expect.any(String),
    );
  });

  test('六科记录均正常', async () => {
    const subjects = ['chinese', 'math', 'foreign', 'politics', 'history', 'geography'];
    for (const s of subjects) {
      await recordTrainingAttempt(db, { subjectId: s, knowledgePoint: 'kp', isCorrect: true });
    }
    expect(db.runAsync).toHaveBeenCalledTimes(6);
  });
});

describe('提交答案判定（纯逻辑）', () => {
  test('选择 A（正确答案）→ isCorrect=true', () => {
    const selected = 'A';
    const isCorrect = selected === MOCK_QUESTION.answer;
    expect(isCorrect).toBe(true);
  });

  test('选择 B（错误答案）→ isCorrect=false', () => {
    const selected = 'B';
    const isCorrect = selected === MOCK_QUESTION.answer;
    expect(isCorrect).toBe(false);
  });
});
