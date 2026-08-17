# Phase 0 —— 项目分析与技术方案确认报告

> 状态：已与用户确认，进入 Phase 1。
> 日期/环境：Windows 11 x64；Node v24.19.0；npm 11.17.0 / pnpm 11.22.0；git 2.55.0；OpenJDK 25（无本地 Android SDK / adb / gradle / Appium）。

---

## 1. 环境检查结论

- 工作目录 `E:\dsh` 当前**无任何项目代码**。
- Node/npm/pnpm/git/TypeScript 均可用。
- **关键限制**：本机没有 Android SDK、没有 adb、没有 gradle、没有模拟器 → **不能在本机直接做原生 Android 编译**。
- npm 全局缓存路径 `C:\Users\ALEX\AppData\Local\npm-cache` 在会话沙箱之外，被文件沙箱拒绝写（EPERM）。解决方案：**把 npm 缓存重定向到工作区内** `E:\dsh\.npm-cache --cache`，全程在沙箱内完成，无需越权。

## 2. 推荐的手机端技术方案

**React Native + Expo（SDK 52+）+ TypeScript**，辅以：

- 本地数据库：`expo-sqlite`（SQLite，WAL，事务）
- 安全存储：`expo-secure-store`（Keychain / Keystore，存 API Key）
- 相机：`expo-camera`
- 相册多选：`expo-image-picker`（照片访问、多选 limit）
- 图片文件：`expo-file-system`（App 文档目录，不在相册库写）
- 数据导出/备份：`expo-file-system` + `react-native-sqlite-storage` 文件拷贝 + JSON 导出
- AI：DeepSeek API，客户端直接 HTTPS 调用；Key 只存 SecureStore

### 为什么选择这个方案

| 角度 | RN + Expo | Capacitor + Web | 纯 PWA |
|---|---|---|---|
| 真正的原生体验 | ✅ 优 | 优（Web 渲染） | 一般 |
| 本地大型图片/文件 | ✅ 文档目录 | ⚠ 依赖插件 | ❌ 受限 |
| 安全存储 Key | ✅ SecureStore | ✅ 插件 | ❌ |
| 离线 SQLite | ✅ expo-sqlite | ⚠ cap-sqlite | ❌ IDB 弱 |
| 真机预览（无本机 Android SDK） | ✅ **Expo Go 免原生工具链** | ⚠ 需原生构建 | ✅ 浏览器但不满足原生 |
| 长期维护/生态 | ✅ 大 | 好 | 受限 |
| 学习/工具链 | 需学 TS/RN | 需学 Ionic | 简单 |

- **决定因素是本机没有 Android SDK**：RN+Expo 通过 **Expo Go**（真机安装 APP）即可**免本地原生工具链**跑起来、迭代、看错误，最契合当前环境。
- 数据本地优先、用户数据长期保存、后续可加云同步 ⇒ SQLite 持久化最稳。
- 用户自备 DeepSeek Key ⇒ SecureStore 是最契合"平台安全存储"要求的方案。

### 备用方案
Capacitor 2.x + Web React：若未来更偏浏览器迭代可切换，但原生桥接成本更高。当前**不采用**。

## 3. 项目目录结构（Phase 1 起点 → 持续演进）

```
E:\dsh\proj\
├── app/                    # Expo Router 页面（或 src/）
├── src/
│   ├── core/               # 纯领域层：六科常量、隔离，无 UI 依赖
│   │   ├── subjects.ts     # 六科枚举 + 展示名 + 校验
│   │   └── version.ts      # 版本号
│   ├── db/                 # 数据库层（Phase 3 起）
│   ├── store/              # 状态（可后期引入）
│   ├── features/           # 各功能模块（错题/上传/试卷/我的）
│   ├── services/           # DeepSeek(Phase4)、图片处理、备份(Phase3+)
│   ├── hooks/
│   ├── components/
│   └── theme/
├── docs/                   # 阶段报告
├── tests/                  # 测试
├── app.json / app.config.ts
├── package.json
└── tsconfig.json
```

## 4. 本地数据库方案

`expo-sqlite`（SQLite3）。
- 每步使用事务；关键表加 FTS 便于后续搜索（Phase 7）。
- 数据库**升级采用迁移机制**（user_version + 有序迁移脚本），**禁止删库**（符合"数据绝不因更新丢失"要求）。

