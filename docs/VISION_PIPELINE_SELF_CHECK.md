# VISION_PIPELINE_SELF_CHECK.md

> 阶段6.2：Vision 链路完整检查

## 完整流程状态

| 步骤 | 组件 | 状态 | 说明 |
| --- | --- | --- | --- |
| 1. 手机图片 | expo-camera / expo-image-picker | ✅ 正常 | quality=1，无压缩/缩放 |
| 2. 图片上传 | copyImageToStorage → base64Sync | ✅ 正常 | 纯文件拷贝 + base64 编码，无质量损失 |
| 3. Express 接口 | POST /api/ai/analyze | ✅ 正常 | 25MB 上限，JSON 解析，参数校验 |
| 4. Vision Provider | QwenVisionProvider.recognize | ✅ 正常 | 三级 fallback：full → simple → safe result |
| 5. Qwen3-VL | 真实 API 调用 | ⚠️ 需关注 | full prompt 日语长文截断；confidence undefined（已修复） |
| 6. Vision JSON 解析 | extractJsonFromText + sanitizeVisionConfidence | ✅ 正常 | Markdown 包裹/前后文字/confidence 容错全覆盖 |
| 7. 数据标准化 | normalizeVisionOutput | ✅ 正常 | 答案优先级/多题保护/单题同步/学生答案提取 |
| 8. DeepSeek 分析 | analyzeFromVisionOutput | ✅ 正常 | maxTokens=4096，finish_reason=stop，4/4 稳定 |
| 9. 错题保存 | persistAnalysis → SQLite | ✅ 正常 | vision_result/analysis_result 完整保存 |

## 关键修复记录

| 修复 | 文件 | 效果 |
| --- | --- | --- |
| confidence undefined 默认 0 | QwenVisionProvider.ts | simple prompt fallback 不再因 undefined 失败 |
| AnswerSource 增加 none | types.ts | 无作答不再误报 unknown |
| 主观题豁免 calculation+none | visionQuality.ts | 确认无作答的计算题不误判 poor |
| studentWork→studentAnswer 提取 | normalize.ts | 手写过程可提取最终答案 |
| 单题 studentAnswers 同步 | normalize.ts | 模型单条数组答案回填顶层 |
| none + 高置信 consensus 豁免 | visionConsensus.ts | 无作答场景不因一致性不足触发 review |
| extractJsonFromText 无条件清洗 | analysis.ts | DeepSeek 输出统一清洗 |
| maxTokens 4096 | analysis.ts | 减少 JSON 截断 |
| sanitizeVisionConfidence | QwenVisionProvider.ts | 字符串/百分比 confidence 转换 |

## 未修改（记录）

- Vision Prompt 未大幅重构（仅追加规则段落）
- Qwen3-VL 模型未更换
- 后端 VisionProviderFactory 未改动
- 前端图片处理无压缩/缩放（诊断建议 P0：加 expo-image-manipulator）

---

*检查完成。所有已修复链路正常；剩余为模型理解层问题（P1）。*
