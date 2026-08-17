# Phase 3 数据库设计方案（待确认，不修改代码）

> 状态：**方案设计中，等待用户确认**。
> 基于：Phase 1（Expo 57 + RN 0.86 + TS）+ Phase 2（相机/相册）已完成。

---

## 一、技术选型

| 组件 | 选择 | 版本 | 理由 |
|------|------|------|------|
| 本地数据库 | `expo-sqlite` | 57.0.1 | Expo SDK 57 官方对齐；SQLite3 + WAL 模式；支持事务；原生性能 |
| ORM | 无（纯 SQL + Repository 模式） | — | 第一版保持简单直接；避免 ORM 抽象层带来的迁移复杂度 |
| 文件存储 | `expo-file-system` | SDK 内置 | App 文档目录保存图片；不保存 base64 |

**为什么不选 better-sqlite3**：需要 native module 编译，在沙箱环境下无法本地编译；expo-sqlite 是 Expo 官方维护、零配置。

---

## 二、数据库迁移机制

采用 `user_version` PRAGMA + 有序迁移脚本，**禁止删库重建**。

```
PRAGMA user_version = 1;  -- 当前版本
```

迁移文件结构：
```
src/database/
├── db.ts                    # 数据库初始化 + 迁移调度
├── migrations/
│   ├── 001_initial.ts       # v1 → v1（首次创建）
│   └── (未来)
│       ├── 002_xxx.ts       # v1 → v2
│       └── 003_yyy.ts       # v2 → v3
├── repositories/
│   ├── WrongQuestionRepository.ts
│   └── ImageRecordRepository.ts
└── types.ts                 # 数据库行类型
```

迁移调度逻辑（`db.ts`）：
```ts
// 1. 打开数据库
// 2. PRAGMA user_version → currentVersion
// 3. if currentVersion < DB_VERSION:
//    按顺序执行 migrations[currentVersion+1 .. DB_VERSION]
//    每步在一个事务中执行
// 4. PRAGMA user_version = DB_VERSION
```

---

## 三、核心数据模型

### 表 1：`wrong_questions`（错题主表）

```sql
CREATE TABLE IF NOT EXISTS wrong_questions (
  id              TEXT PRIMARY KEY,      -- UUID，应用层生成
  subject_id      TEXT NOT NULL,         -- 科目 id（必须是六科之一）
  title           TEXT DEFAULT '',       -- 题目文本（AI 识别后填入，初始可为空）
  user_answer     TEXT DEFAULT '',       -- 用户答案
  correct_answer  TEXT DEFAULT '',       -- 正确答案
  analysis        TEXT DEFAULT '',       -- 解析
  chapter         TEXT DEFAULT '',       -- 章节
  knowledge_points TEXT DEFAULT '[]',    -- JSON 数组，知识点列表（Phase 7+ 填入）
  error_type      TEXT DEFAULT '',       -- 错误类型（Phase 5+ AI 分析）
  error_reason    TEXT DEFAULT '',       -- 错误原因（Phase 5+ AI 分析）
  easy_points     TEXT DEFAULT '',       -- 易错点（Phase 5+ AI 分析）
  ai_analysis     TEXT DEFAULT '',       -- AI 分析全文（Phase 5+）
  difficulty      REAL DEFAULT 0,        -- 难度 0-1（Phase 8+）
  mastery_level   INTEGER DEFAULT 0,     -- 掌握程度 0-5（Phase 9+）
  review_status   INTEGER DEFAULT 0,     -- 复习状态（Phase 9+）
  status          TEXT DEFAULT 'pending', -- pending | processing | completed | ai_failed
  source          TEXT DEFAULT '',       -- 来源（Phase 8+ 试卷生成时记录）
  created_at      TEXT NOT NULL,         -- ISO 8601 时间戳
  updated_at      TEXT NOT NULL,         -- ISO 8601 时间戳
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

-- 科目隔离索引：按科目查询是最频繁的操作
CREATE INDEX IF NOT EXISTS idx_wq_subject ON wrong_questions(subject_id);
CREATE INDEX IF NOT EXISTS idx_wq_status ON wrong_questions(status);
CREATE INDEX IF NOT EXISTS idx_wq_created ON wrong_questions(created_at);
```

