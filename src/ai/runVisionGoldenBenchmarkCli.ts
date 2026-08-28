/**
 * src/ai/runVisionGoldenBenchmarkCli.ts
 * 开发用 CLI：运行真实 Vision Golden Benchmark。
 * 不进入 App 运行流程。
 */

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { analyzeImageWithProvider } from './localAiClient';
import { parseProviderJson } from './parseJson';
import { runGoldenBenchmark } from './runGoldenBenchmark';

const PROJECT_ROOT = resolve(__dirname, '../..');
const BENCHMARK_DIR = resolve(PROJECT_ROOT, 'test-assets/vision/benchmark');
const DATASET_PATH = resolve(BENCHMARK_DIR, 'dataset.json');
const REPORT_PATH = resolve(PROJECT_ROOT, 'vision-golden-benchmark-report.json');
const ENV_PATH = resolve(PROJECT_ROOT, 'server/.env');

const BENCHMARK_VISION_PROMPT = `你是高中错题识别助手。只输出最终 JSON，不要思考/解释/Markdown。原样提取题目，禁止翻译、总结、改写。studentAnswer 必须来自图片中学生实际作答，看不到则返回空字符串，禁止猜测。correctAnswer 是标准答案，与 studentAnswer 独立。只输出 questionText、options、studentAnswer、correctAnswer、subject、questionType、confidence 七个字段，不要输出 explanation/knowledgePoint。字段缺失时填空字符串或空数组。subject 用英文编码：math/history/geography/politics/chinese/foreign_language。`;

async function loadApiKey(): Promise<string> {
  const raw = await readFile(ENV_PATH, 'utf8');
  const line = raw.split('\n').find((l) => l.startsWith('DEEPSEEK_API_KEY='));
  if (!line) throw new Error('server/.env 缺少 DEEPSEEK_API_KEY');
  return line.split('=').slice(1).join('=').trim();
}

async function main() {
  const datasetRaw = await readFile(DATASET_PATH, 'utf8');
  const dataset = JSON.parse(datasetRaw) as unknown[];

  const apiKey = await loadApiKey();
  const provider = {
    id: 'deepseek-benchmark',
    name: 'DeepSeek Benchmark',
    baseUrl: 'https://api.deepseek.com',
    apiKey,
    models: ['deepseek-v4-flash-vision-exp'],
  };

  const report = await runGoldenBenchmark(dataset, {
    vision: async (imagePath) => {
      const file = await readFile(resolve(BENCHMARK_DIR, imagePath));
      const base64 = file.toString('base64');
      const result = await analyzeImageWithProvider(provider, base64, 'image/jpeg', BENCHMARK_VISION_PROMPT, 8192);
      if (!result.success || !result.content) {
        throw new Error(result.error ?? 'Vision 调用失败');
      }
      return parseProviderJson(result.content);
    },
  });

  await writeFile(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
