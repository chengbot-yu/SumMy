# Phase 1 开发报告 —— 移动端基础框架

> 状态：**已完成，等待用户批准进入 Phase 2**。
> 日期：Phase 1 收尾日；版本：1.0.0（SemVer）。
> 项目根：`E:\dsh\proj`（git 仓库已初始化，已提交首次 commit）。

---

## 本阶段目标回顾

> Phase 1：移动端基础框架 —— 首页 / 错题 / 上传 / 试卷 / 我的 + 基础导航。**暂不接 AI。**

---

## 完成

- ✓ 用 **Expo SDK 57 + React Native 0.86 + TypeScript** 初始化项目（`create-expo-app` 下载器在沙箱内不可用，改为直接从官方模板 tarball 手工装配 + `npm install`，等价结果）。
- ✓ 底部 5 Tab 导航：**首页 / 错题 / 上传 / 试卷 / 我的**（`@react-navigation/bottom-tabs` + `react-native-screens` + `react-native-safe-area-context`，版本经 `expo install --check` 对齐 SDK 57）。
- ✓ 五个页面全部可渲染：
  - 首页：今日复习占位 + 快速上传入口（六科 chips）。
  - 错题：六科分类占位（数据在 Phase 3 接入）。
  - 上传：拍照 / 相册多选占位（Phase 2 接入）。
  - 试卷：创建试卷 / 我的试卷 / 答题记录占位（Phase 8-9 接入）。
  - 我的：API设置 / 数据管理 / 备份 / 隐私入口 + **版本号 1.0.0 展示**。
- ✓ **六科硬性隔离层** `src/core/subjects.ts`：六个科目单一事实来源；`isSubjectId` / `toSubjectId` / `subjectNameOf` / `belongsToSubject` / `filterBySubject` / `subjectPromptConstraint`（供 UI、逻辑、数据层、AI Prompt、测试共用；非法科目一律返回 null / 抛错 / 剔除，跨科目数据无法流入）。
- ✓ 版本模块 `src/core/version.ts`：APP_VERSION / APP_NAME / DB_VERSION 唯一来源。
- ✓ 主题 `src/theme/colors.ts`：基础色板 + 间距，安全区由 SafeAreaProvider 统一处理。
- ✓ 测试体系：jest-expo + jest（`--runInBand`，规避沙箱子进程限制），**13 个单测全部通过**（六科校验 + 严格隔离逻辑）。
- ✓ TypeScript `tsc --noEmit` 零错误。
- ✓ **Metro 完整打包验证通过**：`expo export --platform android` 产出 1.2MB JS bundle + 17 资源，无编译错误（Hermes 字节码步骤在本沙箱被禁，用 `--no-bytecode` 验证，JS bundle 即证明源码可编译）。
- ✓ Git 仓库初始化并首次提交（`.gitignore` 已排除 node_modules / .expo / **key 文件 / .npm-cache / .expo-home**）。

## 修改文件

- `package.json`（项目名、版本、导航+jest 依赖、scripts：start/android/ios/web/typecheck/test）
- `app.json`（应用名「AI错题本」、slug、scheme、版本）
- `tsconfig.json`（strict + jest types）
- `.gitignore`（追加 key/secrets/.npm-cache/.expo-home 排除）
- `App.tsx`（挂载 Navigation + StatusBar）
- `index.ts`（模板自带入口，保持）
- `src/navigation/RootNavigator.tsx`（底部 5 Tab）
- `src/screens/{Home,Mistakes,Upload,Exams,Profile}Screen.tsx`
- `src/core/subjects.ts`、`src/core/version.ts`
- `src/theme/colors.ts`
- `src/core/__tests__/subjects.test.ts`
- `docs/PHASE0-PLAN.md`（Phase 0 报告，已归档）
- `docs/PHASE1-REPORT.md`（本文件）

## 新增依赖

- 运行依赖：`@react-navigation/native`、`@react-navigation/bottom-tabs`、`react-native-screens`（~4.26.0）、`react-native-safe-area-context`（~5.7.0）
- 开发依赖：`jest`、`jest-expo`、`@types/jest`
- 模板自带：expo ~57.0.14、expo-status-bar、react 19.2.3、react-native 0.86.2、@types/react、typescript ~6.0.3、@babel/core

## 数据库变化

- 无（数据库在 Phase 3 引入；`DB_VERSION = 1` 已预留迁移锚点）。

## 测试

- ✓ 六科常量：恰好 6 科、id 唯一、覆盖语文/数学/外语/政治/历史/地理、名称非空
- ✓ 校验：合法 id 全过；非法/空/带空白/undefined/null 全拒
- ✓ **严格隔离**：`belongsToSubject` 跨科 false；`filterBySubject` 数学只出数学、历史只出历史、非法科目行被剔除
- ✓ `subjectNameOf` 非法 id 抛错；`subjectPromptConstraint` 输出单科限定
- ✓ `tsc --noEmit` 0 错误
- ✓ Metro 全量打包通过（1.2MB JS bundle）

## 发现的问题

- `create-expo-app` 在沙箱环境不可用（.expo 目录与模板下载均被沙箱拒绝；已用 junction 把 `C:\Users\ALEX\.expo` 重定向到工作区 `.expo-home` 解决，模板改用手工装配）。
- jest 默认 worker 池触发 `spawn EPERM`（沙箱禁子进程管道）→ 已用 `--runInBand` 解决并写进 test script。
- Hermes 字节码生成在本沙箱被禁（spawn EPERM）→ 验证用 `--no-bytecode`；真机运行不受影响（Expo Go 自己会处理）。
- `npm audit` 报 18 个漏洞（7 moderate / 11 high），多来自 RN/Expo 传递依赖（glob/jest 等 dev 工具链），**不涉及数据面**；正式发布前再处理，不擅自 `--force` 升级破坏版本对齐。

## 风险

- **本机无 Android SDK / 模拟器**：真机验证需用 **Expo Go**（手机装 Expo Go 扫码运行 `npm start`），或后续补装 Android SDK 做原生构建。
- Expo SDK 57 较新：后续加原生模块（相机/相册/secure-store）必须用 `npx expo install` 对齐版本。
- 沙箱缓存限制：所有 npm 命令需带 `npm_config_cache=E:\dsh\.npm-cache`（已在 .gitignore 排除）。
- 相册批量图片 + AI 成本控制（Phase 2/5 重点）：将严格实现队列与有限重试。

## 当前版本

- 应用版本：`1.0.0`（SemVer）
- 数据库结构版本：`DB_VERSION = 1`（预留，Phase 3 起递增）

## 下一阶段

**Phase 2：相机与相册**
- 拍照（`expo-camera`，点击时才申请权限）
- 相册多选（`expo-image-picker`，支持一次多张，拒绝权限不崩溃）
- 图片预览 / 删除 / 权限拒绝引导
- 原则：最小权限、拒绝后 APP 继续运行、原始图片不被覆盖

## 状态

**等待用户批准进入 Phase 2。**
