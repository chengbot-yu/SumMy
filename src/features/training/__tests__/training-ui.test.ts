/**
 * features/training/__tests__/training-ui.test.ts —— 训练 UI 逻辑测试（Phase 7.2）。
 *
 * 覆盖：
 *   - 任务类型映射正确（review/similar/challenge → 中文）
 *   - 科目名称映射（foreign/japanese 等，无单科特判）
 *   - taskKey 稳定生成
 *   - 任务状态循环切换（pending → doing → completed → pending）
 *   - 优先级映射
 */

import { TASK_TYPE_LABEL, TASK_TYPE_GOAL, TASK_TYPE_DURATION, PRIORITY_LABEL, PRIORITY_COLOR } from '../ui/trainingUi';
import { taskKey } from '../ui/SubjectTrainingGroup';
import { subjectDisplayName, isKnownSubject } from '../../../core/subjectNames';

describe('任务类型映射（枚举不变，仅展示）', () => {
  test('review_wrong_question → 错题复习', () => {
    expect(TASK_TYPE_LABEL.review_wrong_question).toBe('错题复习');
    expect(TASK_TYPE_GOAL.review_wrong_question).toBe('重新掌握基础方法');
    expect(TASK_TYPE_DURATION.review_wrong_question).toBe(20);
  });

  test('similar_question → 类似题训练', () => {
    expect(TASK_TYPE_LABEL.similar_question).toBe('类似题训练');
    expect(TASK_TYPE_DURATION.similar_question).toBe(25);
  });

  test('challenge_question → 挑战提升', () => {
    expect(TASK_TYPE_LABEL.challenge_question).toBe('挑战提升');
    expect(TASK_TYPE_DURATION.challenge_question).toBe(30);
  });

  test('枚举键保持原有值（未改枚举）', () => {
    expect(Object.keys(TASK_TYPE_LABEL).sort()).toEqual(
      ['challenge_question', 'review_wrong_question', 'similar_question'],
    );
  });
});

describe('科目名称映射（统一，无单科特判）', () => {
  test('六科名称正确', () => {
    expect(subjectDisplayName('chinese')).toBe('语文');
    expect(subjectDisplayName('math')).toBe('数学');
    expect(subjectDisplayName('foreign')).toBe('外语');
    expect(subjectDisplayName('politics')).toBe('政治');
    expect(subjectDisplayName('history')).toBe('历史');
    expect(subjectDisplayName('geography')).toBe('地理');
  });

  test('future 学科：japanese/english/physics/chemistry/biology 均映射', () => {
    expect(subjectDisplayName('japanese')).toBe('日语');
    expect(subjectDisplayName('english')).toBe('英语');
    expect(subjectDisplayName('physics')).toBe('物理');
    expect(subjectDisplayName('chemistry')).toBe('化学');
    expect(subjectDisplayName('biology')).toBe('生物');
  });

  test('未知 id → 返回原值（不崩溃）', () => {
    expect(subjectDisplayName('unknown_subject')).toBe('unknown_subject');
    expect(isKnownSubject('math')).toBe(true);
    expect(isKnownSubject('nonsense')).toBe(false);
  });
});

describe('taskKey 稳定生成', () => {
  test('同参数生成相同 key', () => {
    expect(taskKey('math', 'review_wrong_question', '二次函数'))
      .toBe(taskKey('math', 'review_wrong_question', '二次函数'));
  });

  test('不同科目/类型/知识点 → 不同 key', () => {
    expect(taskKey('math', 'review_wrong_question', '二次函数'))
      .not.toBe(taskKey('history', 'review_wrong_question', '二次函数'));
    expect(taskKey('math', 'review_wrong_question', '二次函数'))
      .not.toBe(taskKey('math', 'similar_question', '二次函数'));
  });
});

describe('任务状态切换（前端内存管理）', () => {
  /** 模拟 TodayTrainingScreen 的状态循环逻辑。 */
  function nextStatus(cur: 'pending' | 'doing' | 'completed'): 'pending' | 'doing' | 'completed' {
    return cur === 'pending' ? 'doing' : cur === 'doing' ? 'completed' : 'pending';
  }

  test('pending → doing → completed → pending 循环', () => {
    expect(nextStatus('pending')).toBe('doing');
    expect(nextStatus('doing')).toBe('completed');
    expect(nextStatus('completed')).toBe('pending');
  });

  test('缺省状态为 pending', () => {
    const states: Record<string, string> = {};
    const cur = (states['key'] ?? 'pending') as 'pending' | 'doing' | 'completed';
    expect(cur).toBe('pending');
  });
});

describe('优先级映射', () => {
  test('high/medium/low → 中文', () => {
    expect(PRIORITY_LABEL.high).toBe('高优先级');
    expect(PRIORITY_LABEL.medium).toBe('中优先级');
    expect(PRIORITY_LABEL.low).toBe('低优先级');
  });

  test('优先级颜色存在且不同', () => {
    expect(PRIORITY_COLOR.high).toBeDefined();
    expect(PRIORITY_COLOR.medium).toBeDefined();
    expect(PRIORITY_COLOR.low).toBeDefined();
    expect(PRIORITY_COLOR.high).not.toBe(PRIORITY_COLOR.medium);
  });
});
