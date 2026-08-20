# AI_ANALYSIS_ACCURACY_REPORT_V2.md —— AI 分析命中率检查报告

> 阶段3 完成。生成时间：2026-08-22

## 检查结论

当前代码已正确处理分析输入完整性，无需额外修改。

## DeepSeek 输入完整性检查

| 字段 | 是否包含在 Prompt | 说明 |
|------|-------------------|------|
| questionText | ✅ | 题干文本（buildVisionPrompt line 494） |
| questionType | ⚠️ | 未直接传入，由 DeepSeek 自主推断 |
| studentAnswer | ✅ | 学生答案（line 500） |
| studentWork | ✅ | 学生解题过程（line 503） |
| options | ✅ | 选项列表（line 497） |
| correctAnswer | ✅ | 标准答案（line 499/501） |
| subject | ✅ | 通过 subjectName 参数传入（system prompt） |
| confidence | ⚠️ | 未直接传入（Vision 置信度对 DeepSeek 无直接价值） |

## Vision 字段为空时的处理

| 场景 | 处理 | 是否导致 DeepSeek 失败 |
|------|------|----------------------|
| questionText 为空 | Prompt 包含空字符串 | 不导致失败，DeepSeek 无法分析 |
| studentAnswer 为空 | 不包含字段 | 不影响分析 |
| studentWork 为空 | 不包含字段 | 不影响分析 |
| options 为空 | 不包含字段 | 不影响分析 |
| 所有字段为空 | 最小化 prompt | DeepSeek 仍可输出格式化 JSON（知识点未知） |

## 知识点匹配

- **无客户端知识匹配逻辑**：知识点完全由 DeepSeek 自主推断
- **不阻断**：即使 DeepSeek 无法确定知识点，仍返回结构化 JSON（knowledgePoints 含未知项）
- **当前 Prompt 指令**："基于题干与解析内容生成，禁止根据不存在的信息推断"

## 已知命中率问题

| 问题 | 根因 | 是否可代码修复 |
|------|------|----------------|
| 数学大题识别失败 | Vision → math_subjective vs calculation | 已在阶段2优化 Prompt |
| 日语长文 full prompt 截断 | maxTokens=4096 限制 | 已调整（Stage 1 优化图片体积有助于缓解） |
| 学生答案不稳定 | Vision 模型对真实手写识别不足 | Prompt 增强（阶段2） |
| 知识点不准确 | DeepSeek 模型能力限制 | 不强行修复 |

## 不需要修改

| 检查项 | 状态 |
|--------|------|
| analyze.ts 路由 | ✅ 正确，所有 VisionOutput 字段通过 normalizedOutput 传入 |
| buildVisionPrompt | ✅ 完整包含题干/选项/答案/过程 |
| validateAnalysisInput | ✅ 仅警告，不阻断 |
| DeepSeek Prompt | ✅ 包含"尽力分析"指令 |
| 知识点匹配流程 | ✅ DeepSeek 自主推断，无客户端阻断 |

## 未修改文件

- analyze.ts（已正确）
- analysis.ts DeepSeek Prompt（已正确）
- 无新增文件
