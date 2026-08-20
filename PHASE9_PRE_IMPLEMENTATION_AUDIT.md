# PHASE9_PRE_IMPLEMENTATION_AUDIT —— Phase 9 开发前最终审计

> 只读审计：确认 PHASE9_ARCHITECTURE_REVIEW.md 与实际代码一致性。
> 未修改任何代码、数据库、迁移；未新增功能；未接入 expo-print；未开发组卷。

---

## 1. 架构报告与代码一致性

| 架构报告章节 | 实际代码 | 一致性 |
| --- | --- | --- |
| §1.1 数据库结构 | `subjects`/`wrong_questions`/`image_records`/`app_settings`/`knowledge_profile`/`training_attempts` 全部存在（迁移 001-005，DB_VERSION=5） | ✅ 一致 |
| §1.2 AI 能力 | VisionOutput/AnalysisOutput 字段齐全；errorType 未持久化 | ✅ 一致（缺口确认属实） |
| §2 缺失模块 | 组卷查询/引擎/存储/PDF/UI 均不存在 | ✅ 一致 |
| §3 数据流设计 | 素材从 vision_result/analysis_result JSON 提取（架构所述） | ✅ 一致（细节见 §2 风险） |
| §4 最小库设计 | papers/paper_questions 不存在，设计未落地 | ✅ 一致（待迁移 006） |
| §5 组卷方案 | 本地规则 + DeepSeek 辅助 | ✅ 一致 |
| §6 PDF 方案 | expo-print 未安装（package.json 无 PDF 库） | ✅ 一致（需新增） |
| §7 开发顺序 | 未开始 | ✅ 一致 |

**总体：架构报告与实际代码一致，无重大偏差。**

## 2. 数据库真实状态

详见 `DATABASE_CURRENT_STATE_REPORT.md`。要点：
- 6 张表，DB_VERSION=5
- `wrong_questions` 含组卷所需全部数据，但 **questionText/questionType 等是 vision_result JSON 嵌套字段**（非独立列）
- **缺失**：papers / paper_questions 表、errorType 独立列
- **确认只需 papers/paper_questions**（快照 + 元数据），无需其他新表

## 3. AI 字段真实状态

详见 `AI_DATA_FLOW_AUDIT.md`。要点：
- Vision：题干/选项/题型/图片 ✅；公式 ⚠️（LaTeX 源，PDF 需转换）
- Analysis：答案/解法/知识点/难度 ✅；**errorType ❌ 未持久化**
- 结论：AI 能力足够组卷，errorType 为可选增强

## 4. Repository 能力

| 能力 | 现状 | 组卷需要 |
| --- | --- | --- |
| 查询全部错题 | 无全量 list；`listBySubject`（按科分页，返回精简记录） | 需扩展 |
| 按 subject 查询 | ✅ `listBySubject` / `countBySubject` / `getSubjectCounts` | ✅ |
| 按 difficulty 查询 | ❌ 不存在 | 需新增 |
| 按 knowledgePoint 查询 | ❌ 不存在（knowledge_points 为 JSON 列） | 需新增 |
| 按 questionType 查询 | ❌ 不存在（vision_result JSON 内） | 需新增 |
| 批量获取完整行 | ❌ 仅 `getRawById`（单条完整行） | 需新增（如 listRawByIds） |
| 图片 | ✅ `ImageRecordRepository.listByQuestion` | ✅ |
| 知识点辅助 | ✅ `KnowledgeProfileRepository.listWeakPoints` / `getBySubject` | △ 可选 |

**结论**：现有 Repository 满足"按科查看/单条详情"，**组卷候选查询（多条件筛选 + 批量原始行）需 Phase 9 新增**（本审计只记录，不实现）。

## 5. 前端接入点（未来组卷 UI 位置，未修改）

| 功能 | 建议接入点 | 现状 |
| --- | --- | --- |
| 创建试卷 / 我的试卷 | **ExamsScreen**（现占位页已列出"创建试卷/我的试卷/答题记录"） | 占位，待开发 |
| 试卷详情 / 打印 | Exams tab 内新增 Stack（参考 MistakeStack 模式）或 ExamsScreen 栈内页面 | 无 |
| 错题选择 / 批量加入试卷 | **SubjectMistakesScreen**（科目错题列表）增加多选/编辑模式 + "加入试卷"入口 | 现仅列表查看 |
| 组卷参数页（科目/题量/难度/知识点） | 创建试卷入口 → 参数页 → 预览页 → 保存/打印 | 无 |

**导航结构**：现 5 Tab（首页/错题/上传/试卷/我的）。试卷功能集中在 Exams tab；错题多选在错题 tab 内部完成（选择后跳转 Exams 或保存草稿）。

## 6. 风险列表

| # | 风险 | 级别 | 说明 |
| --- | --- | --- | --- |
| R1 | vision_result JSON 嵌套提取 | 中 | 题干/题型在 JSON 内；旧数据（Phase 4.2 前）无 vision_result 或字段不全 → 组卷素材抽取需容错（缺素材跳过/标记） |
| R2 | 多题模式素材结构差异 | 中 | 一张图多题时顶层 questionText 为空、题干在 `questions[]`；快照抽取需统一单题/多题逻辑 |
| R3 | errorType 未持久化 | 低 | 按错因筛选需组卷时重算 classifyErrorPattern（可选增强，非 P0 阻塞） |
| R4 | 图片 base64 渲染内存 | 低 | 大图转 base64 进 HTML 可能内存压力；PDF 前可压缩/限制单卷图片数量 |
| R5 | expo-print 公式渲染 | 低 | 公式为 LaTeX 文本；MVP 文本/图片降级，KaTeX 为增强（架构 §6 已定） |
| R6 | 快照一致性 | 低 | paper_questions.snapshot 必须存素材快照（防错题删除/修改后试卷失效）——设计已含，落地需执行 |
| R7 | 既有低风险记录 | 低 | 锁文件混合（TD-4）、client.ts 1 处 as any、隐藏 training/planner 模块（测试引用保留） |

## 7. Phase 9 开发前必须处理的问题

**阻塞性（必须解决）**：无——当前 TSC 0 errors、Jest 735/735 全绿，无严重 Bug 阻塞开发。

**开发前置准备（进入 Phase 9 时按序）**：
1. **迁移 006**：papers / paper_questions（快照 JSON）+ 索引 + DB_VERSION 5→6（架构 §4 设计已定稿）
2. **组卷候选查询**：WrongQuestionRepository 新增按 科目+难度区间+知识点+题型 筛选 + 批量原始行获取（R1/R2 的容错规则一并设计）
3. **expo-print 接入**：`npx expo install expo-print`（A4 HTML 模板；图片 base64；分页防截断；公式降级策略）
4. **素材抽取器**：单题/多题统一解析 vision_result + analysis_result → 快照对象（含旧数据容错）
5. **建议（非阻塞）**：锁文件统一（pnpm）、client.ts as any 清理、errorType 持久化决策

---

*审计结束（只读）。Phase 9 开发未开始。*
