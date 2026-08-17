import {
  belongsToSubject,
  filterBySubject,
  isSubjectId,
  isSubjectName,
  SUBJECTS,
  subjectNameOf,
  subjectPromptConstraint,
  toSubjectId,
} from '../subjects';

describe('six-subject constant layer', () => {
  test('exactly six subjects exist', () => {
    expect(SUBJECTS).toHaveLength(6);
  });

  test('subject ids are unique', () => {
    const ids = SUBJECTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(6);
  });

  test('covers the six fixed subjects', () => {
    const names = SUBJECTS.map((s) => s.name).sort();
    expect(names).toEqual(['地理', '数学', '外语', '政治', '历史', '语文'].sort());
  });

  test('every subject has a non-empty name', () => {
    for (const s of SUBJECTS) {
      expect(s.name.length).toBeGreaterThan(0);
    }
  });
});

describe('subject id/name validation', () => {
  test('isSubjectId accepts all six ids', () => {
    for (const s of SUBJECTS) {
      expect(isSubjectId(s.id)).toBe(true);
    }
  });

  test('isSubjectId rejects unknown / empty / dirty values', () => {
    expect(isSubjectId('physics')).toBe(false);
    expect(isSubjectId('')).toBe(false);
    expect(isSubjectId(' MATH ')).toBe(false);
    expect(isSubjectId(undefined as unknown as string)).toBe(false);
    expect(isSubjectId(null as unknown as string)).toBe(false);
  });

  test('isSubjectName accepts and rejects correctly', () => {
    expect(isSubjectName('数学')).toBe(true);
    expect(isSubjectName('科学')).toBe(false);
  });
});

describe('strict subject isolation', () => {
  type Mistake = { id: number; subjectId: string; content: string };

  const maths: Mistake[] = [
    { id: 1, subjectId: 'math', content: '二次函数' },
    { id: 2, subjectId: 'math', content: '导数' },
  ];
  const history: Mistake[] = [{ id: 3, subjectId: 'history', content: '辛亥革命' }];
  const foreign: Mistake[] = [{ id: 4, subjectId: 'foreign', content: '完形填空' }];
  const all = [...maths, ...history, ...foreign];

  test('toSubjectId returns null for illegal input (drops dirty/cross data)', () => {
    expect(toSubjectId('math')).toBe('math');
    expect(toSubjectId('Physics')).toBeNull();
    expect(toSubjectId('')).toBeNull();
    expect(toSubjectId(null)).toBeNull();
    expect(toSubjectId(undefined)).toBeNull();
    // 混入的数据 id 非法 → 视为不可信
    expect(toSubjectId('geographyx')).toBeNull();
  });

  test('belongsToSubject only matches exact subject', () => {
    expect(belongsToSubject(all[0], 'math')).toBe(true);
    expect(belongsToSubject(all[2], 'history')).toBe(true);
    // 跨学科必须判为 false
    expect(belongsToSubject(all[0], 'history')).toBe(false);
    expect(belongsToSubject(all[0], 'geography')).toBe(false);
  });

  test('filterBySubject isolates each subject and never mixes', () => {
    const mathOnly = filterBySubject(all, 'math');
    expect(mathOnly.map((m) => m.id)).toEqual([1, 2]);
    // 历史数据不能混入数学
    expect(mathOnly.some((m) => m.subjectId !== 'math')).toBe(false);

    const histOnly = filterBySubject(all, 'history');
    expect(histOnly.map((m) => m.id)).toEqual([3]);
    // 数学数据不能混入历史
    expect(histOnly.some((m) => m.subjectId !== 'history')).toBe(false);
  });

  test('filterBySubject drops rows whose subjectId is illegal/unknown', () => {
    const withJunk: Mistake[] = [
      ...all,
      { id: 99, subjectId: 'physics', content: '非法科目应被剔除' },
    ];
    const mathOnly = filterBySubject(withJunk, 'math');
    expect(mathOnly.map((m) => m.id)).toEqual([1, 2]);
  });

  test('subjectNameOf resolves names and rejects illegal ids', () => {
    expect(subjectNameOf('math')).toBe('数学');
    expect(subjectNameOf('politics')).toBe('政治');
    expect(() => subjectNameOf('physics' as never)).toThrow();
  });

  test('prompt constraint names exactly one subject', () => {
    const c = subjectPromptConstraint('math');
    expect(c).toContain('数学');
    expect(c).toContain('禁止');
  });
});
