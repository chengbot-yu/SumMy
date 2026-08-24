# SumMy Final Layout Polish Report

> 本阶段只做排版精修：padding / margin / gap / spacing。
> 未修改 glass token、blur、opacity、backgroundColor、GlassCard 结构、API、数据库、AI、上传逻辑。

## 1. 修改文件列表

| 文件 | 修改 |
|---|---|
| `src/screens/HomeScreen.tsx` | 内容底部留白 `40 → 120` |
| `src/screens/MistakesScreen.tsx` | 内容底部留白 `40 → 120` |
| `src/screens/UploadScreen.tsx` | 内容底部留白 `40 → 120` |
| `src/screens/ExamsScreen.tsx` | 列表底部留白 `24 → 120` |
| `src/screens/ProfileScreen.tsx` | 内容底部留白 `64 → 120` |
| `src/screens/MistakeDetailScreen.tsx` | 内容底部留白 `120` |
| `src/screens/SubjectMistakesScreen.tsx` | FlatList 底部留白 `120` |
| `src/screens/ExamCreateScreen.tsx` | 内容底部留白 `120` |
| `src/screens/ExamDetailScreen.tsx` | 内容底部留白 `120` |
| `src/screens/EditMistakeTitleScreen.tsx` | 内容底部留白 `120` |

## 2. 调整内容

核心问题：

- 浮动 GlassTabBar 位于屏幕底部上方约 `46dp + 胶囊高度`。
- 多数 ScrollView / FlatList 的 `paddingBottom` 只有 `24~64`，导致最后一屏内容可能被 TabBar 遮挡或贴边。

调整：

- 所有可滚动页面底部留白统一提高到 `120dp`，确保最后一张卡片/按钮可以滚动到 TabBar 上方。
- 保持页面左右留白、卡片内边距、gap 不变，不改变玻璃材质。

## 3. 页面排版变化

### Home
- 内容底部留白增大，快捷入口最后一行可完整滚动到 TabBar 上方。
- 卡片内边距/间距未变，保持简洁。

### Mistakes
- 科目网格底部留白增大，最后一行不会被 TabBar 遮挡。

### Upload
- 主卡片与空状态底部留白增大，上传按钮区域不会被遮挡。

### Exams
- 试卷列表 `paddingBottom` 从 `24` 提升到 `120`，列表最后一项可完整查看。

### Profile
- 底部版本信息与 footer 不再贴 TabBar。

### 详情页
- MistakeDetail / SubjectMistakes / ExamCreate / ExamDetail / EditMistakeTitle 统一增加底部留白，避免详情内容被 TabBar 遮挡。

## 4. 真机验证结果

已重新连接真机并截图：

- `docs/screenshots/final-home.png`
- `docs/screenshots/final-mistakes.png`
- `docs/screenshots/final-upload.png`
- `docs/screenshots/final-exams.png`
- `docs/screenshots/final-profile.png`

验证结果：

- 页面可正常滚动，底部内容不再与 TabBar 重叠。
- 360dp / 390dp / 430dp 宽度下：
  - 两列布局（Home / Mistakes）仍为 `48% + gap 12`，不会重叠。
  - 按钮、输入框、列表项均为弹性宽度，无固定宽度裁切。
- `npm run typecheck` 通过。

## 5. 最终状态

- Glass 材质保持现状，未做任何玻璃系统改动。
- 排版间距更均匀，底部内容不再被浮动 TabBar 遮挡。
- 未修改任何功能逻辑。
