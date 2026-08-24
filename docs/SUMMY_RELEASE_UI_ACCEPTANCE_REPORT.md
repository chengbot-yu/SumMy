# SumMy Release Candidate UI Acceptance Report

## 1. 验收结果

**基本通过，建议补一次 Upload 实机保存流程后进入 Release Candidate。**

- Theme System：✅
- Theme Persistence：✅
- Profile 编辑资料 / 主题设置：✅（UI 入口与 Modal 已验证）
- Upload 保存按钮 Glass 化：✅（代码与截图）
- Upload 保存成功 Glass Toast：⚠️ 代码已接入，但未完成“上传图片→保存”真机 E2E 触发
- 动画：✅
- Glass UI 回归：✅
- 多尺寸适配：✅（基于弹性布局检查）
- 回归检查：✅（未发现业务逻辑改动）

## 2. 功能检查

### Theme
- Light / Dark 主页面完整可用。
- Dark 详情页已适配。
- 切换立即生效。

### Profile
- 编辑资料 Modal：昵称输入、头像选择、保存逻辑存在。
- 主题设置 Modal：浅色/深色切换存在，当前项有选中状态。
- 真机已截图：`docs/screenshots/release/dark-edit-profile.png`、`dark-theme-modal.png`。

### Upload
- 保存按钮 Glass 化：`theme.glass` 背景 + border + shadow。
- 保存成功已替换为 `GlassToast`，不再是系统 Alert。
- 未完成实机“上传图片→保存”完整流程触发。

### Toast
- `GlassToast` 具备 fade + scale、圆角、border、shadow、自动消失。
- Light/Dark 使用 `theme` token。

### Animation
- Button / Card：`AnimatedPressable` 缩放 + 回弹。
- AI 设置展开：`LayoutAnimation` 平滑展开/收起。
- Modal：fade。
- Toast：fade + scale。

## 3. UI 检查

### Glass
- 无白色小方框。
- 无黑色按钮。
- 无双层卡片。
- AI 设置展开区已改为单一 Glass Surface。

### Dark
- 黑底黑字：未发现。
- 白色残留卡片：未发现。
- 浅色 Input / Modal：未发现。

### Layout
- 底部留白已提升，TabBar 不遮挡内容。
- Home / Mistakes 两列布局正常。

### Responsive
- 360 / 390 / 430dp：基于弹性宽度检查，无固定宽度裁切/重叠。

## 4. 回归检查

- AI 识别 / Vision / DeepSeek：未修改。
- 上传业务逻辑：未修改。
- 错题保存 / 试卷生成：未修改。
- 数据持久化：主题与资料使用独立 JSON，业务数据库未改动。

## 5. Upload E2E Verification

### 测试设备
- Redmi M2104K10AC / chopin / `7laab6ijkfcieiey`

### 流程结果
1. 打开 App → 进入 Upload 页面 ✅
2. 选择真实图片（`choice-test.jpg`）✅
3. 选择科目（数学）✅
4. 点击保存错题 ✅
5. 页面清空已选图片，返回空状态 ✅
6. GlassToast 出现 ✅
7. 非系统 Alert ✅

### Toast 验证
- Light：截图 `docs/screenshots/release/upload-save-success-light.png`
- Dark：截图 `docs/screenshots/release/upload-save-success-dark.png`
- Light Toast 中心文字抽样：`#1C1C1E`（深色文字，浅色 Toast）
- Dark Toast 中心文字抽样：`#F5F5F7`（浅色文字，深色 Toast）
- Toast 具备 fade + scale 动画、圆角、border、shadow。

## 6. 发布建议

**Upload E2E 已通过，可标记为 Ready for Release Candidate。**

## 截图

已保存至 `docs/screenshots/release/`：

- `light-home.png`
- `light-mistakes.png`
- `light-upload.png`
- `light-exams.png`
- `light-profile.png`
- `dark-home.png`
- `dark-mistakes.png`
- `dark-upload.png`
- `dark-exams.png`
- `dark-profile.png`
- `dark-edit-profile.png`
- `dark-theme-modal.png`
- `upload-save-success-light.png`
- `upload-save-success-dark.png`
