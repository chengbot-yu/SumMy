import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runGoldenDatasetIntake } from '../goldenDatasetIntake';

async function makeBenchmark(cases: unknown[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'golden-intake-'));
  await mkdir(join(dir, 'images', 'math'), { recursive: true });
  await mkdir(join(dir, 'images', 'japanese'), { recursive: true });
  await writeFile(join(dir, 'dataset.json'), JSON.stringify(cases), 'utf8');
  return dir;
}

describe('runGoldenDatasetIntake', () => {
  it('empty directory reports zero images', async () => {
    const dir = await makeBenchmark([]);
    const report = await runGoldenDatasetIntake(dir);
    expect(report.totalImages).toBe(0);
    expect(report.pending).toBe(0);
    expect(report.bySubject).toEqual({});
    expect(report.missingCases).toEqual([]);
    await rm(dir, { recursive: true, force: true });
  });

  it('image exists but dataset missing case -> pending', async () => {
    const dir = await makeBenchmark([]);
    await writeFile(join(dir, 'images', 'math', 'math_001.jpg'), 'x', 'utf8');
    const report = await runGoldenDatasetIntake(dir);
    expect(report.totalImages).toBe(1);
    expect(report.labeled).toBe(0);
    expect(report.pending).toBe(1);
    expect(report.bySubject.math).toBe(1);
    await rm(dir, { recursive: true, force: true });
  });

  it('labeled case counts image as labeled', async () => {
    const dir = await makeBenchmark([
      { id: 'm1', subject: 'math', type: 'choice', image: 'images/math/math_001.jpg', expected: { questionText: '题目' } },
    ]);
    await writeFile(join(dir, 'images', 'math', 'math_001.jpg'), 'x', 'utf8');
    const report = await runGoldenDatasetIntake(dir);
    expect(report.totalImages).toBe(1);
    expect(report.labeled).toBe(1);
    expect(report.pending).toBe(0);
    expect(report.bySubject.math).toBe(1);
    await rm(dir, { recursive: true, force: true });
  });

  it('dataset references missing image -> missingCases list', async () => {
    const dir = await makeBenchmark([
      { id: 'm2', subject: 'math', type: 'choice', image: 'images/math/notfound.jpg', expected: { questionText: '题目' } },
    ]);
    const report = await runGoldenDatasetIntake(dir);
    expect(report.missingCases).toContain('images/math/notfound.jpg');
    await rm(dir, { recursive: true, force: true });
  });

  it('scans six subject directories', async () => {
    const dir = await makeBenchmark([]);
    for (const subject of ['chinese', 'math', 'foreign_language', 'politics', 'history', 'geography']) {
      await mkdir(join(dir, 'images', subject), { recursive: true });
      await writeFile(join(dir, 'images', subject, `${subject}_001.jpg`), 'x', 'utf8');
    }
    const report = await runGoldenDatasetIntake(dir);
    expect(report.totalImages).toBe(6);
    expect(Object.keys(report.bySubject).sort()).toEqual(['chinese', 'foreign_language', 'geography', 'history', 'math', 'politics']);
    await rm(dir, { recursive: true, force: true });
  });
});
