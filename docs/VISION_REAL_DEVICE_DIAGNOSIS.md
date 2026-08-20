# VISION_REAL_DEVICE_DIAGNOSIS.md

> 阶段1：确认问题来源（图片完整性排除 + Vision 理解层定位）

## 图片完整性检查

### 检查结论

| 检查项 | 结果 | 说明 |
| --- | --- | --- |
| 客户端发送 | ✅ 完整 | `imageFile.base64Sync()` 读取完整文件 |
| Express 接收 | ✅ 完整 | `imageBase64` 长度与客户端一致（debug 日志确认） |
| Qwen 收到 | ✅ 完整 | `data:${mimeType};base64,${imageBase64}` 直传，无截断 |
| 图片质量损失 | ✅ 无 | 管线无压缩/缩放（quality=1 + 纯拷贝 + base64Sync + 直传） |

### 判定：问题进入 Vision 理解层

图片从手机到 Qwen API **全程无质量损失**，debug 日志确认 Qwen 收到的 content 与客户端发送一致。失败原因不在传输链路。

## Vision 理解层问题分析

### Qwen3-VL 是否正确理解题目

| 场景 | 程序化图片 | 真实设备 |
| --- | --- | --- |
| 数学选择题 | ✅ 正确识别 | ✅ 正确识别 |
| 日语选择题 | ✅ 正确识别 | ⚠️ 题干理解正确，但 full prompt 截断 → 答案区缺失字段 |
| 数学大题 | ✅ 完整推导 | ⚠️ 推导完整但 questionType=math_subjective vs expected calculation |
| 多题图片 | ⚠️ 部分识别 | ⚠️ 同上（模型倾向于单题输出） |

### Prompt 引导是否不足

| Prompt | 状态 | 问题 |
| --- | --- | --- |
| VISION_PROMPT（full） | ⚠️ | 日语长文场景 5010 字符被截断 → fallback 到 simple prompt → 输出缺字段 |
| SIMPLE_VISION_PROMPT | ⚠️ | 输出不含 confidence/answerSource 等字段（已通过 sanitize 默认 0 修复） |
| Prompt 规则覆盖 | ✅ | CHOICE MARKING RULES / STUDENT ANSWER DETECTION RULES 已添加 |

### JSON Schema 是否限制模型

| 问题 | 状态 | 说明 |
| --- | --- | --- |
| confidence=undefined | ✅ 已修复 | sanitizeVisionConfidence 默认设为 0 |
| Markdown 包裹 | ✅ 已修复 | extractJsonFromText 截取 { } |
| 截断输出 | ⚠️ 未修复 | 日语长文 full prompt 5010 字符后截断（maxTokens=4096 仍可能不足） |

### 后处理是否丢字段

| 后处理 | 状态 | 说明 |
| --- | --- | --- |
| studentWork→studentAnswer 提取 | ✅ 已实现 | extractFinalAnswerFromWork 已添加，真实设备提取率待验证 |
| 单题 studentAnswers 同步 | ✅ 已实现 | 模型直接输出单条数组时同步到顶层 |
| answerSource=none | ✅ 已生效 | 无作答场景正确标记 |
| normalize 空壳保护 | ✅ 无回归 | 多题/无效题干保护保持正常 |

## 失败原因总结

| 根因 | 类别 | 优先级 |
| --- | --- | --- |
| Full prompt 日语长文截断 | 模型输出限制 | P1 |
| math_subjective vs calculation 分歧 | 模型理解（主观题识别倾向） | P1 |
| 学生答案识别不稳定（真实手写） | 模型理解 + Prompt | P1 |
| confidence undefined | ✅ 已修复 | — |
| 多题识别不完整 | 模型理解 | P2 |

## 排除确认

- ❌ ~~图片模糊~~ — 用户实机确认清晰
- ❌ ~~上传损坏~~ — pipeline 无质量损失
- ❌ ~~压缩导致~~ — 无压缩逻辑
- ✅ **Vision 理解层** — Qwen3-VL 对复杂真实场景理解不足 + Prompt 引导有限

---

*诊断报告结束。未修改图片处理代码。*
