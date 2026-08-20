# DATABASE_PHASE9_CHECK —— 组卷开发前数据库审计

> 只读检查。未修改数据库/代码/迁移。

## 1. 当前数据库版本与表

- **DB_VERSION = 5**（`src/core/version.ts`，Phase 7.3 后未变）
- 迁移链：001 建表 → 002 vision_result 列 → 003 favorite 列 → 004 knowledge_profile 表 → 005 training_attempts 表

| 表 | 来源 | 组卷作用 |
| --- | --- | --- |
| `subjects` | 001 | 科目外键 |
| `wrong_questions` | 001+002+003 | **核心数据源** |
| `image_records` | 001 | 图片题素材 |
| `app_settings` | 001 | KV |
| `knowledge_profile` | 004 | 知识点辅助筛选 |
| `training_attempts` | 005 | 停用（保留不动） |

## 2. wrong_questions 完整字段（组卷视角）

| 列 | 类型 | 组卷用途 |
| --- | --- | --- |
| id | TEXT PK | 错题主键 |
| subject_id | TEXT | 科目筛选 |
| title | TEXT | 备选标题 |
| status | TEXT | 处理状态（completed 才算可组卷） |
| vision_status / vision_provider / vision_model / extracted_text / ocr_confidence | 标量 | 识别状态/OCR 文本 |
| **vision_result** | **TEXT(JSON)** | **题干/选项/题型/公式/答案源** |
| analysis_status / analysis_provider / analysis_model | 标量 | 分析状态 |
| **analysis_result** | **TEXT(JSON)** | **知识点/解法/答案/解析源** |
| **knowledge_points** | **TEXT(JSON 数组)** | **知识点筛选** |
| error_reason | TEXT | 错因文本 |
| **difficulty** | REAL 0-1 | **难度筛选** |
| user_answer / correct_answer | TEXT | 答案（correct_answer 为答案区素材） |
| analysis | TEXT | 解析（旧格式） |
| chapter | TEXT | 章节 |
| favorite | INTEGER | 收藏优先 |
| created_at / updated_at | TEXT | 时间排序/筛选 |

## 3. 八个重点问题

| # | 问题 | 答案（实际位置） |
| --- | --- | --- |
| 1 | **错题题干在哪里？** | `wrong_questions.vision_result` JSON 内 `.questionText`（单题）或 `.questions[].questionText`（多题）；**非独立列**。旧数据（Phase 4.2 前）回退 `title` / `extracted_text` |
| 2 | **选项在哪里？** | `vision_result` JSON 内 `.options: [{label, text}]`（选择题）；无选项则空数组 |
| 3 | **图片路径在哪里？** | `image_records.file_path`（相对路径，配合 `Paths.document.uri` 转绝对 URI；可 base64） |
| 4 | **答案在哪里？** | 三处：`correct_answer` 独立列；`vision_result.correctAnswer`；`analysis_result.correctAnswer`（重新推导版，优先） |
| 5 | **知识点在哪里？** | 两处：`knowledge_points` 列（JSON 数组字符串）；`analysis_result.structuredKnowledgePoints[{name, category, confidence}]`（更丰富，优先） |
| 6 | **难度在哪里？** | `difficulty` 独立列（REAL 0-1） |
| 7 | **哪些字段是 JSON？** | `vision_result`（对象 JSON）、`analysis_result`（对象 JSON）、`knowledge_points`（JSON 数组字符串）；其余为标量列。**未来 papers.config / paper_questions.snapshot 亦为 JSON** |
| 8 | **哪些字段缺失？** | ① `papers` / `paper_questions` 表（组卷存储层，迁移 006 待建）；② `errorType` 独立列（错因分类未持久化，按错因筛选需重算）；③ `questionType` 独立列（当前嵌套在 vision_result，SQL 无法直接筛选） |

## 4. 是否可以支持组卷

**数据层面：✅ 可支持**（题干/选项/图片/答案/知识点/难度全部已有，JSON 嵌套可通过解析提取）。

**结构层面：⚠️ 缺两处**：
1. `papers` / `paper_questions` 表（保存与快照）——必须新增
2. 独立筛选列（questionType/errorType）——非必须：题型可从 vision_result 解析后内存过滤（题量小，可行）；errorType 按错因筛选为可选增强

**结论**：组卷只需「迁移 006 两张表」+「素材解析（JSON 提取）」，不需要改 wrong_questions 结构。

---

*审计结束（只读）。*
