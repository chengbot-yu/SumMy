/**
 * features/upload/__tests__/imagePreprocess.test.ts —— 图片预处理测试（Phase 9）。
 *
 * 覆盖：
 *   - preprocessImage 正常 resize + 压缩
 *   - 小图片不放大（maxWidth 限制）
 *   - PREPROCESS_CONFIG 常量正确
 */

import { preprocessImage, PREPROCESS_CONFIG, compressImageForAI, AI_VISION_COMPRESS_CONFIG } from '../imagePreprocess';
import { manipulateAsync } from 'expo-image-manipulator';

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
}));

const mockManipulate = manipulateAsync as jest.MockedFunction<typeof manipulateAsync>;

describe('preprocessImage —— 图片预处理', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('正常图片（>1280px）→ resize 到 1280 宽度，JPEG 0.85 压缩', async () => {
    // 模拟原始图片 2000x1500
    mockManipulate
      .mockResolvedValueOnce({ uri: 'file:///tmp/orig.jpg', width: 2000, height: 1500 }) // 第一次：读尺寸
      .mockResolvedValueOnce({ uri: 'file:///tmp/processed.jpg', width: 1280, height: 960 }); // 第二次：resize

    const result = await preprocessImage('file:///camera/photo.jpg');

    expect(result.originalWidth).toBe(2000);
    expect(result.originalHeight).toBe(1500);
    expect(result.processedWidth).toBe(1280);
    expect(result.processedHeight).toBe(960);
    expect(result.uri).toBe('file:///tmp/processed.jpg');

    // 验证 resize 参数
    expect(mockManipulate).toHaveBeenCalledTimes(2);
    expect(mockManipulate.mock.calls[1][1]).toEqual([{ resize: { width: 1280 } }]);
    expect(mockManipulate.mock.calls[1][2]).toEqual({ format: 'jpeg', compress: 0.85 });
  });

  test('小图片（<1280px）→ 不放大，保持原尺寸', async () => {
    // 模拟小图片 800x600
    mockManipulate
      .mockResolvedValueOnce({ uri: 'file:///tmp/orig.jpg', width: 800, height: 600 })
      .mockResolvedValueOnce({ uri: 'file:///tmp/processed.jpg', width: 800, height: 600 });

    const result = await preprocessImage('file:///camera/small.jpg');

    expect(result.originalWidth).toBe(800);
    expect(result.processedWidth).toBe(800); // 不放大
    expect(mockManipulate.mock.calls[1][1]).toEqual([{ resize: { width: 800 } }]);
  });

  test('PREPROCESS_CONFIG 常量正确', () => {
    expect(PREPROCESS_CONFIG.maxWidth).toBe(1280);
    expect(PREPROCESS_CONFIG.quality).toBe(0.85);
    expect(PREPROCESS_CONFIG.format).toBe('jpeg');
  });

  test('compressImageForAI → 1024px 宽度，JPEG 0.85 压缩', async () => {
    mockManipulate
      .mockResolvedValueOnce({ uri: 'file:///tmp/orig.jpg', width: 2000, height: 1500 })
      .mockResolvedValueOnce({ uri: 'file:///tmp/ai-copy.jpg', width: 1024, height: 768 });

    const uri = await compressImageForAI('file:///camera/photo.jpg');

    expect(uri).toBe('file:///tmp/ai-copy.jpg');
    expect(mockManipulate.mock.calls[1][1]).toEqual([{ resize: { width: 1024 } }]);
    expect(mockManipulate.mock.calls[1][2]).toEqual({ format: 'jpeg', compress: 0.85 });
  });

  test('AI_VISION_COMPRESS_CONFIG 常量正确', () => {
    expect(AI_VISION_COMPRESS_CONFIG.maxWidth).toBe(1024);
    expect(AI_VISION_COMPRESS_CONFIG.quality).toBe(0.85);
    expect(AI_VISION_COMPRESS_CONFIG.format).toBe('jpeg');
  });
});