**字段设计原则**：
- AI 相关字段（`ai_analysis`、`error_type`、`knowledge_points` 等）现在**预留但为空**，Phase 5 填入
- `subject_id` 必须是 `core/subjects.ts` 中六科之一（应用层 + 数据库层双重校验）
- 不存 base64，不存图片二进制
- `status` 跟踪错题处理进度：`pending`（刚选图）→ `processing`（AI 处理中）→ `completed`（完成）/ `ai_failed`（AI 失败但数据保留）

### 表 2：`image_records`（图片记录表）

```sql
CREATE TABLE IF NOT EXISTS image_records (
  id              TEXT PRIMARY KEY,      -- UUID
  question_id     TEXT NOT NULL,         -- 所属错题 ID
  file_path       TEXT NOT NULL,         -- App 文档目录下的相对路径（不是 file:// URI）
  original_uri    TEXT DEFAULT '',       -- 原始 picker/camera URI（备份参考）
  sort_order      INTEGER DEFAULT 0,     -- 排序（同一错题多张图）
  source          TEXT DEFAULT 'library',-- camera | library
  created_at      TEXT NOT NULL,         -- ISO 8601
  FOREIGN KEY (question_id) REFERENCES wrong_questions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ir_question ON image_records(question_id);
```

**设计要点**：
- `file_path` 是**相对路径**（相对于 `FileSystem.documentDirectory`），不是绝对路径，便于迁移和备份
- 原始 `original_uri` 保留作为参考，但 `file_path` 是实际使用的路径
- 删除错题时级联删除图片记录（`ON DELETE CASCADE`）
- 图片文件本身在 App 文档目录 `images/` 子目录下，命名用 UUID 避免冲突

### 表 3：`subjects`（科目配置表，只读）

```sql
CREATE TABLE IF NOT EXISTS subjects (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL
);

-- 初始数据（与 core/subjects.ts 一致）
INSERT OR IGNORE INTO subjects VALUES ('chinese', '语文');
INSERT OR IGNORE INTO subjects VALUES ('math', '数学');
INSERT OR IGNORE INTO subjects VALUES ('foreign', '外语');
INSERT OR IGNORE INTO subjects VALUES ('politics', '政治');
INSERT OR IGNORE INTO subjects VALUES ('history', '历史');
INSERT OR IGNORE INTO subjects VALUES ('geography', '地理');
```

**作用**：数据库层面的科目校验锚点；查询时可以 JOIN 验证科目合法性。

---

## 四、文件存储方案

```
FileSystem.documentDirectory/
├── images/                    # 所有错题图片
│   ├── <uuid-1>.jpg           # 用 UUID 命名，避免冲突
│   ├── <uuid-2>.png
│   └── ...
└── database/
    └── wrong_questions.db     # SQLite 数据库文件
```

**图片保存流程**（Phase 3 修改上传流程后）：
```
用户选择图片（file:// URI）
  ↓
expo-file-system 拷贝到 documentDirectory/images/<uuid>.ext
  ↓
在 image_records 表中记录相对路径
  ↓
（Phase 5+）AI 处理时读取相对路径 → 拼接 documentDirectory → 读取图片
```

**为什么不直接用 picker 的 URI**：
- picker URI 可能是临时的（特别是 Android 的 content:// URI）
- App 重装或缓存清理后可能失效
- 拷贝到 App 文档目录后，图片生命周期与 App 一致

---

## 五、Repository 层设计

### WrongQuestionRepository

```ts
interface WrongQuestionRepository {
  // 创建
  create(data: { subjectId: SubjectId; imagePaths: string[] }): Promise<WrongQuestion>

  // 查询
  getById(id: string): Promise<WrongQuestion | null>
  listBySubject(subject: SubjectId, options?: { limit?: number; offset?: number }): Promise<WrongQuestion[]>
  countBySubject(subject: SubjectId): Promise<number>

  // 更新
  update(id: string, data: Partial<WrongQuestionUpdate>): Promise<void>

  // 删除（级联删除图片记录和文件）
  delete(id: string): Promise<void>

  // 统计
  getSubjectCounts(): Promise<Record<SubjectId, number>>
}
```

### ImageRecordRepository

```ts
interface ImageRecordRepository {
  // 创建
  create(data: { questionId: string; filePath: string; originalUri: string; source: 'camera' | 'library'; sortOrder: number }): Promise<ImageRecord>

  // 查询
  listByQuestion(questionId: string): Promise<ImageRecord[]>

  // 删除
  deleteByQuestion(questionId: string): Promise<void>  // 级联由 DB 处理
  deleteFile(relativePath: string): Promise<void>       // 删除实际文件
}
```

---

## 六、上传流程改造

