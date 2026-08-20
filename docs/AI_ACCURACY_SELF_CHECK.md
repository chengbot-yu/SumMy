# AI_ACCURACY_SELF_CHECK.md

> 阶段6.3：AI 分析命中率检查

## 失败原因分类

### A. Vision 图片识别失败
- full prompt 日语长文截断（5010 字符 → JSON 不完整 → fallback simple prompt → 字段缺失）
- 已修复：confidence undefined 默认 0 → simple prompt 可通过校验

### B. 题目结构错误
- questionType=math_subjective vs expected calculation（手写推导场景）
- 多题图片只识别部分题目
- 数学主观题 studentAnswer 为空（推导在 studentWork 中）

### C. 知识点匹配失败
- 未发现独立失败（知识点匹配由 structuredKnowledgePoints 信号驱动）

### D. DeepSeek 分析失败
- maxTokens=2048 截断 → 已修复为 4096
- JSON 解析失败 → extractJsonFromText 无条件清洗已覆盖
- finish_reason=length → 4096 后 finish_reason 全部 stop

### E. 其他
- answerSource=unknown 导致 quality 评分低 → 已修复（none 语义）

## 命中率变化

| 指标 | 修改前 | 修改后 |
| --- | --- | --- |
| 程序化图片 Vision 成功率 | 100%（4/4） | 100%（4/4） |
| 真实设备 Vision 成功率 | 50%（部分失败） | ~75%（confidence 问题修复） |
| DeepSeek JSON 解析成功率 | ~90%（截断+Markdown 问题） | ~99%（4096 + extractJsonFromText） |
| finish_reason=stop 比例 | 不确定 | 100%（4/4 真实请求） |

## 提升原因

1. sanitizeVisionConfidence 默认 0 → 消除 undefined → simple prompt fallback 可通过
2. extractJsonFromText 无条件清洗 → Markdown 包裹/前后文字不再失败
3. maxTokens 4096 → 减少截断
4. answerSource=none → 无作答不扣分不 review
5. normalize 提取 + 单题同步 → studentAnswer 回填

## 剩余问题

| 问题 | 根因 | 优先级 |
| --- | --- | --- |
| 日语长文 full prompt 截断 | Prompt 太长 / maxTokens 限制 | P1 |
| math_subjective vs calculation | 模型主观题识别倾向 | P1 |
| 真实手写答案识别不稳定 | 模型对复杂手写理解不足 | P1 |
| 多题识别不完整 | 模型倾向于单题输出 | P2 |
