# PHASE9_ARCHITECTURE_REVIEW —— AI 组卷 + A4 打印架构审查

> 产品定位：AI错题整理 + AI自动组卷 + A4打印试卷生成工具
> 本报告为**纯架构分析**，不写代码、不改代码、不增加学习平台功能。

---

## 1. 当前能力评估

### 1.1 数据库结构（现状）

| 表 | 用途 | 组卷可用性 |
| --- | --- | --- |
| `subjects` | 六科配置 | ✓ |
| `wrong_questions` | 错题主表：subject_id / title / difficulty / knowledge_points(JSON) / error_reason / user_answer / correct_answer / analysis / vision_result(JSON) / analysis_result(JSON) / favorite | ✓ 核心数据源 |
| `image_records` | 错题图片（question_id 关联 + file_path） | ✓ 图片题素材 |
| `app_settings` | KV 配置 | — |
| `knowledge_profile` | 知识点画像（内部） | △ 组卷知识点筛选辅助 |
| `training_attempts` | 训练作答记录（产品调整后不再使用） | — 保留不动 |

**结论**：`wrong_questions` 已具备组卷所需的全部数据载体（题干/选项/图片/公式/知识点/难度/答案/解法均以 JSON 列或独立列保存）。**缺少的是"试卷"存储层（papers / paper_questions）与筛选查询能力**。

### 1.2 现有 AI 能力（组卷素材供给）

| 字段 | 来源 | 组卷用途 | 结论 |
| --- | --- | --- | --- |
| questionText / questions[] | VisionOutput（存于 vision_result） | 题干 | ✓ 充足 |
| options | VisionOutput | 选择题选项 | ✓ 充足 |
| formulaText（LaTeX） | VisionOutput | 数学公式（PDF 渲染需转换） | ✓ 有源文本 |
| visualElements | VisionOutput | 图形元素提示 | ✓ |
| 错题图片 | image_records | 图片题 | ✓ 充足 |
| knowledgePoints / structuredKnowledgePoints(name, category, confidence) | AnalysisOutput（存于 analysis_result + knowledge_points 列） | 知识点筛选 | ✓ 充足 |
| difficulty | AnalysisOutput（独立列） | 难度筛选 | ✓ 充足 |
| correctAnswer / solution / analysis | AnalysisOutput + correct_answer 列 | 答案区/解析 | ✓ 充足 |
| errorReason / errorType | errorReason 独立列；errorType 由 classifyErrorPattern 生成 | 按错因筛选 | △ errorType 未持久化（在 analysis_result JSON 中无；分类在服务端独立运行未入 analyze 响应） |
| questionType | VisionOutput.questionType | 题型筛选（选择/填空/解答） | ✓ 存于 vision_result |

**结论**：AI 能力**基本足够支持组卷**。唯一缺口：`errorType`（错因）未持久化到独立列——若组卷要"按错因筛选"，需在组卷时重新调用 `classifyErrorPattern`（用 analysis_result 信号）或将 errorType 补存。可选增强，非阻塞。

## 2. 缺失模块

| 模块 | 说明 | 优先级 |
| --- | --- | --- |
| **papers / paper_questions 存储** | 新增最小数据库结构（见 §4） | P0 |
| **组卷查询能力** | WrongQuestionRepository 仅有 listBySubject；需按 科目+难度区间+知识点+题型 筛选 | P0 |
| **组卷引擎** | 抽取候选错题 → 快照 → 题号排序 → 生成试卷对象 | P0 |
| **A4 PDF 生成** | 新增 expo-print（见 §6） | P0 |
| **试卷管理 UI** | 创建参数页 / 试卷列表 / 试卷详情（含打印） | P1 |
| **错题多选筛选 UI** | 科目/难度/知识点筛选 + 多选 + 批量加入试卷 | P1 |
| **答题记录** | 打印后简单记录（不扩展训练闭环） | P2 |

## 3. 数据流设计

```
组卷参数（科目 / 题量 / 难度区间 / 知识点 / 题型）
   ↓
WrongQuestionRepository.groupCandidates(subject, difficulty?, kps?, type?)
   ↓ 候选错题（含 vision_result / analysis_result / image_records）
组卷引擎 buildPaper
   ├─ 素材抽取：题干/选项/公式/图片(base64)/答案/解法（每题快照）
   ├─ 排序与题号（按难度/知识点分组，题号连续）
   ├─ DeepSeek 辅助（可选）：试卷标题 / 导语 / 答案区排版文案
   └─ 试卷对象（Paper + PaperQuestion[]）
   ↓
PaperRepository 保存（papers + paper_questions，快照防错题后续修改影响试卷）
   ↓
PDF 渲染（HTML 模板 → expo-print → A4 PDF 文件，保存到本地）
   ↓
打印 / 分享 / 试卷管理
```

**要点**：
- **快照优先**：paper_questions 存题目素材 JSON 快照（含图片 base64 或引用），试卷打印不依赖错题当前状态
- **真实题目**：试卷题目来自真实错题（非 AI 编造），保证可打印、可对答案
- **本地优先**：PDF 本地生成，不上传图片

## 4. 最小数据库设计（迁移 006）

