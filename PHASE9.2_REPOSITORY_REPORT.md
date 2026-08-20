# PHASE9.2_REPOSITORY_REPORT —— 组卷数据访问层

> 独立小阶段：仅新增 Repository / 查询工具 / 测试。
> 未修改数据库结构、未新增 migration、未改 wrong_questions 字段、未动 Vision/DeepSeek/分析流程；
> 未开发 PDF / 前端 / 组卷算法 / AI 生成题目。

---

## 1. 修改文件列表

| 文件 | 操作 | 说明 |
| --- | --- | --- |
| `src/database/repositories/PaperRepository.ts` | **新增** | papers 表操作（create/get/list/delete + config JSON 安全解析） |
| `src/database/repositories/PaperQuestionRepository.ts` | **新增** | paper_questions 表操作（add/addMany/getByPaper/delete + sort_order + snapshot JSON） |
| `src/database/repositories/MistakeSelectionRepository.ts` | **新增** | 错题素材只读查询 + 安全素材解析（含 safeParseJson / extractQuestionMaterial） |
| `src/database/__tests__/paper-repository.test.ts` | **新增** | 20 项测试 |

**未修改**：数据库结构、wrong_questions/image_records 表、Vision/DeepSeek/分析逻辑、迁移、既有 Repository。

## 2. 新增 Repository 说明

### PaperRepository（papers 表）
- `createPaper({title, subjectId, config?, status?})` —— 六科校验 + config JSON 入库，返回记录（config 已解析）
- `getPaperById(id)` —— 不存在返回 null；config 安全解析（非法 JSON → 空对象）
- `listPapers()` —— 按 created_at 倒序
- `deletePaper(id)` —— paper_questions 由 ON DELETE CASCADE 级联

### PaperQuestionRepository（paper_questions 表）
- `addQuestion({paperId, wrongQuestionId, snapshot?, sortOrder?})` —— 单题写入（snapshot JSON.stringify）
- `addQuestions(paperId, items[])` —— 批量，按数组顺序自动分配 sort_order（0..n）
- `getQuestionsByPaperId(paperId)` —— 按 sort_order 升序读取，snapshot 安全解析（非法 JSON → 空快照）
- `deleteQuestions(paperId)` —— 按试卷删除（重建用）
- `PaperQuestionSnapshot` 类型：questionText / options / image / answer / knowledgePoints / difficulty

### MistakeSelectionRepository（错题素材只读）
- `listRawBySubject(subjectId, {difficultyMin?, difficultyMax?})` —— 按科目 + 可选难度区间，返回原始行（六科隔离校验）
- `listRawByIds(ids[])` —— 批量查询（IN 去重；不存在 id 自动跳过）
- `safeParseJson()` —— 安全 JSON 解析（空/非法 → null）
- `extractQuestionMaterial(row, imagePaths?)` —— 安全素材提取（见下）
- **不做**：排序决策、组卷决策（本类只读）

## 3. 数据流变化

```
未来组卷引擎（9.3+）                 本阶段（9.2 已就绪）
  组卷参数（科目/难度/知识点）
      ↓
MistakeSelectionRepository.listRawBySubject / listRawByIds   ← 候选错题原始行（新）
      ↓
extractQuestionMaterial(row, images)                          ← 素材安全提取（新）
      ↓  QuestionMaterial（题干/选项/图片引用/题型/公式/答案/知识点/难度/多题）
PaperQuestionRepository.addQuestions（snapshot 快照）         ← 试卷题目入库（新）
PaperRepository.createPaper（config 参数）                    ← 试卷元数据入库（新）
      ↓
PaperQuestionRepository.getQuestionsByPaperId（快照回读）     ← 历史试卷保持原样（新）
```

**快照机制**：生成试卷时素材写入 `paper_questions.snapshot`，即使原错题后续被修改/删除，历史试卷仍可完整打印（Phase 9.1 设计落地）。

## 4. 测试结果

```
Server TSC: 0 errors
Client TSC: 0 errors
Jest:       53 suites / 762 tests / 0 failed（742 + 新增 20）
```

任务要求覆盖逐项：
| # | 要求 | 测试 | 结果 |
| --- | --- | --- | --- |
| 1 | PaperRepository 创建 | createPaper INSERT 全字段 + config/status 返回 | ✅ |
| 2 | Paper 读取 | getPaperById 命中/config 解析、未命中 null、listPapers 排序、删除 | ✅ |
| 3 | PaperQuestion 保存 | addQuestion INSERT 含 sort_order + snapshot 列 | ✅ |
| 4 | snapshot 保存 | 快照 JSON.stringify 入库且可反解（含中文/LaTeX 内容） | ✅ |
| 5 | 批量读取 | addQuestions 自动题号 0/1 + getQuestionsByPaperId 按 sort_order 排序 | ✅ |
| 6 | 旧错题 JSON 兼容 | 无 vision_result → extracted_text 回退；knowledge_points 独立列可用 | ✅ |
| 7 | 异常数据不崩溃 | 非法 vision_result / 非法 snapshot / 多题 questions / 图片缺失 → 安全空值 | ✅ |
| 8 | 六科查询隔离 | 合法科目可查；非法科目（Paper 创建/素材查询）抛错 | ✅ |

## 5. 风险分析

| 风险 | 级别 | 说明 |
| --- | --- | --- |
| JSON 解析容错 | 低 | safeParseJson + extractQuestionMaterial 全路径 try/catch，非法数据返回空值不崩溃 |
| 多题素材 | 低 | visionQuestions 数组单独提取，单题/多题结构互不干扰 |
| 图片引用 | 低 | snapshot 存 file_path 引用（非 base64），PDF 阶段再读取；缺失 → null/空数组 |
| 批量 IN 查询 | 低 | id 去重 + 空列表短路；超大列表由未来调用方分页控制 |
| 快照漂移 | 低 | 快照在生成时固化，历史试卷不受错题修改影响（设计已落地） |

## 6. 本阶段未完成内容（记录，不实现）

| 项 | 说明 |
| --- | --- |
| 组卷引擎/算法 | 筛选→排序→题号的决策逻辑（9.3+） |
| PDF 生成 | expo-print 接入（未安装依赖） |
| 前端页面 | 试卷创建/列表/打印 UI（未开发） |
| 试卷管理 | PaperRepository 之上的管理服务/UI |
| 素材图片 base64 转换 | extractQuestionMaterial 返回 file_path 引用；base64 转换留给 PDF 阶段 |
| AI 生成题目/标题辅助 | 未接入（可选增强） |

---

*阶段结束。未进入 Phase 9.3，等待下一步指令。*
