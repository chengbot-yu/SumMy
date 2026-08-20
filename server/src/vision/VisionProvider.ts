/**
 * server/src/vision/VisionProvider.ts —— 视觉模型 Provider 抽象接口。
 *
 * 设计目标：
 *   未来可替换 Gemini → Qwen → 其他视觉模型，
 *   而不影响数据库 / DeepSeek 分析 / UI / 错题核心流程。
 */

import type { VisionOutput } from './types';

/** Vision 识别请求输入。 */
export interface VisionInput {
  /** 图片 base64（不含 data: 前缀）。 */
  imageBase64: string;
  /** 图片 MIME 类型，如 image/jpeg、image/png。 */
  mimeType: string;
  /** 科目（可选，用于提示词上下文）。 */
  subjectName?: string;
}

/** Vision 识别结果。 */
export interface VisionResult {
  output: VisionOutput;
  model: string;
  /** 请求耗时（毫秒）。 */
  latencyMs: number;
  /** API 返回的 token 统计（不可用时为 undefined）。 */
  usage?: { promptTokens?: number; completionTokens?: number };
}

/** 视觉模型 Provider 统一接口。 */
export interface VisionProvider {
  /** Provider 标识，如 'gemini' / 'qwen'。 */
  readonly name: string;
  /** 识别图片并返回结构化输出。 */
  recognize(input: VisionInput): Promise<VisionResult>;
}
