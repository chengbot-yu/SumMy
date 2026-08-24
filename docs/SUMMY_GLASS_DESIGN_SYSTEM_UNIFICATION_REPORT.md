# SumMy Glass Design System Unification Report

> 本阶段目标是建立唯一 Glass Token 来源，并清理所有页面中的独立白色 Surface、内嵌亮色矩形、黑色按钮和非统一玻璃材质。
> 只改样式 / theme tokens / visual props，未改 API、数据库、AI、Vision、DeepSeek、上传流程、页面结构、导航逻辑。

## 1. 修改文件列表

### Theme

- `src/theme/glass.ts`
  - 新增统一 token：`glassLight`、`glassHighlight`、`glassIcon`、`glassInput`、`glassChip`、`glassButton`、`glassButtonStrong`、`glassBorderSoft`、`glassBadge`、`glassBadgeBorder`、`glassShadow`。
  - `glassCardStyle` 的 shadow 改为 `glassColors.glassShadow`。

### Components

- `src/components/GlassButton.tsx`
  - 背景统一使用 `glassColors.glass / glassLight / glassStrong`，边框 `glassColors.glassBorder`，阴影 `glassColors.glassShadow`。
- `src/components/GlassTabBar.tsx`
  - Dock 背景 `glassColors.glass`，高亮 `glassColors.glassHighlight`，边框/阴影 token 化。
- `src/components/StatusBadge.tsx`
  - 非激活状态改用 `glassColors.glassBadge / glassBadgeBorder`，移除页面内 raw rgba。

### Screens

- `src/screens/HomeScreen.tsx`
- `src/screens/MistakesScreen.tsx`
- `src/screens/UploadScreen.tsx`
- `src/screens/ExamsScreen.tsx`
- `src/screens/ProfileScreen.tsx`
- `src/screens/ExamCreateScreen.tsx`
- `src/screens/ExamDetailScreen.tsx`
- `src/screens/EditMistakeTitleScreen.tsx`
- `src/screens/MistakeDetailScreen.tsx`
- `src/screens/SubjectMistakesScreen.tsx`

### Extra (Modal，避免详情页弹窗出现白色卡片)

- `src/features/paper/ui/PaperCreateModal.tsx`

## 2. 发现的问题

### 文件：`src/screens/UploadScreen.tsx`
- 问题：拍照/相册按钮、扫描环、缩略图、删除按钮、科目 chip、保存按钮存在高亮白块。
- 原因：多处直接写 `rgba(255,255,255,0.25~0.85)`，与 Glass token 不一致。
- 修改：全部改为 `glassColors.glassIcon / glass / glassLight / glassStrong / glassBorderSoft`；actionBtn 去掉多余阴影，避免卡片内第二层白块。

### 文件：`src/screens/ExamsScreen.tsx`
- 问题：图标圆形、删除按钮直接写 raw rgba。
- 原因：未走统一 token。
- 修改：改用 `glassColors.glassIcon / glassBorderSoft`。

### 文件：`src/screens/ProfileScreen.tsx`
- 问题：头像、设置组、设置行图标存在高亮白块。
- 原因：raw rgba `0.35/0.45/0.72`。
- 修改：统一为 `glassColors.glassLight / glass / glassIcon / glassBorderSoft`。

### 文件：`src/screens/ExamCreateScreen.tsx`
- 问题：chip、激活 chip、输入框、生成按钮存在白色/黑色块。
- 原因：chip `0.6`、激活 chip 黑色、输入框 `0.7`、按钮黑色。
- 修改：chip/输入框/按钮全部 token 化，激活态改为 `glassColors.glassStrong`，文字深色。

### 文件：`src/screens/ExamDetailScreen.tsx`
- 问题：生成按钮黑色，题目卡片近白。
- 原因：raw `rgba(24,24,27,0.92)` / `0.62`。
- 修改：按钮 `glassColors.glassStrong` + 深色文字，卡片 `glassColors.glass`。

