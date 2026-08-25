import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateGoldenCase } from '../visionBenchmarkValidator';
import { runGoldenBenchmark } from '../runGoldenBenchmark';

const BENCHMARK_DIR = resolve(__dirname, '../../../test-assets/vision/benchmark');
const DATASET_PATH = resolve(BENCHMARK_DIR, 'dataset.json');

describe('Golden Dataset v1 regression', () => {
  let dataset: unknown[];

  beforeAll(async () => {
    dataset = JSON.parse(await readFile(DATASET_PATH, 'utf8')) as unknown[];
  });

  it('dataset has 4 cases', () => {
    expect(dataset.length).toBe(4);
  });

  it('all cases are structurally valid and images exist', async () => {
    for (const c of dataset) {
      const validation = validateGoldenCase(c);
      expect(validation.errors).toEqual([]);
      const image = (c as { image: string }).image;
      await expect(access(resolve(BENCHMARK_DIR, image))).resolves.toBeUndefined();
      const expected = (c as { expected: { questionText: string; options: unknown[] } }).expected;
      expect(expected.questionText.length).toBeGreaterThan(0);
      expect(Array.isArray(expected.options)).toBe(true);
    }
  });

  it('benchmark output structure is valid with mock vision', async () => {
    const report = await runGoldenBenchmark(dataset, {
      vision: async (image, c) => ({
        questionText: 'mock question text for ' + c.id,
        options: [],
        subject: c.subject,
        confidence: 0.9,
      }),
    });
    expect(report).toHaveProperty('totalCases');
    expect(report).toHaveProperty('passed');
    expect(report).toHaveProperty('failed');
    expect(report).toHaveProperty('accuracy');
    expect(report).toHaveProperty('failures');
    expect(report).toHaveProperty('coverage');
  });
});
