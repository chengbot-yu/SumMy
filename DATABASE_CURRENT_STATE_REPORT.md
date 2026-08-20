# DATABASE_CURRENT_STATE_REPORT —— 数据库现状（Phase 9 预实现审计）

> 只读审查，未修改任何数据库/迁移/代码。

## 1. 当前所有表（DB_VERSION = 5）

| 表 | 迁移 | 用途 | 与组卷关系 |
| --- | --- | --- | --- |
| `subjects` | 001 | 六科配置（chinese/math/foreign/politics/history/geography） | ✓ 试卷科目外键 |
| `wrong_questions` | 001 + 002/003 增列 | 错题主表（含 Vision/AI 结果 JSON） | ✓ 组卷核心数据源 |
| `image_records` | 001 | 错题图片（question_id 外键 + file_path） | ✓ 图片题素材 |
| `app_settings` | 001 | KV 配置 | — |
| `knowledge_profile` | 004 | 知识点画像（subject_id + knowledge_point 聚合） | △ 组卷知识点筛选辅助 |
| `training_attempts` | 005 | 训练作答记录（产品调整后停用） | — 保留不动 |

## 2. wrong_questions 字段（实际名称 vs 组卷需求）

| 组卷需求 | 实际字段 | 类型 | 状态 |
| --- | --- | --- | --- |
| 题干 questionText | **vision_result**（JSON 内 `.questionText` / `.questions[].questionText`） | TEXT(JSON) | ✅ 有（嵌套在 JSON，非独立列） |
| 科目 subject | **subject_id** | TEXT | ✅ 独立列 |
| 题型 questionType | **vision_result**（JSON 内 `.questionType`） | TEXT(JSON) | ✅ 有（嵌套） |
| 学生答案 studentAnswer | **vision_result**（JSON 内 `.studentAnswer`）+ **user_answer** | TEXT | ✅ 双处 |
| 正确答案 correctAnswer | **correct_answer**（列）+ vision_result 内 `.correctAnswer` | TEXT | ✅ 独立列 + JSON |
| vision_result | **vision_result**（迁移 002 新增列） | TEXT(JSON) | ✅ 独立列 |
| analysis_result | **analysis_result** | TEXT(JSON) | ✅ 独立列 |
| knowledge_points | **knowledge_points**（JSON 数组字符串）+ analysis_result 内 `.structuredKnowledgePoints` | TEXT(JSON) | ✅ 独立列 + JSON |
| difficulty | **difficulty**（REAL 0-1） | REAL | ✅ 独立列 |
| 错因 error_reason | **error_reason**（文本） | TEXT | ✅ 独立列（文本）；errorType 分类未持久化 |
| 图片 | **image_records.file_path**（question_id 关联） | TEXT | ✅ 独立表 |

**重点确认（架构报告 §1.1 一致性）**：`wrong_questions` 确实包含 questionText/subject/questionType/studentAnswer/correctAnswer/vision_result/analysis_result/knowledge_points/difficulty —— ✅ **一致**。但注意：questionText/questionType 等**不是独立列，而是 vision_result JSON 的嵌套字段**，组卷时需 `JSON.parse(vision_result)` 提取（或从 analysis_result 提取）。架构报告 §5 所述"素材抽取"即此过程，一致。

## 3. 缺失字段（组卷角度）

| 缺口 | 说明 | 影响 |
| --- | --- | --- |
| `errorType` 独立列 | 错因分类（MISCONCEPTION 等）未持久化；仅在服务端 classifyErrorPattern 运行期存在 | 按错因筛选不可直接 SQL；需组卷时从 analysis_result 重算或后续补列 |
| 无 `papers` / `paper_questions` 表 | 试卷存储层不存在（架构报告 §4 已设计） | 组卷/保存/PDF 输出前必须新增（迁移 006） |

## 4. 是否真的只需要 papers/paper_questions

**是**。组卷核心链路：抽取（wrong_questions + image_records 已足够）→ 生成（内存对象）→ 保存（需 papers + paper_questions）→ PDF（本地文件，无需表）。

- `papers`：试卷元数据（标题/科目/组卷参数/状态）
- `paper_questions`：题目快照（题号/素材 JSON/来源错题 id）

**不需要**：新增错题字段（现有 JSON 足够）、新增图片表（复用 image_records）、训练/答题表（禁止，且已存在 training_attempts 但停用）。

## 5. 风险提示

1. **JSON 嵌套提取**：题干/选项/题型来自 vision_result JSON——旧数据可能无 vision_result（Phase 4.2 前）或无完整字段，组卷需容错（缺素材的错题跳过或标记）
2. **多题模式**：一张图多题时 questionText 为空、题干在 `questions[]`——组卷素材抽取需区分单题/多题结构
3. **快照必要性**：paper_questions 必须存素材快照（防错题被删除/修改后试卷失效）——架构报告 §3 已强调，一致
4. `DB_VERSION` 当前 5，迁移 006 后需升至 6

---

*报告结束（只读）。*
