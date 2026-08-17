# Phase 3 开发报告（第一子阶段：数据库核心）

> 状态：**数据库核心层完成，等待确认后继续 UI 接入**。
> 日期：Phase 3 第一子阶段；应用版本：1.0.0；数据库版本：DB_VERSION = 1。

---

## 本阶段目标

> 实现 expo-sqlite 初始化 + migration 001 + Repository 层 + 单元测试。

---

## 完成

- ✓ `expo-sqlite` 57.0.1 + `expo-file-system` 安装成功（SDK 57 对齐）
- ✓ `src/database/types.ts`：4 张表的 TypeScript 行类型（含双模型 AI 预留字段）
- ✓ `src/database/migrations/001_initial.ts`：v1 建表脚本（4 表 + 索引 + 六科种子数据）
- ✓ `src/database/db.ts`：数据库初始化 + PRAGMA 迁移调度 + 单例模式
- ✓ `src/database/repositories/WrongQuestionRepository.ts`：CRUD + 六科隔离查询 + 统计
- ✓ `src/database/repositories/ImageRecordRepository.ts`：CRUD + 文件管理 + 拷贝到 App 存储
- ✓ `src/database/repositories/SettingsRepository.ts`：KV 存取（预留 API Key）
- ✓ **72 项测试全部通过**（Phase 1: 13 + Phase 2: 32 + Phase 3: 27）
- ✓ TypeScript `tsc --noEmit` 零错误
- ✓ Metro 打包通过（1.2MB JS bundle）

## 双模型 AI 架构兼容性

| 字段 | 用途 | Phase |
|------|------|-------|
| `vision_status` | 视觉模型处理状态 | Phase 5+ |
| `vision_provider` | 视觉模型提供商 | Phase 5+ |
| `vision_model` | 具体模型版本 | Phase 5+ |
| `extracted_text` | OCR 提取文本 | Phase 5+ |
| `ocr_confidence` | OCR 置信度 | Phase 5+ |
| `analysis_status` | AI 分析状态（不绑定品牌） | Phase 5+ |
| `analysis_provider` | 分析提供商（deepseek/openai 等） | Phase 5+ |
| `analysis_model` | 具体模型版本 | Phase 5+ |
| `analysis_result` | AI 分析全文 | Phase 5+ |
| `knowledge_points` | 知识点 JSON 数组 | Phase 5+ |
| `error_reason` | 错误原因 | Phase 5+ |
| `difficulty` | 难度 0-1 | Phase 8+ |

## 修改文件

- `package.json`：新增 expo-sqlite、expo-file-system
- `src/database/types.ts`（新增）
- `src/database/db.ts`（新增）
- `src/database/migrations/001_initial.ts`（新增）
- `src/database/repositories/WrongQuestionRepository.ts`（新增）
- `src/database/repositories/ImageRecordRepository.ts`（新增）
- `src/database/repositories/SettingsRepository.ts`（新增）
- `src/database/__tests__/db.test.ts`（新增）
- `src/database/__tests__/repositories.test.ts`（新增）

## 新增依赖

- `expo-sqlite` 57.0.1（SDK 57 对齐）
- `expo-file-system`（SDK 内置）

## 数据库设计

### 表结构
- `subjects`：六科配置（只读，与 core/subjects.ts 一致）
- `wrong_questions`：错题主表（含双模型 AI 预留字段，不绑定品牌）
- `image_records`：图片记录（ON DELETE CASCADE）
- `app_settings`：用户配置 KV

### 迁移机制
- `PRAGMA user_version = 1`（首次建表版本）
- 未来修改表结构时升到 v2
- 禁止删库重建

## 测试结果

| 套件 | 测试数 | 状态 |
|------|--------|------|
| Phase 1：六科常量 | 13 | ✅ |
| Phase 2：图片选择 | 19 | ✅ |
| Phase 2：Picker 流程 | 13 | ✅ |
| Phase 3：数据库初始化/迁移 | 6 | ✅ |
| Phase 3：Repository CRUD/隔离 | 21 | ✅ |
| **合计** | **72** | **全部通过** |

## 当前版本

- 应用版本：1.0.0
- 数据库版本：DB_VERSION = 1

## Git

```
c843a00  Phase 3 数据库核心：expo-sqlite 初始化 + migration + 3 Repository + 72 项测试全部通过
```

## 下一步

**Phase 3 第二子阶段：UI 接入**
- 上传页面改造（+科目选择 + 保存到数据库）
- 错题页面改造（显示实际数量 + 导航到列表）
- 新增 SubjectMistakesScreen + MistakeDetailScreen
- RootNavigator 嵌套 Stack 导航

## 状态

**第一子阶段完成，等待确认后继续 UI 接入。**