## 5. 图片存储方案

- 原始图片存入 **App 文档目录** `{FileSystem.documentDirectory}original/`，文件名 = 错题目录/时间戳哈希。
- `错题表` 只存**图片相对路径**（不存 base64 进 SQLite）。
- 原图 / 识别文本 / AI 分析**三者独立保存**，AI 只新增/更新识别与解析字段，**不覆盖原图**。

## 6. DeepSeek API 方案

- 客户端直接 HTTPS 调用 `https://api.deepseek.com/chat/completions`（OpenAI 兼容），`Authorization: Bearer <Key>`。
- **模型**：DeepSeek chat 模型（如 `deepseek-chat`）；图片识别走多模态或「图片→本地 OCR→文本→AI」过渡，Phase 5 再定。
- **成本控制**：批量队列 + 并发上限 + 进度显示 + 超时 + 有限重试（退避）+ token 上限 + 失败保留原图。

## 7. API Key 安全方案

- 存 **expo-secure-store**（iOS Keychain / Android Keystore）。
- 禁止硬编码 / 禁止进 Git / 禁止进普通日志 / UI 只显示掩码（`sk-****` 尾4位）。
- `app.json`、`.gitignore` 明确排除任何 key 文件；首次使用 AI 弹隐私提示（数据将发往 DeepSeek）。

## 8. 相机 / 相册权限方案

- 最小权限：不在启动时申请。
- 点「拍照」才 `expo-camera` 请求相机权限；点「相册」才 `expo-image-picker` 请求照片权限。
- 拒绝后 APP 继续运行并给友好提示（被拒 → 引导系统设置）。

## 9. 数据备份方案

- 第一版：本地可靠保存（WAL SQLite + 文档目录图片）。
- 后续：`数据管理` 页面支持「导出全部数据」为单个 `.zip`（SQLite 快照 + JSON + 图片目录），支持导入恢复；之后再做云同步（可选）。
- UI 在「我的」页显示版本号。

## 10. 版本管理

- 采用 **SemVer** `x.y.z`：破坏性 DB 结构升级 → 升 minor；bug 修复 → patch。数据库用独立 migration 版本号。
- git 仓库 + 标签；`.gitignore` 排除 `.expo/`、node_modules、key 文件、`.npm-cache/`。

## 11. 测试方案

- **单元/逻辑测试**：`jest` + `ts-jest`（适合纯 TS 领域层：六科校验、隔离、DB 逻辑）。
- **数据测试**：迁移往返（old→new）不丢数据。
- **科目隔离测试**：数学数据不进入其他科试卷（纯逻辑层断言）。
- **权限/网络/AI 失败**：后续配合 mock 与真机（Expo Go / 无本地原生栈，UI 层手动回归）。

## 12. Phase 1 的具体任务

上一阶段确认目标：**移动端基础框架，暂不接 AI**。
1. 用 Expo + TypeScript 初始化项目（`E:\dsh\proj`），`--cache` 重定向到工作区。
2. 底部 5 Tab 导航：首页 / 错题 / 上传 / 试卷 / 我的。
3. 六科常量层 `core/subjects.ts`（Six Subjects + 展示名 + 校验 + 隔离接口），供 UI/逻辑/数据层共用。
4. 版本号（`1.0.0`）+「我的」页显示。
5. `theme` 基础配色、安全区 / 刘海适配封装。
6. 依赖：`@react-navigation/native` + `@react-navigation/bottom-tabs` + `react-native-screens` + `react-native-safe-area-context`（expo 安装）。
7. 测试：jest 对 `core/subjects.ts` 六科校验 + 隔离逻辑的单测。

## 13. 当前技术风险

- **无本地 Android SDK**：原生构建需用 Expo Go 真机或后续补装 SDK；iOS 需 macOS。
- **Expo 版本较新（57）**：需核对 RN 组件兼容；用 `npx expo install` 对齐版本。
- **npm 沙箱缓存**：所有安装命令必须带 `--cache E:\dsh\.npm-cache`（已解决）。
- 相册批量图片与 AI 成本控制需在 Phase 2/5 严格加队列，避免无限调用。

---
> 本文件是 Phase 0 交付物。之后每个阶段完成后追加「阶段开发报告」。