```sql
-- 试卷表
CREATE TABLE IF NOT EXISTS papers (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  subject_id  TEXT NOT NULL,
  config      TEXT DEFAULT '{}',      -- 组卷参数 JSON（题量/难度区间/知识点/题型/是否含答案区）
  status      TEXT DEFAULT 'draft',   -- draft / completed
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

-- 试卷题目表（快照）
CREATE TABLE IF NOT EXISTS paper_questions (
  id          TEXT PRIMARY KEY,
  paper_id    TEXT NOT NULL,
  question_id TEXT NOT NULL,          -- 来源错题 id（保留关联，便于追溯）
  sort_order  INTEGER DEFAULT 0,      -- 题号顺序（0 起）
  snapshot    TEXT DEFAULT '{}',      -- 题目素材快照 JSON（题干/选项/公式/图片引用/答案/解法/分值）
  created_at  TEXT NOT NULL,
  FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
);
```

- **仅两张表**，最小满足「paper 生成 → 保存 → PDF 输出」
- **不加训练相关表**（training_attempts 已有，保留不动；不新增答题/练习表）
- snapshot 建议存：`{ questionNo, questionText, options, formulaText, imageRefs: [file_path], correctAnswer, solution, score }`
- 索引：`idx_pq_paper (paper_questions.paper_id)`
- DB_VERSION 升至 6，`db.ts` 注册迁移 006

## 5. AI 组卷方案

**推荐：本地规则组卷（主） + DeepSeek 辅助（副）**

1. **候选抽取**（本地）：按 科目 + 难度区间 + 知识点（knowledge_points JSON 匹配）+ 题型（vision_result.questionType）筛选错题；不足时放宽条件（降难度限制/按收藏优先）
2. **排序与题号**（本地规则）：按知识点分组 → 难度升序 → 题号连续编号（1..N）
3. **题目内容**：真实错题素材（题干/选项/公式/图片），**不 AI 编造**（保证可打印真实性）
4. **DeepSeek 辅助（可选增强）**：给定素材清单 → 生成试卷标题、导语、答案区排版建议（不生成题目本身）；失败时降级为本地模板标题
5. **输出**：Paper 对象（标题/题目列表/答案区开关）

**备选（不推荐）**：DeepSeek 全量组卷（传素材让 AI 重新出题/排序）——成本高、可能编造题目、不稳定，违背"真实错题试卷"定位。

## 6. A4 PDF 方案

### 方案评估

| 方案 | A4 | 中文 | 数学公式 | 图片题 | 离线 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| **expo-print（新增，客户端）** | ✓ paperSize: 'A4' / CSS @page | ✓ 系统字体 | △ KaTeX（HTML+JS）或文本降级 | ✓ base64 data URI | ✓ | **推荐** |
| react-native-html-to-pdf（社区） | ✓ | ✓ | △ 同上 | ✓ | ✓ | 备选（社区维护一般） |
| 服务端 pdfkit | ✓ | ✗ 需嵌入中文字体（大） | ✗ 需 SVG/图片转换 | ✗ 需上传图片 | — | 不推荐（违背本地优先） |

### 推荐实现（expo-print）
- **新增依赖**：`expo-print`（Expo SDK 官方模块，`npx expo install expo-print`），HTML → PDF
- **A4 排版**：`Print.printToFileAsync({ html })` + HTML 内 `@page { size: A4; margin: 15mm }`（或 paperSize 参数）
- **模板要素**：标题区（试卷标题 + 科目）、姓名/班级/日期填写区、题目区（题号连续 + 题干 + 选项 + 解答空间 div）、答案区（可切换含/不含）、页脚页码
- **中文**：HTML 直接渲染系统中文字体，无需嵌入
- **数学公式**：公式源为 `formulaText`（LaTeX 文本）。方案 A：HTML 内嵌 KaTeX（需打包 katex.css/js 到 assets，离线可用）将 LaTeX 渲染为 HTML 公式；方案 B（MVP 降级）：公式以等宽文本或图片展示。建议 P0 用方案 B 起步，P1 再升级 KaTeX
- **图片题**：`image_records.file_path` → `expo-file-system readAsStringAsync(base64)` → `<img src="data:image/...;base64,...">`，图片清晰度可控（保留原图）
- **分页防截断**：CSS `page-break-inside: avoid` 于每题容器，保证题目不被分页截断
- **输出**：`printToFileAsync` 返回本地 PDF 文件路径 → 保存到 documentDirectory/papers/ → 分享（expo-sharing）或系统打印（expo-print.printAsync）

## 7. 开发顺序

| 步骤 | 内容 | 优先级 |
| --- | --- | --- |
| 1 | 迁移 006：papers / paper_questions + 索引 + DB_VERSION=6 | P0 |
| 2 | WrongQuestionRepository 增加组卷候选查询（科目 + 难度区间 + 知识点匹配 + 题型） | P0 |
| 3 | PaperRepository（papers / paper_questions 增删查）+ 组卷引擎（筛选→快照→题号→Paper 对象） | P0 |
| 4 | PDF 渲染模块（HTML 模板 → expo-print → A4 → 本地文件；含姓名区/题号/解答空间/答案区/图片/分页防截断） | P0 |
| 5 | 试卷生成 UI（参数选择：科目/题量/难度/知识点 → 预览 → 保存 → 打印/分享） | P0 |
| 6 | 试卷管理 UI（我的试卷列表 / 详情 / 重新打印） | P1 |
| 7 | 错题多选筛选 UI（分类筛选 + 批量加入试卷） | P1 |
| 8 | 答题记录（简单记录打印后的作答） | P2 |
| 9 | （可选）errorType 持久化 → 组卷支持按错因筛选 | P1 增强 |

**明确不做**：今日训练/今日复习/学习计划/自适应训练/积分/社区；不加训练相关表。

---

*架构审查结束（纯分析）。下一步经确认后进入 Phase 9 开发（先迁移 006 + 组卷引擎 + expo-print PDF）。*
