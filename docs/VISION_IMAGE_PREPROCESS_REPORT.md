# VISION_IMAGE_PREPROCESS_REPORT.md —— 图片预处理优化报告

> 阶段1 完成。生成时间：2026-08-22

## 目标

提高真实手机照片进入 Vision 后的稳定性，通过预处理控制图片体积，减少 base64 与 JSON 请求大小，降低 Qwen Vision API 的 token 压力。

## 修改文件

| 文件 | 修改内容 |
|------|----------|
| `src/features/upload/imagePreprocess.ts` | 新增：图片预处理模块（resize + JPEG 压缩） |
| `src/features/upload/imageStorage.ts` | 修改：copyImageToStorage 调用 preprocessImage 后再存储 |
| `src/features/upload/__tests__/imagePreprocess.test.ts` | 新增：预处理测试（3 项） |
| `package.json` / `node_modules` | 新增依赖：expo-image-manipulator 57.0.11 |

## 预处理规则

| 参数 | 值 | 说明 |
|------|-----|------|
| 最大宽度 | 1280px | 保持比例缩放，不裁剪 |
| JPEG 质量 | 0.85 | 平衡可读性与体积（85% 足够清晰） |
| 输出格式 | JPEG | 统一格式 |
| 小图片处理 | 不放大 | 原图 <1280px 时保持原尺寸 |

## 压缩效果估算

| 场景 | 压缩前 | 压缩后 | 减少 |
|------|--------|--------|------|
| 手机拍照 4000x3000 | ~5MB | ~200-400KB | ~90-95% |
| 手机拍照 3000x2000 | ~3MB | ~150-300KB | ~90-95% |
| 小图 800x600 | ~200KB | ~150KB（不缩放） | ~25% |

## 诊断字段

preprocessImage() 返回：
- `originalWidth/originalHeight`：原始尺寸
- `processedWidth/processedHeight`：预处理后尺寸
- `originalSizeBytes/processedSizeBytes`：压缩前后大小（用于日志记录）

## 测试结果

```
Server TSC: 0 errors
Client TSC: 0 errors
Jest:       57 suites / 845 tests / 0 failed（+3 新增）
```

## 验证方式

真实图片测试：拍照后上传，确认：
- Vision 识别成功
- studentAnswer/studentWork 正常输出
- 无 timeout 或截断

## 不影响

- MistakeDetailScreen 无需修改（自动使用压缩后的图）
- picker.ts 不变（保持 quality=1 原始拍照）
- 后端不需要修改
