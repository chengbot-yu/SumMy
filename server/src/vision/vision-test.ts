/**
 * server/src/vision/vision-test.ts —— Vision 独立能力验证脚本。
 *
 * 与正式错题分析流程完全隔离，不访问数据库、不写 SQLite。
 *
 * 用法：
 *   npx tsx server/src/vision/vision-test.ts <imagePath>
 *   npx tsx server/src/vision/vision-test.ts --provider qwen <imagePath>
 *   npx tsx server/src/vision/vision-test.ts --provider gemini <imagePath>
 *
 * 需要：server/.env 中配置对应 API Key
 */

import dotenv from 'dotenv';
import { readFileSync, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { GeminiVisionProvider } from './GeminiVisionProvider';
import { QwenVisionProvider } from './QwenVisionProvider';
import type { VisionProvider } from './VisionProvider';

dotenv.config({ path: './server/.env' });

function parseArgs(args: string[]): { provider: string; imagePath: string } {
  let provider = 'gemini';
  let imagePath = '';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--provider' && args[i + 1]) {
      provider = args[i + 1];
      i++;
    } else if (!imagePath && !args[i].startsWith('--')) {
      imagePath = args[i];
    }
  }

  return { provider, imagePath };
}

function createProvider(name: string): VisionProvider {
  switch (name) {
    case 'qwen': {
      const key = process.env.DASHSCOPE_API_KEY;
      if (!key) throw new Error('DASHSCOPE_API_KEY 未配置');
      return new QwenVisionProvider({ apiKey: key });
    }
    case 'gemini':
    default: {
      const key = process.env.GEMINI_API_KEY;
      if (!key) throw new Error('GEMINI_API_KEY 未配置');
      return new GeminiVisionProvider({ apiKey: key });
    }
  }
}

async function main(): Promise<void> {
  const { provider, imagePath } = parseArgs(process.argv.slice(2));

  if (!imagePath) {
    console.error('用法: npx tsx server/src/vision/vision-test.ts [--provider qwen|gemini] <imagePath>');
    process.exit(1);
  }
  if (!existsSync(imagePath)) {
    console.error(`[Vision Test] 图片不存在: ${imagePath}`);
    process.exit(1);
  }

  const providerName = provider === 'qwen' ? 'Qwen' : 'Gemini';
  const modelName = provider === 'qwen' ? 'qwen3-vl-plus' : 'gemini-2.5-flash';
  const region = provider === 'qwen' ? 'cn-beijing' : 'global';

  // 读取图片 → base64
  const fileBuffer = readFileSync(imagePath);
  const mimeType = inferMimeType(imagePath);
  const imageBase64 = fileBuffer.toString('base64');

  const originalKB = Math.round(fileBuffer.length / 1024);
  const sentKB = Math.round((imageBase64.length * 3) / 4 / 1024);

  console.log('========================================');
  console.log('Vision Test Result');
  console.log('========================================');
  console.log('Provider:', providerName);
  console.log('Model:', modelName);
  if (provider === 'qwen') console.log('Region:', region);
  console.log('Image:', basename(imagePath));
  console.log('Image Format:', mimeType);
  console.log(`原图大小: ${originalKB} KB`);
  console.log(`发送大小(base64): ${sentKB} KB`);
  console.log('----------------------------------------');

  try {
    const vp = createProvider(provider);
    const result = await vp.recognize({ imageBase64, mimeType });

    console.log('Latency:', `${result.latencyMs} ms`);
    if (result.usage) {
      console.log('Input tokens:', result.usage.promptTokens ?? 'N/A');
      console.log('Output tokens:', result.usage.completionTokens ?? 'N/A');
    } else {
      console.log('Input tokens: N/A');
      console.log('Output tokens: N/A');
    }
    console.log('----------------------------------------');
    console.log('questionText:', result.output.questionText);
    console.log('options:', JSON.stringify(result.output.options));
    console.log('studentAnswer:', result.output.studentAnswer);
    console.log('studentWork:', result.output.studentWork);
    console.log('correctAnswer:', result.output.correctAnswer);
    console.log('questionType:', result.output.questionType);
    console.log('formulaText:', result.output.formulaText);
    console.log('visualElements:', JSON.stringify(result.output.visualElements));
    console.log('confidence:', result.output.confidence);
    console.log('----------------------------------------');
    console.log('Validation: PASS');
    console.log('========================================');
  } catch (err) {
    const e = err as Error;
    console.error('[Vision Test FAILED]');
    console.error('Error:', e.message);
    console.error('Latency: N/A');
    console.error('Input tokens: N/A');
    console.error('Output tokens: N/A');
    console.error('----------------------------------------');
    console.error('Validation: FAIL');
    process.exit(2);
  }
}

function inferMimeType(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

main().catch((err) => {
  console.error('Unexpected error:', err instanceof Error ? err.message : err);
  process.exit(1);
});