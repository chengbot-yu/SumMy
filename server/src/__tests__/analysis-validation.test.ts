/**
 * server/src/__tests__/analysis-validation.test.ts —— Phase 6.1 validateAnalysisJson 测试。
 *
 * 覆盖：
 *   Case 1: 旧格式 JSON（无新字段）→ PASS
 *   Case 2: 新格式 JSON（含 structuredKnowledgePoints / errorPatterns / learningSummary）→ PASS
 *   Case 3: 部分字段缺失 → PASS
 *   边界：新字段格式非法 → 按字段分别报错 / 缺失不失败
 */

import {
  validateAnalysisJson,
  truncateErrorReason,
  ERROR_REASON_MAX_LENGTH,
  ERROR_REASON_TRUNCATE_MARKER,
} from '../deepseek/analysis';

const OLD_FORMAT = JSON.stringify({
  knowledgePoints: ['助词'],
  errorReason: '错误原因',
  difficulty: 0.5,
  analysis: '解析内容',
});

const NEW_FORMAT = JSON.stringify({
  knowledgePoints: ['助词', '接续'],
  errorReason: '学生混淆了助词 に 和 で',
  difficulty: 0.6,
  analysis: '详细解析',
  structuredKnowledgePoints: [
    { name: '助词に的用法', category: 'grammar', confidence: 0.9 },
    { name: '助词で的用法', category: 'grammar', confidence: 0.85 },
  ],
  errorPatterns: ['容易混淆助词 に 和 で', '语境判断不足'],
  learningSummary: '当前主要问题集中在助词辨析，需要加强地点表达和语境判断练习。',
});

describe('validateAnalysisJson —— Phase 6.1 新字段', () => {
  test('Case 1: 旧格式 JSON（无新字段）→ PASS，新字段缺省', () => {
    const result = validateAnalysisJson(OLD_FORMAT);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.knowledgePoints).toEqual(['助词']);
      expect(result.output.structuredKnowledgePoints).toBeUndefined();
      expect(result.output.errorPatterns).toBeUndefined();
      expect(result.output.learningSummary).toBeUndefined();
    }
  });

  test('Case 2: 新格式 JSON（含全部新字段）→ PASS 且解析正确', () => {
    const result = validateAnalysisJson(NEW_FORMAT);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.structuredKnowledgePoints).toEqual([
        { name: '助词に的用法', category: 'grammar', confidence: 0.9 },
        { name: '助词で的用法', category: 'grammar', confidence: 0.85 },
      ]);
      expect(result.output.errorPatterns).toEqual(['容易混淆助词 に 和 で', '语境判断不足']);
      expect(result.output.learningSummary).toContain('助词辨析');
    }
  });

  test('Case 3: 部分字段缺失（只有 errorPatterns）→ PASS', () => {
    const partial = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      errorPatterns: ['容易混淆助词 に 和 で'],
    });
    const result = validateAnalysisJson(partial);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.errorPatterns).toEqual(['容易混淆助词 に 和 で']);
      expect(result.output.structuredKnowledgePoints).toBeUndefined();
      expect(result.output.learningSummary).toBeUndefined();
    }
  });

  test('Case 3b: 只有 structuredKnowledgePoints → PASS', () => {
    const partial = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      structuredKnowledgePoints: [{ name: '助词に的用法', category: 'grammar', confidence: 0.8 }],
    });
    const result = validateAnalysisJson(partial);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.structuredKnowledgePoints).toHaveLength(1);
      expect(result.output.errorPatterns).toBeUndefined();
    }
  });

  test('Case 3c: 只有 learningSummary → PASS', () => {
    const partial = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      learningSummary: '需要加强练习',
    });
    const result = validateAnalysisJson(partial);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.learningSummary).toBe('需要加强练习');
    }
  });

  test('structuredKnowledgePoints 项缺 name → 失败', () => {
    const bad = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      structuredKnowledgePoints: [{ category: 'grammar' }],
    });
    const result = validateAnalysisJson(bad);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('name');
  });

  test('structuredKnowledgePoints confidence 超出 0-1 → 失败', () => {
    const bad = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      structuredKnowledgePoints: [{ name: 'x', confidence: 1.5 }],
    });
    const result = validateAnalysisJson(bad);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('confidence');
  });

  test('structuredKnowledgePoints 不是数组 → 失败', () => {
    const bad = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      structuredKnowledgePoints: 'not-array',
    });
    const result = validateAnalysisJson(bad);
    expect(result.valid).toBe(false);
  });

  test('errorPatterns 含非字符串 → 失败', () => {
    const bad = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      errorPatterns: ['正确', 123],
    });
    const result = validateAnalysisJson(bad);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('errorPatterns');
  });

  test('learningSummary 非字符串 → 失败', () => {
    const bad = JSON.stringify({
      knowledgePoints: ['助词'],
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
      learningSummary: 42,
    });
    const result = validateAnalysisJson(bad);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('learningSummary');
  });

  test('旧字段仍受原有校验约束（缺 knowledgePoints → 失败）', () => {
    const bad = JSON.stringify({
      errorReason: '错误原因',
      difficulty: 0.5,
      analysis: '解析内容',
    });
    const result = validateAnalysisJson(bad);
    expect(result.valid).toBe(false);
  });
});

