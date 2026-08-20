/**
 * server/src/vision/benchmark/phase97RealPipelineBenchmark.ts —— Phase 9.7 真实图片全链路压测脚本。
 *
 * 用途：
 *   读取 test-assets/vision/*.jpg|png，对每张真实图片依次执行：
 *     Vision consensus → normalize → quality → DeepSeek 分析
 *   统计各环节成功率，输出简明 JSON + 表格。
 *
 * 约束：
 *   - 不修改业务逻辑 / benchmark 现有逻辑；
 *   - 不写数据库、不落盘用户数据；
 *   - 真实调用 Vision / DeepSeek API，消耗额度；
 *   - 不打印任何 API Key。
 *
 * 运行：
 *   npx tsx server/src/vision/benchmark/phase97RealPipelineBenchmark.ts
 */

import dotenv from 'dotenv';

dotenv.config({ path: './server/.env' });
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createPrimaryVisionProvider, createSecondaryVisionProvider } from '../VisionProviderFactory';
import { runVisionConsensus } from '../consensus/visionConsensus';
import { normalizeVisionOutput } from '../normalize';
import { calculateVisionQuality, isVisionQualityAcceptable } from '../visionQuality';
import { DeepSeekClient } from '../../deepseek/client';
import { analyzeFromVisionOutput } from '../../deepseek/analysis';
import { clearAnalysisCache } from '../../deepseek/analysisCache';

const ASSETS_DIR = join(process.cwd(), 'test-assets', 'vision');

interface Phase97ImageResult {
  image: string;
  visionSuccess: boolean;
  visionQuestionTextEmpty: boolean;
  consensusCorrected: boolean;
  consensusProviders: string[];
  normalizeSuccess: boolean;
  qualityLevel: string;
  qualityAcceptable: boolean;
  deepseekSuccess: boolean;
  deepseekWarningCount: number;
  error?: string;
  reasons: string[];
}

function countPct(n: number, total: number): string {
  return total === 0 ? '0%' : `${Math.round((n / total) * 100)}%`;
}

async function runImage(
  imagePath: string,
  imageName: string,
  deepseekClient: DeepSeekClient,
): Promise<Phase97ImageResult> {
  const base64 = readFileSync(imagePath).toString('base64');
  const reasons: string[] = [];

  // 1. Vision consensus
  let consensus;
  try {
    consensus = await runVisionConsensus(
      createPrimaryVisionProvider(),
      createSecondaryVisionProvider(),
      {
        imageBase64: base64,
        mimeType: 'image/jpeg',
        subjectName: '考试科目',
      },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      image: imageName,
      visionSuccess: false,
      visionQuestionTextEmpty: true,
      consensusCorrected: false,
      consensusProviders: [],
      normalizeSuccess: false,
      qualityLevel: 'poor',
      qualityAcceptable: false,
      deepseekSuccess: false,
      deepseekWarningCount: 0,
      error: `vision_failed: ${msg}`,
      reasons: [`Vision 调用失败: ${msg}`],
    };
  }

  reasons.push(...consensus.reason);

  const rawOutput = consensus.finalResult;
  const visionSuccess = true;
  const visionQuestionTextEmpty = !rawOutput.questionText || rawOutput.questionText.trim().length === 0;
  const consensusCorrected = consensus.reason.some((r) => /修正|纠错|不一致|选择/.test(r));
  const consensusProviders = consensus.providers.map((p) => p.provider);

  // 2. normalize
  let normalized;
  try {
    normalized = normalizeVisionOutput(rawOutput);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      image: imageName,
      visionSuccess,
      visionQuestionTextEmpty,
      consensusCorrected,
      consensusProviders,
      normalizeSuccess: false,
      qualityLevel: 'poor',
      qualityAcceptable: false,
      deepseekSuccess: false,
      deepseekWarningCount: 0,
      error: `normalize_failed: ${msg}`,
      reasons,
    };
  }

  // 3. quality
  const quality = calculateVisionQuality(normalized);
  const qualityAcceptable = isVisionQualityAcceptable(quality);

  // 4. DeepSeek analysis
  let deepseekSuccess = false;
  let deepseekWarningCount = 0;
  let deepseekError: string | undefined;
  try {
    clearAnalysisCache();
    const analysisResult = await analyzeFromVisionOutput(deepseekClient, {
      visionOutput: normalized,
      subjectName: '考试科目',
    });
    deepseekSuccess = true;
    deepseekWarningCount = analysisResult.warnings?.length ?? 0;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    deepseekError = `deepseek_failed: ${msg}`;
  }

  return {
    image: imageName,
    visionSuccess,
    visionQuestionTextEmpty,
    consensusCorrected,
    consensusProviders,
    normalizeSuccess: true,
    qualityLevel: quality.level,
    qualityAcceptable,
    deepseekSuccess,
    deepseekWarningCount,
    ...(deepseekError ? { error: deepseekError } : {}),
    reasons,
  };
}

async function main(): Promise<void> {
  const files = readdirSync(ASSETS_DIR)
    .filter((f) => /\.(jpg|jpeg|png)$/i.test(f))
    .sort();

  if (files.length === 0) {
    console.log('无真实图片样本（可在 test-assets/vision/ 放置 jpg/png 图片后重跑）');
    return;
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    console.error('[Phase97] 缺少 DEEPSEEK_API_KEY，无法运行 DeepSeek 环节');
    process.exit(1);
  }

  const deepseekClient = new DeepSeekClient({ apiKey });
  const results: Phase97ImageResult[] = [];

  console.log(`[Phase97] 开始真实图片全链路压测，共 ${files.length} 张图片...`);

  for (const file of files) {
    const imagePath = join(ASSETS_DIR, file);
    console.log(`[Phase97] 处理 ${file} ...`);
    const result = await runImage(imagePath, file, deepseekClient);
    results.push(result);
    console.log(
      `  vision=${result.visionSuccess ? 'OK' : 'FAIL'} ` +
      `normalize=${result.normalizeSuccess ? 'OK' : 'FAIL'} ` +
      `quality=${result.qualityLevel}/${result.qualityAcceptable ? 'accept' : 'low'} ` +
      `consensusCorrected=${result.consensusCorrected} ` +
      `deepseek=${result.deepseekSuccess ? 'OK' : 'FAIL'}${result.error ? ` (${result.error})` : ''}`,
    );
  }

  const total = results.length;
  const visionOk = results.filter((r) => r.visionSuccess).length;
  const normalizeOk = results.filter((r) => r.normalizeSuccess).length;
  const qualityLow = results.filter((r) => !r.qualityAcceptable).length;
  const consensusCorrected = results.filter((r) => r.consensusCorrected).length;
  const deepseekOk = results.filter((r) => r.deepseekSuccess).length;

  console.log('\n===== Phase 9.7 Real Pipeline Benchmark =====');
  console.log(`图片数量: ${total}`);
  console.log(`Vision 调用成功率: ${countPct(visionOk, total)} (${visionOk}/${total})`);
  console.log(`normalize 成功率: ${countPct(normalizeOk, total)} (${normalizeOk}/${total})`);
  console.log(`quality 不通过率: ${countPct(qualityLow, total)} (${qualityLow}/${total})`);
  console.log(`consensus 修正/仲裁触发率: ${countPct(consensusCorrected, total)} (${consensusCorrected}/${total})`);
  console.log(`DeepSeek 分析成功率: ${countPct(deepseekOk, total)} (${deepseekOk}/${total})`);
  console.log('\n逐图结果:');
  console.log(JSON.stringify(results, null, 2));
  console.log('================================================');
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error('[Phase97] 运行失败:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
