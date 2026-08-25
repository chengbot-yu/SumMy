import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadVisionGoldenDataset } from '../visionGoldenDataset';

const GOLDEN_PATH = resolve(__dirname, '../../../test-assets/vision/golden/dataset.json');

describe('loadVisionGoldenDataset', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'vision-golden-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('loads existing dataset', async () => {
    const dataset = await loadVisionGoldenDataset(GOLDEN_PATH);
    expect(dataset.cases.length).toBeGreaterThan(0);
    expect(dataset.cases[0]).toHaveProperty('id');
  });

  it('empty dataset passes', async () => {
    const file = join(dir, 'empty.json');
    await writeFile(file, JSON.stringify({ schemaVersion: '1.0', cases: [] }), 'utf8');
    const dataset = await loadVisionGoldenDataset(file);
    expect(dataset.cases).toEqual([]);
  });

  it('invalid JSON fails', async () => {
    const file = join(dir, 'bad.json');
    await writeFile(file, '{not-json', 'utf8');
    await expect(loadVisionGoldenDataset(file)).rejects.toThrow('JSON 解析失败');
  });

  it('missing field fails', async () => {
    const file = join(dir, 'missing.json');
    await writeFile(file, JSON.stringify({ cases: [{ imagePath: 'x.jpg', subject: 'math', questionType: 'choice', expectsQuestionText: true, expectsAnswer: false }] }), 'utf8');
    await expect(loadVisionGoldenDataset(file)).rejects.toThrow('缺少 id');
  });
});