describe('validateAnalysisJson —— Phase 6.2 subject / questionType', () => {
  const base = {
    knowledgePoints: ['知识点'],
    errorReason: '错误原因',
    difficulty: 0.5,
    analysis: '解析内容',
  };

  test('1. subject 缺失 → PASS', () => {
    const result = validateAnalysisJson(JSON.stringify(base));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBeUndefined();
  });

  test('2. subject=japanese → PASS', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, subject: 'japanese' }));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBe('japanese');
  });

  test('3. subject=math → PASS', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, subject: 'math' }));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBe('math');
  });

  test('4. subject=history → PASS', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, subject: 'history' }));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBe('history');
  });

  test('5. subject=politics → PASS', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, subject: 'politics' }));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBe('politics');
  });

  test('6. subject=geography → PASS', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, subject: 'geography' }));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.subject).toBe('geography');
  });

  test('7. questionType 缺失 → PASS', () => {
    const result = validateAnalysisJson(JSON.stringify(base));
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.output.questionType).toBeUndefined();
  });

  test('8. questionType 新值（calculation / map_analysis / material_analysis）→ PASS', () => {
    for (const qt of ['calculation', 'map_analysis', 'material_analysis', 'modern_reading', 'proof']) {
      const result = validateAnalysisJson(JSON.stringify({ ...base, questionType: qt }));
      expect(result.valid).toBe(true);
      if (result.valid) expect(result.output.questionType).toBe(qt);
    }
  });

  test('8b. subject + questionType 同时存在 → PASS', () => {
    const result = validateAnalysisJson(
      JSON.stringify({ ...base, subject: 'geography', questionType: 'map_analysis' }),
    );
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.subject).toBe('geography');
      expect(result.output.questionType).toBe('map_analysis');
    }
  });

  test('subject 非字符串 → 失败', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, subject: 123 }));
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('subject');
  });

  test('questionType 非字符串 → 失败', () => {
    const result = validateAnalysisJson(JSON.stringify({ ...base, questionType: ['x'] }));
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('questionType');
  });
});


describe('validateAnalysisJson —— errorReason 超长自动截断（Phase 9.6）', () => {
  const base = {
    knowledgePoints: ['知识点'],
    difficulty: 0.5,
    analysis: '解析内容',
  };

  test('errorReason 恰好等于 500 字符 → 不截断、不警告、正常通过', () => {
    const errorReason = '错'.repeat(ERROR_REASON_MAX_LENGTH);
    const result = validateAnalysisJson(JSON.stringify({ ...base, errorReason }));
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.errorReason).toBe(errorReason);
      expect(result.warnings).toBeUndefined();
    }
  });

  test('errorReason 超过 500 字符 → 不再失败，自动截断且保留前后有效信息', () => {
    const errorReason = '开头信息' + '长'.repeat(600) + '结尾关键信息';
    const result = validateAnalysisJson(JSON.stringify({ ...base, errorReason }));
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.errorReason.length).toBeLessThanOrEqual(ERROR_REASON_MAX_LENGTH);
      expect(result.output.errorReason).toContain('开头信息');
      expect(result.output.errorReason).toContain('结尾关键信息');
      expect(result.output.errorReason).toContain(ERROR_REASON_TRUNCATE_MARKER);
      expect(result.warnings).toBeDefined();
      expect(result.warnings?.[0]).toContain('errorReason');
    }
  });

  test('truncateErrorReason 直接截断：长度安全且包含首尾', () => {
    const long = 'HEAD-' + 'x'.repeat(1000) + '-TAIL';
    const truncated = truncateErrorReason(long);
    expect(truncated.length).toBeLessThanOrEqual(ERROR_REASON_MAX_LENGTH);
    expect(truncated.startsWith('HEAD-')).toBe(true);
    expect(truncated.endsWith('-TAIL')).toBe(true);
    expect(truncated).toContain(ERROR_REASON_TRUNCATE_MARKER);
  });

  test('短文本 truncateErrorReason 原样返回', () => {
    const short = '错误原因';
    expect(truncateErrorReason(short)).toBe(short);
  });
});

describe('validateAnalysisJson —— Markdown JSON 容错（Bug 修复）', () => {
  const VALID_JSON = JSON.stringify({
    knowledgePoints: ['助词'],
    errorReason: '错误原因',
    difficulty: 0.5,
    analysis: '解析内容',
  });

  test('```json 代码块包裹 → 解析成功', () => {
    const result = validateAnalysisJson('```json\n' + VALID_JSON + '\n```');
    expect(result.valid).toBe(true);
  });

  test('纯 ``` 代码块包裹 → 解析成功', () => {
    const result = validateAnalysisJson('```\n' + VALID_JSON + '\n```');
    expect(result.valid).toBe(true);
  });

  test('JSON 前后带说明文字 → 解析成功', () => {
    const result = validateAnalysisJson('好的，以下是分析结果：\n' + VALID_JSON + '\n希望对你有所帮助。');
    expect(result.valid).toBe(true);
  });

  test('说明文字 + 代码块 + 说明文字 混合 → 解析成功', () => {
    const result = validateAnalysisJson('解析如下：\n```json\n' + VALID_JSON + '\n```\n如有问题请指出。');
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.output.knowledgePoints).toEqual(['助词']);
    }
  });

  test('无 JSON 边界（无 { }）→ 仍返回 JSON 解析失败', () => {
    const result = validateAnalysisJson('这不是 JSON，只是一段普通文字。');
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toBe('JSON 解析失败');
  });

  test('内容本身是非法 JSON → 仍返回 JSON 解析失败', () => {
    const result = validateAnalysisJson('{"knowledgePoints": [}');
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toBe('JSON 解析失败');
  });

  test('清洗后字段校验不变：缺少 knowledgePoints 仍报错', () => {
    const result = validateAnalysisJson('```json\n{"errorReason":"x","difficulty":0.5,"analysis":"a"}\n```');
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain('knowledgePoints');
  });
});
