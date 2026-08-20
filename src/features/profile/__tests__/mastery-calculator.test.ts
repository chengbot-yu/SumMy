/**
 * features/profile/__tests__/mastery-calculator.test.ts —— 掌握度算法测试（Phase 6.5）。
 *
 * 覆盖：
 *   1. 首次错误 → mastery 下降
 *   2. 连续正确 → mastery 提高
 *   3. 30 天遗忘曲线
 *   4. 高难度修正
 *   5. 重复错误惩罚
 *   6. 边界：0.05 <= mastery <= 0.98
 */

import { calculateMastery } from '../masteryCalculator';
import type { KnowledgeAttempt } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

function attempt(isCorrect: boolean, difficulty: number, daysAgo: number): KnowledgeAttempt {
  return {
    isCorrect,
    difficulty,
    createdAt: new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
  };
}

describe('calculateMastery —— 掌握度算法', () => {
  test('空记录 → 默认 0.5 / unknown', () => {
    const result = calculateMastery([]);
    expect(result.mastery).toBe(0.5);
    expect(result.trend).toBe('unknown');
  });

  test('1. 首次错误（高难度，近期）→ mastery 低于基线 0.5', () => {
    // correctRate = 1-1/3=0.667, recent=0, forgetting≈1
    // raw = 0.667*0.5 + 0 + 0.2 = 0.533
    // adjust = 1+(0.5-1)*0.2 = 0.9 → mastery = 0.533*0.9 ≈ 0.48 < 0.5
    const result = calculateMastery([attempt(false, 1.0, 0)]);
    expect(result.mastery).toBeLessThan(0.5);
    expect(result.trend).toBe('weak');
  });

  test('1b. 首次错误（远期）→ mastery 明显低于近期错误', () => {
    const recent = calculateMastery([attempt(false, 0.5, 0)]);
    const old = calculateMastery([attempt(false, 0.5, 60)]);
    expect(old.mastery).toBeLessThan(recent.mastery);
    expect(old.mastery).toBeLessThan(0.5);
  });

  test('2. 连续正确（近期）→ mastery 接近上限，trend=strong', () => {
    // correctRate=1, recent=1, forgetting=1 → raw=1 → clamp 0.98
    const result = calculateMastery([
      attempt(true, 0.5, 7),
      attempt(true, 0.5, 3),
      attempt(true, 0.5, 0),
    ]);
    expect(result.mastery).toBeGreaterThan(0.9);
    expect(result.trend).toBe('strong');
  });

  test('2b. 连续正确 mastery 高于首次错误', () => {
    const correct = calculateMastery([attempt(true, 0.5, 0)]);
    const wrong = calculateMastery([attempt(false, 0.5, 0)]);
    expect(correct.mastery).toBeGreaterThan(wrong.mastery);
  });

  test('3. 30 天遗忘曲线：同样记录，30 天前 vs 现在 → 遗忘拉低 mastery', () => {
    const now = calculateMastery([attempt(true, 0.5, 0)]);
    const thirtyDaysAgo = calculateMastery([attempt(true, 0.5, 30)]);
    // 现在：raw = 1*0.5+1*0.3+1*0.2 = 1.0
    // 30天前：raw = 1*0.5+1*0.3+exp(-1)*0.2 = 0.5+0.3+0.0736 = 0.8736
    expect(now.mastery).toBeGreaterThan(thirtyDaysAgo.mastery);
    expect(thirtyDaysAgo.mastery).toBeCloseTo(0.8736, 1);
  });

  test('4. 高难度修正：同正确率下，低难度 mastery 略高', () => {
    const easy = calculateMastery([attempt(true, 0.0, 0)]);
    const hard = calculateMastery([attempt(true, 1.0, 0)]);
    // easy: adjust = 1+(0.5-0)*0.2 = 1.1
    // hard: adjust = 1+(0.5-1)*0.2 = 0.9
    expect(easy.mastery).toBeGreaterThan(hard.mastery);
  });

  test('5. 重复错误惩罚：2 次错误 mastery 低于 1 次错误', () => {
    const one = calculateMastery([attempt(false, 0.5, 0)]);
    const two = calculateMastery([
      attempt(false, 0.5, 5),
      attempt(false, 0.5, 0),
    ]);
    // 1次: raw=0.533, penalty=0.9^0=1 → 0.533
    // 2次: correctRate=1-2/4=0.5, raw=0.5*0.5+0+0.2=0.45, penalty=0.9^1=0.9 → 0.405
    expect(two.mastery).toBeLessThan(one.mastery);
    expect(two.mastery).toBeCloseTo(0.405, 1);
  });

  test('6. 边界：极端全错（多次+高难+远期）→ clamp 到 0.05', () => {
    const result = calculateMastery([
      attempt(false, 1.0, 90),
      attempt(false, 1.0, 60),
      attempt(false, 1.0, 30),
      attempt(false, 1.0, 0),
    ]);
    expect(result.mastery).toBeGreaterThanOrEqual(0.05);
    expect(result.mastery).toBeLessThanOrEqual(0.98);
  });

  test('6b. 边界：全对（近期）→ clamp 到 0.98', () => {
    const result = calculateMastery([
      attempt(true, 0.2, 1),
      attempt(true, 0.2, 0),
    ]);
    expect(result.mastery).toBeGreaterThanOrEqual(0.05);
    expect(result.mastery).toBeLessThanOrEqual(0.98);
    expect(result.mastery).toBe(0.98);
  });

  test('6c. 所有输出 mastery 均在 0~1 范围', () => {
    const cases: KnowledgeAttempt[][] = [
      [attempt(false, 0.5, 0)],
      [attempt(true, 0.5, 0)],
      [attempt(false, 0.8, 10), attempt(false, 0.8, 5), attempt(true, 0.8, 0)],
      [attempt(true, 1.0, 40), attempt(true, 1.0, 20), attempt(true, 1.0, 1)],
    ];
    for (const c of cases) {
      const r = calculateMastery(c);
      expect(r.mastery).toBeGreaterThanOrEqual(0);
      expect(r.mastery).toBeLessThanOrEqual(1);
      expect(['strong', 'medium', 'weak']).toContain(r.trend);
    }
  });
});