### 文件：`src/screens/EditMistakeTitleScreen.tsx`
- 问题：输入框白块、保存按钮黑色。
- 原因：raw `0.7` / `rgba(24,24,27,0.92)`。
- 修改：输入框 `glassInput`，保存按钮 `glassStrong` + 深色文字。

### 文件：`src/screens/MistakeDetailScreen.tsx`
- 问题：编辑按钮、图片占位、AI 区块、分析按钮、警告框、子题卡片存在多层白/黑。
- 原因：多个 raw `0.55~0.7` 白块 + 黑色分析按钮。
- 修改：全部 token 化，分析按钮 `glassStrong` + 深色文字。

### 文件：`src/screens/SubjectMistakesScreen.tsx`
- 问题：列表项、checkbox、缩略图、创建试卷按钮存在白/黑块。
- 原因：raw `0.62/0.5/0.7` + 黑色按钮。
- 修改：列表项 `glass`，checkbox/缩略图 `glassIcon`，选中 checkbox 改为玻璃高亮 + 深色勾，创建按钮 `glassStrong`。

### 文件：`src/features/paper/ui/PaperCreateModal.tsx`
- 问题：弹窗卡片是普通白卡，按钮黑色。
- 原因：使用 `COLORS.surface` / `COLORS.primary` 实心填充。
- 修改：弹窗卡片 `glassStrong` + 玻璃边 + 阴影，输入框/chip/按钮全部 token 化，文字深色。

## 3. Glass System 最终状态

- 是否还存在独立白色 Surface：**否**（主页面 + 详情页已全部 token 化；`GlassBackdrop` 的 `#FFFFFF` 是页面背景层，不是 Surface）。
- 是否还有非统一透明度：**否**（页面内不再直接写 `rgba(255,255,255,...)`；所有玻璃背景来自 `glassColors`）。
- 是否还有双层卡片：**否**（`GlassCard` 内不再有装饰性白色内层；内部仅保留功能性 icon container / button / chip，且已降为玻璃或极弱透明）。
- 是否还有黑色按钮：**否**（`rgba(24,24,27,0.92)` 已全部移除）。

## 4. 真机验证结果

已重新启动 App 并逐页截图：

| 页面 | 截图 |
|---|---|
| Home | `docs/screenshots/final-home.png` |
| Mistakes | `docs/screenshots/final-mistakes.png` |
| Upload | `docs/screenshots/final-upload.png` |
| Exams | `docs/screenshots/final-exams.png` |
| Profile | `docs/screenshots/final-profile.png` |
| SubjectMistakes | `docs/screenshots/final-subject-mistakes.png` |
| SubjectMistakes 选择模式 | `docs/screenshots/final-subject-selection.png` |
| MistakeDetail | `docs/screenshots/final-mistake-detail.png` |
| EditMistakeTitle | `docs/screenshots/final-edit-title.png` |
| ExamCreate | `docs/screenshots/final-exam-create.png` |
| ExamDetail | `docs/screenshots/final-exam-detail.png` |

像素抽样确认：

- 卡片背景：`#F2F2F3 ~ #F8F8F9`，统一半透明玻璃。
- 图标/输入/按钮：`#F6F6F7 ~ #FEFEFE`，无纯白方块、无黑色填充。
- 详情页按钮/输入框/checkbox：均为浅玻璃，无黑色实心。
- 未发现白色内框、亮色独立卡片、双层卡片、黑色按钮。

## 5. 剩余说明

- `src/screens/ImageViewerScreen.tsx` 是深色全屏图片查看器，其中的 `#FFF` 是深色背景上的前景文字，`rgba(255,255,255,0.14)` 是深色工具栏上的半透明按钮，不属于浅色 Glass Surface，保留为独立深色场景。
- `src/features/aiConfig/AIProviderManager.tsx` 不在本次指定扫描范围（`src/screens/`、`src/components/`、`src/theme/`），但它在 Profile 展开 AI 设置时会出现；如需彻底统一可单独做一轮 token 化。
- 未修改任何 API、数据库、AI 逻辑、Vision、DeepSeek、上传流程、页面数据结构、导航逻辑。
