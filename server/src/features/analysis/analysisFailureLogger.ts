/**
 * server/src/features/analysis/analysisFailureLogger.ts —— 真实失败案例记录（Phase 8.2）。
 *
 * 只记录 benchmark 评估数据：
 *   { caseId, expected, actual, errorType, confidence, timestamp }
 *
 * 禁止记录：用户ID、图片、私人数据、题干/答案原文（只保留 benchmark 元数据）。
 * 内存存储 + 显式写文件（CLI 调用 writeAnalysisFailures），测试不落盘。
 */

import * as fs from 'fs';

export interface AnalysisFailureRecord {
  /** benchmark 用例 id（非用户数据）。 */
  caseId: string;
  /** 期望错误类型。 */
  expected: string;
  /** 实际错误类型。 */
  actual: string;
  /** 实际分类类型（与 actual 相同，保留别名语义）。 */
  errorType: string;
  /** 分类置信度 0-1（可缺省）。 */
  confidence: number | undefined;
  /** ISO 时间戳。 */
  timestamp: string;
}

const MAX_FAILURES = 1000;
const failures: AnalysisFailureRecord[] = [];

/** 记录一条失败（benchmark 分类错误）。 */
export function logAnalysisFailure(record: AnalysisFailureRecord): void {
  failures.push(record);
  if (failures.length > MAX_FAILURES) {
    failures.shift();
  }
}

/** 读取全部失败记录（副本，防止外部修改）。 */
export function getAnalysisFailures(): AnalysisFailureRecord[] {
  return [...failures];
}

/** 清空失败记录（benchmark 每次运行前调用）。 */
export function clearAnalysisFailures(): void {
  failures.length = 0;
}

/** 失败记录条数（测试用）。 */
export function analysisFailureCount(): number {
  return failures.length;
}

/** 写入 JSON 文件（只含 benchmark 数据，无用户ID/图片/隐私）。返回写入条数。 */
export function writeAnalysisFailures(filePath: string): number {
  const data = JSON.stringify(failures, null, 2);
  fs.writeFileSync(filePath, data, 'utf8');
  return failures.length;
}
