# AI_DATA_FLOW_AUDIT —— AI 数据结构组卷可用性审计

> 只读审查。对照后端 `server/src/vision/types.ts`（VisionOutput）与 `server/src/deepseek/analysis.ts`（AnalysisOutput）。
> 图例：✅ 可直接用于组卷　⚠️ 需要转换/提取　❌ 缺失

## 1. Vision（存于 wrong_questions.vision_result JSON）

| 组卷需求 | 字段 | 状态 | 说明 |
| --- | --- | --- | --- |
| 题干 | `questionText`（单题）/ `questions[].questionText`（多题） | ✅ | 直接可用；多题需逐题展开 |
| 选项 | `options: [{label, text}]` | ✅ | 选择题选项结构完整 |
| 公式 | `formulaText`（LaTeX 文本） | ⚠️ | 有 LaTeX 源文本；PDF 渲染需 KaTeX 转换或文本降级（架构 §6 已评估） |
| 题型 | `questionType`（grammar/choice/proof/calculation/material_analysis/map_analysis 等） | ✅ | 直接可用（选择/填空/解答区分） |
| 图片 | `image_records.file_path`（非 Vision 字段） | ✅ | 由 image_records 表提供；PDF 时 file_path → base64 |
| 答案（学生） | `studentAnswer` / `studentAnswers[]` | ✅ | 组卷一般不输出学生答案（仅参考） |
| 正确答案 | `correctAnswer` | ✅ | 用于答案区 |
| 视觉元素 | `visualElements: string[]` | ✅ | 图形提示（如 table/graph），可辅助排版 |

## 2. Analysis（存于 wrong_questions.analysis_result JSON + 独立列）

| 组卷需求 | 字段 | 状态 | 说明 |
| --- | --- | --- | --- |
| 正确答案 | `correctAnswer` | ✅ | AnalysisOutput.correctAnswer（重新推导版）；另有 correct_answer 列 |
| 解法 | `solution`（分步骤）+ `analysis`（详细解析） | ✅ | 答案区/解析区素材 |
| 知识点 | `knowledgePoints[]` + `structuredKnowledgePoints[{name, category, confidence}]` | ✅ | 独立列 knowledge_points 亦存；组卷知识点筛选主用 |
| 难度 | `difficulty`（0-1） | ✅ | 独立列 difficulty |
| 错因类型 | `errorType` | ❌ | **classifyErrorPattern 产出的 ErrorPatternType 未接入 analyze 响应、未持久化**；analysis_result 中无此字段。按错因筛选需组卷时重算（用 analysis_result 的 errorPatterns/structuredKnowledgePoints 信号调 classifyErrorPattern） |
| 错误原因文本 | `errorReason` | ✅ | 独立列 error_reason（辅助展示） |
| 避免方法 | `avoidMethod` | ✅ | 可选输出到试卷（解析区） |
| 推荐方向 | `nextTraining` | — | 训练向字段，组卷不使用 |

## 3. 汇总判定

| 组卷能力 | 判定 |
| --- | --- |
| 题干/选项/题型/图片 | ✅ 充足（Vision） |
| 公式 | ⚠️ 有 LaTeX 源，PDF 需转换（KaTeX 或降级） |
| 答案/解法/解析 | ✅ 充足（Analysis + 列） |
| 知识点/难度筛选 | ✅ 充足（列 + JSON） |
| 按错因（errorType）筛选 | ❌ 缺持久化 → 需组卷时重算或后续补列（可选增强，非阻塞） |

## 4. 结论（与架构报告一致性）

架构报告 §1.2 的评估**与实际代码一致**：AI 能力基本足够组卷，唯一缺口为 errorType 持久化（非阻塞、可选增强）。另确认一个补充事实：公式源为 `formulaText`（LaTeX 文本），PDF 阶段需转换——架构 §6 已覆盖。

---

*审计结束（只读）。*
