/**
 * features/profile/__tests__/mastery-weight.test.ts —— 训练权重掌握度测试（Phase 7.3）。
 *
 * 覆盖：
 *   - 训练正确 → 提高 mastery（权重 0.5，影响小于错题）
 *   - 训练错误 → 降低 mastery
 *   - 多次训练 → 稳定（不会一次训练大幅改变画像）
 *   - 权重缺省 1.0（旧行为不变）
 */

import { calculateMastery } from '../masteryCalculator';
import type { KnowledgeAttempt } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

function attempt(isCorrect: boolean, difficulty: number, daysAgo: number, weight?: number): KnowledgeAttempt {
  return {
    isCorrect,
    difficulty,
    createdAt: new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
    weight,
  };
}

describe('训练权重掌握度（Phase 7.3）', () => {
  test('训练正确（权重0.5）→ mastery 高于纯错题基线', () => {
    const baseline = calculateMastery([attempt(false, 0.5, 0)]); // 只有 1 次错题
    const withCorrectTraining = calculateMastery([
      attempt(false, 0.5, 5),  // 错题 weight 1.0
      attempt(true, 0.5, 0, 0.5), // 训练正确 weight 0.5
    ]);
    expect(withCorrectTraining.mastery).toBeGreaterThan(baseline.mastery);
  });

  test('训练错误（权重0.5）→ 降低 mastery，但影响小于整次错题', () => {
    const oneWrong = calculateMastery([attempt(false, 0.5, 0)]); // 1 次错题 weight 1.0
    const wrongTraining = calculateMastery([
      attempt(false, 0.5, 5),
      attempt(false, 0.5, 0, 0.5), // 训练错误 weight 0.5
    ]);
    // 权重 0.5 的错误对 mastery 的拉低应小于再加一次整权错误
    const twoWrongs = calculateMastery([
      attempt(false, 0.5, 5),
      attempt(false, 0.5, 0), // 第二次整权错误
    ]);
    expect(wrongTraining.mastery).toBeGreaterThan(twoWrongs.mastery);
  });

  test('多次训练稳定：单次训练不显著改变画像', () => {
    const base = calculateMastery([
      attempt(false, 0.5, 20),
      attempt(false, 0.5, 10),
    ]);
    const afterOneTraining = calculateMastery([
      attempt(false, 0.5, 20),
      attempt(false, 0.5, 10),
      attempt(true, 0.5, 0, 0.5),
    ]);
    // 权重 0.5 的训练正确 → mastery 变化幅度小于 0.2（避免一次训练直接改变画像）
    const delta = Math.abs(afterOneTraining.mastery - base.mastery);
    expect(delta).toBeLessThan(0.2);
  });

  test('多次正确训练 → mastery 逐步提高', () => {
    // 含错题的场景：训练正确越多，mastery 越高（避免触顶 0.98）
    const s1 = calculateMastery([
      attempt(false, 0.5, 20),
      attempt(false, 0.5, 10),
      attempt(true, 0.5, 0, 0.5),
    ]);
    const s2 = calculateMastery([
      attempt(false, 0.5, 20),
      attempt(false, 0.5, 10),
      attempt(true, 0.5, 3, 0.5),
      attempt(true, 0.5, 0, 0.5),
    ]);
    expect(s2.mastery).toBeGreaterThan(s1.mastery);
  });

  test('权重缺省 1.0：旧行为不变（无 weight 字段）', () => {
    const a = calculateMastery([attempt(false, 0.5, 0)]);
    const b = calculateMastery([{ isCorrect: false, difficulty: 0.5, createdAt: new Date().toISOString() }]);
    expect(a.mastery).toBeCloseTo(b.mastery, 5);
  });

  test('mastery 范围仍受 0.05-0.98 约束', () => {
    const result = calculateMastery([
      attempt(true, 0.2, 1, 0.5),
      attempt(true, 0.2, 0, 0.5),
    ]);
    expect(result.mastery).toBeGreaterThanOrEqual(0.05);
    expect(result.mastery).toBeLessThanOrEqual(0.98);
  });
});