### 当前流程（Phase 2）
```
拍照/相册 → 选择图片 → 预览 → 确认（只弹 Alert）
```

### Phase 3 新流程
```
拍照/相册 → 选择图片 → 预览
  ↓
用户选择科目（六选一弹窗/下拉）
  ↓
点击「保存」
  ↓
拷贝图片到 App 文档目录
  ↓
创建 wrong_question 记录（subject_id + status='pending'）
  ↓
创建 image_records 记录（file_path + question_id）
  ↓
返回上传页面（清空选择，显示成功提示）
```

**科目选择 UI**：在预览区和「确认选择」按钮之间，增加一个科目选择器。使用 `Alert.alert` 的六个按钮（最简单），或自定义六科 chips。

---

## 七、错题页面改造

### 当前（Phase 1）
```
六科卡片占位，显示"0 题"
```

### Phase 3
```
六科卡片，显示每科实际错题数量
  ↓
点击某科 → 进入该科错题列表
  ↓
列表显示：缩略图 + 标题/状态 + 创建时间
  ↓
点击某题 → 进入错题详情（Phase 5+ 完善）
  ↓
长按/滑动 → 删除（级联删除图片文件）
```

**新增页面**：
- `SubjectMistakesScreen`：某科错题列表（参数：subjectId）
- `MistakeDetailScreen`：错题详情（参数：questionId）

---

## 八、修改范围（Phase 3 实际改动文件）

| 操作 | 文件 |
|------|------|
| 新增 | `src/database/db.ts` |
| 新增 | `src/database/migrations/001_initial.ts` |
| 新增 | `src/database/types.ts` |
| 新增 | `src/database/repositories/WrongQuestionRepository.ts` |
| 新增 | `src/database/repositories/ImageRecordRepository.ts` |
| 新增 | `src/database/__tests__/db.test.ts` |
| 新增 | `src/database/__tests__/repositories.test.ts` |
| 新增 | `src/screens/SubjectMistakesScreen.tsx` |
| 新增 | `src/screens/MistakeDetailScreen.tsx` |
| 修改 | `src/screens/UploadScreen.tsx`（增加科目选择 + 保存逻辑） |
| 修改 | `src/screens/MistakesScreen.tsx`（显示实际数量 + 导航） |
| 修改 | `src/navigation/RootNavigator.tsx`（新增两个页面路由） |
| 修改 | `src/core/version.ts`（DB_VERSION 递增到 2） |
| 修改 | `package.json`（新增 expo-sqlite、expo-file-system） |
| 修改 | `app.json`（可选：文件访问权限描述） |

**不修改**：`src/core/subjects.ts`、Phase 1/2 已有功能、权限逻辑、导航结构。

---

## 九、测试计划

| 测试项 | 类型 | 说明 |
|--------|------|------|
| 数据库初始化 | 单元 | 首次创建表 + 迁移版本写入 |
| 迁移机制 | 单元 | v1→v1 幂等；未来 v1→v2 正确执行 |
| 科目校验 | 单元 | 非法科目 id 拒绝写入 |
| 创建错题 | 单元 | 含科目 + 图片路径 |
| 六科分类查询 | 单元 | 数学只出数学，不混入其他科目 |
| 图片关联 | 单元 | 创建/查询/删除图片记录 |
| 级联删除 | 单元 | 删除错题 → 图片记录和文件都被清理 |
| 图片文件管理 | 单元 | 拷贝/读取/删除 |
| Phase 1 回归 | 回归 | 13 项六科常量测试 |
| Phase 2 回归 | 回归 | 32 项图片选择测试 |

---

## 十、版本

- 应用版本：1.0.0（不升版本号，功能增量）
- 数据库版本：`DB_VERSION` 从 1 → 2（Phase 3 首次建表即为 v2，或保持 v1 作为初始版本）

**建议**：保持 `DB_VERSION = 1` 作为首次建表版本。这样 Phase 3 的数据库就是 v1，未来修改表结构时升到 v2。

---

## 十一、风险

- `expo-sqlite` 57.0.1 需要通过 `expo install` 安装以确保版本对齐
- 图片文件在 App 卸载时会被清除（iOS/Android 标准行为）；Phase 3+ 可增加导出/备份功能
- `ON DELETE CASCADE` 需要 SQLite 启用外键支持（`PRAGMA foreign_keys = ON`）
- 大量图片（30+）的文件拷贝可能需要异步处理 + 进度显示

---

## 状态

**等待用户确认此方案后，再开始写代码。**
