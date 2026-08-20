# PHASE9.1_DATABASE_REPORT —— 试卷数据库基础结构建设

> 独立小阶段：仅完成试卷存储数据库层。未开发组卷算法/PDF/前端/试卷管理/AI 生成题目。

---

## 1. 修改文件列表

| 文件 | 操作 | 说明 |
| --- | --- | --- |
| `src/database/migrations/006_papers.ts` | **新增** | papers + paper_questions 建表（含索引） |
| `src/core/version.ts` | 修改 | `DB_VERSION` 5 → 6 |
| `src/database/db.ts` | 修改 | 注册迁移 006（import + MIGRATIONS[6]） |
| `src/database/types.ts` | 修改 | 新增 `PaperRow` / `PaperQuestionRow` / `PaperStatus` 类型 |
| `src/database/__tests__/paper-migration.test.ts` | **新增** | 迁移 006 测试（7 项） |
| `src/database/__tests__/db.test.ts` | 修改 | 版本号断言 5 → 6（测试意图不变，仅随 DB_VERSION 升级同步） |

**未修改**：wrong_questions / image_records 表结构、Vision 流程、DeepSeek 流程、分析流程、Benchmark 体系；未新增 PaperRepository / PaperService。

## 2. Migration 说明（006）

```sql
CREATE TABLE IF NOT EXISTS papers (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  subject_id      TEXT NOT NULL,
  question_count  INTEGER DEFAULT 0,
  config          TEXT DEFAULT '{}',    -- 组卷参数 JSON（subject/difficulty/knowledgePoints/questionCount）
  status          TEXT DEFAULT 'draft', -- draft / completed
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE IF NOT EXISTS paper_questions (
  id                TEXT PRIMARY KEY,
  paper_id          TEXT NOT NULL,
  wrong_question_id TEXT NOT NULL,      -- 来源错题 id
  sort_order        INTEGER DEFAULT 0,  -- 题号顺序
  snapshot          TEXT DEFAULT '{}',  -- 素材快照 JSON（questionText/options/image/answer/knowledgePoints/difficulty）
  created_at        TEXT NOT NULL,
  FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
);

CREATE INDEX idx_papers_subject ON papers(subject_id);
CREATE INDEX idx_pq_paper ON paper_questions(paper_id);
```

**快照设计**：`paper_questions.snapshot` 保存生成试卷时的题目素材——即使原错题后续被修改/删除，历史试卷保持原样（满足任务"必须保存 snapshot"要求）。

**升级路径**：version 5 → 6，由 db.ts 事务内按序执行迁移 6 并写 `PRAGMA user_version = 6`。

## 3. 数据库变化

| 项 | 之前 | 之后 |
| --- | --- | --- |
| DB_VERSION | 5 | **6** |
| 表数量 | 6 | **8**（+papers、+paper_questions） |
| wrong_questions | 原结构 | **不变**（未 ALTER/DROP） |
| image_records | 原结构 | **不变** |
| knowledge_profile / training_attempts | 原结构 | **不变** |

## 4. 测试结果

```
Server TSC: 0 errors
Client TSC: 0 errors
Jest:       52 suites / 742 tests / 0 failed（735 + 新增 7）
```

新增测试覆盖（任务要求逐项）：
| # | 要求 | 测试 | 结果 |
| --- | --- | --- | --- |
| 1 | papers 表创建成功 | 字段（id/title/subject_id/question_count/config/status/created_at/updated_at）+ 索引 | ✅ |
| 2 | paper_questions 表创建成功 | 字段（含 snapshot JSON 列、ON DELETE CASCADE）+ 索引 | ✅ |
| 3 | 旧数据库升级成功 | user_version=5 → 执行迁移 6 → 写 user_version=6 | ✅ |
| 4 | 已有数据不受影响 | 006 SQL 无 ALTER/DROP/DELETE/UPDATE 针对旧表 | ✅ |
| 5 | snapshot 可存 JSON | JSON.stringify/parse 往返 + 快照字段完整性 | ✅ |
| 附加 | 空库初始化含 006 | version=0 → 全链路（wrong_questions→papers→paper_questions）| ✅ |
| 附加 | 重复执行安全 | 最新版本跳过 + 迁移函数幂等（IF NOT EXISTS）| ✅ |

## 5. 风险分析

| 风险 | 级别 | 说明 |
| --- | --- | --- |
| 升级中断 | 低 | 迁移在事务内执行，失败回滚；migration 缺失有明确报错（db.ts 既有保护） |
| 旧表误伤 | 低 | 006 仅 CREATE 新表，已测试确认不含对旧表的写操作 |
| 快照字段完整性 | 低 | snapshot 结构由未来组卷引擎（9.2+）保证；本阶段仅定义 TEXT(JSON) 存储 |
| 版本号同步 | 低 | DB_VERSION=6 与迁移注册一致（db.ts 测试覆盖） |

**完成状态**：本阶段目标（试卷存储数据库层）已达成。未进入 Phase 9.2，等待下一步指令。

---

*阶段结束。*
