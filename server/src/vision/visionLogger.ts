/**
 * server/src/vision/visionLogger.ts —— Vision 识别统计日志（Phase 7.10）。
 *
 * 只记录统计信息，禁止记录图片/学生答案原文/用户隐私。
 * 内存累计 + console 输出。
 */

export interface VisionLogEntry {
  timestamp: string;
  provider: string;
  questionType: string;
  confidence: number;
  needsHumanReview: boolean;
  consensusUsed: boolean;
  autoCorrectionUsed: boolean;
}

const MAX_ENTRIES = 100;
const entries: VisionLogEntry[] = [];

/** 记录一次 Vision 识别（脱敏统计）。 */
export function logVisionRecognition(entry: Omit<VisionLogEntry, 'timestamp'>): void {
  const full: VisionLogEntry = { ...entry, timestamp: new Date().toISOString() };
  entries.push(full);
  if (entries.length > MAX_ENTRIES) entries.shift();
  // console 输出不含敏感信息
  console.log(`[VisionLog] provider=${entry.provider} type=${entry.questionType} conf=${entry.confidence.toFixed(2)} review=${entry.needsHumanReview} consensus=${entry.consensusUsed} autocorrect=${entry.autoCorrectionUsed}`);
}

/** 读取日志快照（副本）。 */
export function getVisionLogs(): VisionLogEntry[] {
  return [...entries];
}

/** 清空日志（测试用）。 */
export function clearVisionLogs(): void {
  entries.length = 0;
}
