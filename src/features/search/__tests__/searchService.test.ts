import { searchAll } from '../searchService';
import type { SQLiteDatabase } from 'expo-sqlite';

function fakeDb(rows: {
  wrong?: unknown[];
  papers?: unknown[];
}): SQLiteDatabase {
  return {
    getAllAsync: jest.fn((sql: string, ...params: unknown[]) => {
      const like = typeof params[0] === 'string' ? params[0].replace(/%/g, '') : '';
      const filter = (row: unknown) => !like || JSON.stringify(row).includes(like);
      if (sql.includes('FROM wrong_questions')) return Promise.resolve((rows.wrong ?? []).filter(filter));
      if (sql.includes('FROM papers')) return Promise.resolve((rows.papers ?? []).filter(filter));
      return Promise.resolve([]);
    }),
  } as unknown as SQLiteDatabase;
}

const wrongRow = {
  id: 'w1',
  subject_id: 'math',
  title: '二次函数',
  extracted_text: '求 f(x) 最小值',
  vision_result: JSON.stringify({ questionText: '求 f(x)=x² 最小值' }),
  knowledge_points: JSON.stringify(['二次函数', '最值']),
  created_at: '2026-01-01T00:00:00.000Z',
};

describe('searchAll', () => {
  it('returns empty for empty keyword', async () => {
    const result = await searchAll(fakeDb({ wrong: [wrongRow] }), '   ');
    expect(result).toEqual([]);
  });

  it('returns matched mistake for single keyword', async () => {
    const result = await searchAll(fakeDb({ wrong: [wrongRow] }), '二次函数');
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('mistake');
    if (result[0].type === 'mistake') {
      expect(result[0].knowledgePoints).toContain('二次函数');
      expect(result[0].questionText).toContain('求 f(x)');
    }
  });

  it('matches fuzzy across multiple fields', async () => {
    const rows = [
      { ...wrongRow, id: 'w1', title: '导数' },
      { ...wrongRow, id: 'w2', title: '数列', vision_result: JSON.stringify({ questionText: '二次函数与数列' }) },
    ];
    const result = await searchAll(fakeDb({ wrong: rows }), '二次函数');
    expect(result).toHaveLength(2);
  });

  it('returns empty when no match', async () => {
    const result = await searchAll(fakeDb({ wrong: [wrongRow] }), '不存在的关键词');
    expect(result).toEqual([]);
  });

  it('returns papers by title', async () => {
    const paperRow = {
      id: 'p1',
      title: '二次函数错题卷',
      subject_id: 'math',
      question_count: 3,
      config: '{}',
      status: 'completed',
      created_at: '2026-01-02T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    };
    const result = await searchAll(fakeDb({ wrong: [wrongRow], papers: [paperRow] }), '二次函数');
    expect(result.some((r) => r.type === 'paper')).toBe(true);
  });
});
