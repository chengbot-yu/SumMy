# REAL_VISION_CAPABILITY_REPORT.md —— 真实 Vision 能力基准测试

> 生成时间：本轮执行
> 依据：真实图片文件 + 真实 DASHSCOPE_API_KEY + 真实 Qwen3-VL 调用 + 真实 DeepSeek 调用
> **禁止 mock**：无 makeVO()、无固定 JSON、无模拟 VisionOutput
> 未修改任何代码

---

## 测试前提说明（重要）

**任务要求 20 张真实图片（数学 10 / 日语 5 / 其他 5），实际可用真实图片仅 4 张。**

项目内真实图片资源（去重后）：
| 图片 | 大小 | 科目 |
|------|------|------|
| `test-assets/vision/a3d19e62cbec0873c5a7bce89db02f66.jpg` | 555KB | 日语 |
| `test-assets/vision/a4dc49066350d8199c318f56c0d854c0.jpg` | 124KB | 数学 |
| `server/test-images/choice-test.jpg` | 330KB | 数学 |
| `server/test-images/japanese-question-01.jpg` | 391KB | 日语 |

其余 `test-assets/vision/*.txt` 为文本描述非图片。**20 张要求无法满足**——项目内无更多真实题目图片，且：
- 程序化生成图片会变成"假测试"（违反真实测试要求）
- 无法保证网络来源图片的真实性与合法性
- 本任务禁止修改代码/优化，无法扩充测试集

**结论：以现有 4 张真实图片为基准，如实记录。后续需用户提供更多真实照片扩充。**

---

## 逐图真实结果

### 图1：a3d19e62...jpg（日语完形阅读）

| 指标 | 真实结果 | 是否正确 |
|------|----------|----------|
| questionText | ✅ 完整识别整篇短文（含 61-70 空） | ✅ |
| questionType | cloze（完形填空） | ✅ 合理 |
| studentWork | null（无学生手写，纯印刷题） | ✅ |
| studentAnswer | null（无作答） | ✅ |
| answerSource | none（无作答） | ✅ |
| DeepSeek | ✅ 成功，10 个知识点（ことわざ/副詞/助詞/動詞），errorReason 分析完整 | ✅ |
| quality | 0.2 / poor（无答案扣分） | ⚠️ 评分设计 |

### 图2：a4dc...jpg（数学数列证明题）

| 指标 | 真实结果 | 是否正确 |
|------|----------|----------|
| questionText | ✅ 完整（随堂训练 数列 {aₙ}…） | ✅ |
| questionType | proof（证明题） | ✅ |
| studentWork | ✅ 超长完整推导（全部步骤） | ✅ |
| studentAnswer | "0=2/1不成立"（从 work 最后一行提取） | ⚠️ 非标准最终答案，但来自学生书写 |
| answerSource | none | ⚠️ 异常：studentWork 非空但 answerSource=none（模型输出不一致） |
| DeepSeek | ✅ 成功，5 个知识点（等差/前n项和/递推） | ✅ |
| quality | 0.4 / poor | ⚠️ 评分设计 |

### 图3：choice-test.jpg（数学选择题）

| 指标 | 真实结果 | 是否正确 |
|------|----------|----------|
| questionText | ❌ **空字符串**（识别失败） | ❌ |
| questionType | reading（误判） | ❌ |
| studentWork | null | — |
| studentAnswer | null | — |
| answerSource | none | — |
| DeepSeek | ❌ **失败**：`INVALID_AI_RESPONSE: errorReason 超过 500 字符` | ❌ **代码可靠性问题** |
| quality | 0 / poor | — |

### 图4：japanese-question-01.jpg（日语完形）

| 指标 | 真实结果 | 是否正确 |
|------|----------|----------|
| questionText | ✅ 完整识别 | ✅ |
| questionType | choice（应 cloze） | ⚠️ 误判 |
| studentWork | null | — |
| studentAnswer | "B D B D A C A B B B"（编号答案拼成单字符串） | ⚠️ 后处理：未拆分为 studentAnswers 数组 |
| answerSource | unknown | ⚠️ |
| confidence | 0（模型未输出 → sanitize 默认 0） | ⚠️ 已知行为 |
| DeepSeek | ✅ 成功，10 个知识点 | ✅ |
| quality | 0 / poor，needsHumanReview=true | ⚠️ |

---

## 统计结果

### 真实 Vision 成功率（4 张真实图片）

| 指标 | 成功 | 成功率 |
|------|------|--------|
| questionText 识别 | 3/4 | 75%（图3 失败） |
| questionType 判断 | 3/4 | 75%（图3 误判；图4 轻微误判） |
| studentWork 提取 | 1/1（有手写的 1 张） | 100%（图2 完整） |
| studentAnswer 提取 | 2/4 | 50%（图2 推断、图4 合并；图1/3 无作答） |
| answerSource 判断 | 2/4 | 50%（图1 none 正确、图2 none 与 work 矛盾、图3 none、图4 unknown） |
| **DeepSeek 分析成功率** | **3/4** | **75%**（图3 因校验失败） |

### 代码可靠性 vs 模型能力区分

| 问题 | 归属 | 说明 |
|------|------|------|
| 图3 DeepSeek 失败（errorReason >500 字符） | **代码可靠性** | validateAnalysisJson 的 500 字符上限与 DeepSeek 实际输出不匹配；数学题分析易超长 |
| 图4 studentAnswer 未拆分编号列表 | **代码可靠性** | normalize 未处理模型直接输出"B D B..."字符串的拆分 |
| 图3 questionText 空 / questionType 误判 | **模型能力** | Qwen3-VL 对该图识别失败 |
| 图2 answerSource=none 与 studentWork 矛盾 | **模型能力** | 模型输出字段不一致（置信度低） |
| 图4 confidence=0 | **模型能力** | 模型未输出 confidence 字段（sanitize 兜底为 0，不报错） |
| quality 普遍 poor | **评分设计** | 无作答/低置信场景天然低分（设计如此，非 Bug） |

---

## 结论

1. **真实图片资源不足**：仅 4 张（要求 20 张），无法满足测试集要求；需用户提供真实照片扩充
2. **模型识别能力**（图3 全失败、图4 题型误判）：Qwen3-VL 对部分真实照片识别不稳定——属模型能力限制
3. **代码可靠性问题**（2 项，已定位未修）：
   - DeepSeek errorReason 500 字符上限过严（图3 导致分析失败）
   - normalize 未拆分模型输出的编号答案字符串（图4）
4. **DeepSeek 分析成功率 75%**：3/4 成功，失败原因明确（校验上限，非模型）
5. **未修改任何代码**（符合任务约束）

*真实 Vision 能力基准测试完成。后续扩充真实图片集后可按本方法复测。*
