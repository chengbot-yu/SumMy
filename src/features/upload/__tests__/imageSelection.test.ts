import {
  appendImages,
  clearImages,
  countBySource,
  isValidImageUri,
  removeImageByUri,
  toSelectedImage,
} from '../imageSelection';
import type { SelectedImage } from '../types';

function img(uri: string, source: SelectedImage['source'] = 'library', addedAt = 1): SelectedImage {
  return { uri, source, addedAt };
}

describe('isValidImageUri', () => {
  test('accepts non-empty string URIs', () => {
    expect(isValidImageUri('file:///a/b.png')).toBe(true);
    expect(isValidImageUri('file:///c/d.jpg')).toBe(true);
  });

  test('rejects empty / whitespace / non-string / null / undefined', () => {
    expect(isValidImageUri('')).toBe(false);
    expect(isValidImageUri('   ')).toBe(false);
    expect(isValidImageUri(42)).toBe(false);
    expect(isValidImageUri(null)).toBe(false);
    expect(isValidImageUri(undefined)).toBe(false);
    expect(isValidImageUri({})).toBe(false);
  });
});

describe('toSelectedImage', () => {
  test('builds a valid SelectedImage', () => {
    const s = toSelectedImage('file:///x.png', 'camera', 100);
    expect(s).toEqual({ uri: 'file:///x.png', source: 'camera', addedAt: 100 });
  });

  test('returns null for invalid uri (never trusts dirty input)', () => {
    expect(toSelectedImage('', 'library')).toBeNull();
    expect(toSelectedImage(undefined, 'library')).toBeNull();
    expect(toSelectedImage(null, 'library')).toBeNull();
  });
});

describe('appendImages —— 添加 / 多选 / 追加 / 去重', () => {
  test('adds a single image to empty list', () => {
    const next = appendImages([], [img('file:///1.png')]);
    expect(next).toHaveLength(1);
    expect(next[0].uri).toBe('file:///1.png');
  });

  test('adds multiple images at once (相册多选)', () => {
    const next = appendImages([], [img('file:///1.png'), img('file:///2.png'), img('file:///3.png')]);
    expect(next.map((i) => i.uri)).toEqual(['file:///1.png', 'file:///2.png', 'file:///3.png']);
  });

  test('second selection appends without overwriting (重新选择不覆盖)', () => {
    const first = appendImages([], [img('file:///1.png'), img('file:///2.png')]);
    const second = appendImages(first, [img('file:///3.png')]);
    expect(second.map((i) => i.uri)).toEqual(['file:///1.png', 'file:///2.png', 'file:///3.png']);
  });

  test('duplicate URIs are deduped, keeping first occurrence', () => {
    const next = appendImages([img('file:///1.png')], [img('file:///1.png'), img('file:///2.png')]);
    expect(next.map((i) => i.uri)).toEqual(['file:///1.png', 'file:///2.png']);
  });

  test('invalid entries are dropped silently', () => {
    const next = appendImages([], [null, img('file:///2.png'), undefined as unknown as SelectedImage]);
    expect(next.map((i) => i.uri)).toEqual(['file:///2.png']);
  });
});

describe('removeImageByUri —— 删除', () => {
  test('removes one image; others unaffected', () => {
    const list = [img('file:///1.png'), img('file:///2.png'), img('file:///3.png')];
    const next = removeImageByUri(list, 'file:///2.png');
    expect(next.map((i) => i.uri)).toEqual(['file:///1.png', 'file:///3.png']);
  });

  test('removing nonexistent uri is a no-op (幂等)', () => {
    const list = [img('file:///1.png')];
    expect(removeImageByUri(list, 'file:///nope.png')).toEqual(list);
  });

  test('removing the only image yields empty list', () => {
    expect(removeImageByUri([img('file:///1.png')], 'file:///1.png')).toEqual([]);
  });
});

describe('clearImages / countBySource —— 清空与统计', () => {
  test('clear returns empty list', () => {
    expect(clearImages()).toEqual([]);
  });

  test('countBySource counts only matching source', () => {
    const list = [img('file:///1.png', 'library'), img('file:///2.png', 'camera'), img('file:///3.png', 'library')];
    expect(countBySource(list, 'library')).toBe(2);
    expect(countBySource(list, 'camera')).toBe(1);
  });
});

describe('边界情况', () => {
  test('0 images: append nothing, remove nothing, count 0', () => {
    expect(appendImages([], [])).toEqual([]);
    expect(removeImageByUri([], 'file:///x')).toEqual([]);
    expect(countBySource([], 'camera')).toBe(0);
  });

  test('30 images at once (批量场景不丢帧数据)', () => {
    const batch = Array.from({ length: 30 }, (_, i) => img(`file:///batch-${i}.png`, 'library'));
    const next = appendImages([], batch);
    expect(next).toHaveLength(30);
  });

  test('append after 30 keeps both batches ordered (追加不覆盖)', () => {
    const batch1 = Array.from({ length: 30 }, (_, i) => img(`file:///b1-${i}.png`));
    const batch2 = Array.from({ length: 5 }, (_, i) => img(`file:///b2-${i}.png`));
    const next = appendImages(appendImages([], batch1), batch2);
    expect(next).toHaveLength(35);
    expect(next[0].uri).toBe('file:///b1-0.png');
    expect(next[34].uri).toBe('file:///b2-4.png');
  });

  test('图片路径异常：非法 URI 不入列', () => {
    const next = appendImages([], [img(''), img('   '), img('file:///ok.png')]);
    expect(next.map((i) => i.uri)).toEqual(['file:///ok.png']);
  });
});
