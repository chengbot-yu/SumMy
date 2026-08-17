# Phase 2 开发报告 —— 相机与相册

> 状态：**已完成，等待用户批准进入 Phase 3**。
> 日期：Phase 2 收尾日；应用版本：1.0.0（未升版本号，仅功能变更）。
> 项目根：`E:\dsh\proj`（Git 仓库，基于 Phase 1 末状态增量开发）。

---

## 本阶段目标回顾

> Phase 2：拍照 + 相册多选 + 图片预览 + 图片删除 + 权限处理。**暂不接 AI / 数据库 / OCR。**

---

## 完成

- ✓ **拍照功能**：`expo-image-picker.launchCameraAsync`，用户点击「📷 拍照」时按需申请相机权限（不启动时申请），权限通过后拉起系统相机，拍摄成功返回图片；取消/失败均有处理，App 不崩溃。
- ✓ **相册多选**：`expo-image-picker.launchImageLibraryAsync`，`allowsMultipleSelection: true`，`selectionLimit: 0`（= 系统支持的最大值，不人为设小上限）；一次可选多张，无默认上限。
- ✓ **图片预览**：选中图片以 3 列缩略图网格（FlatList numColumns=3）显示；每张图带「×」删除按钮；已选数量实时展示。
- ✓ **图片删除**：点击缩略图上的 × 即可删除单张，其余图片不受影响；「清空」按钮可一次清空。
- ✓ **追加图片**：可多次点击拍照/相册，后续选择**追加到已有列表**（不覆盖）；按 URI 去重，同一张图片不会重复加入。
- ✓ **权限处理（三种情况）**：
  - 允许 → 正常使用；
  - 拒绝（非永久）→ 友好提示，安全返回页面；
  - 永久拒绝（系统不再弹窗）→ 提示用户前往系统设置开启「相机/照片」权限，App 不崩溃；
  - 用户取消 → 不提示错误，正常返回。
- ✓ **最小权限**：App 启动不申请任何权限；`microphonePermission: false`（Expo 相机插件配置，本阶段不需要麦克风）；Android 只申请 `CAMERA` + `READ_MEDIA_IMAGES`。
- ✓ **原始图片保护**：选择后只保留 file:// URI，不修改原图、不裁剪、不生成缩略图文件；预览由 RN Image 按需渲染缩放，原图不被触碰。
- ✓ **图片内存与性能**：状态只存 URI + 元数据（不把图片二进制放进 JS state）；FlatList 虚拟化渲染长列表；避免重复读文件（URI 去重）。
- ✓ **Phase 1 回归**：`src/core/subjects.ts`（六科隔离）**零改动**；六科常量 13 项测试全部通过。
- ✓ **TypeScript `tsc --noEmit` 零错误**。
- ✓ **Metro 全量打包通过**（1.2MB JS bundle）。
- ✓ **Expo config 校验通过**：plugins（expo-camera / expo-image-picker）、iOS infoPlist 权限描述、Android permissions 全部正确解析。
- ✓ **Git 状态清晰**，Phase 2 变更独立于 Phase 1。

## 修改文件

- `app.json`：新增 expo-camera / expo-image-picker 插件配置；iOS infoPlist 增加 NSCameraUsageDescription / NSPhotoLibraryUsageDescription；Android permissions 增加 CAMERA / READ_MEDIA_IMAGES；`microphonePermission: false`。
- `package.json`：dependencies 增加 `expo-camera`、`expo-image-picker`；devDependencies 未变。
- `package-lock.json`：lockfile 更新（8 新增传递依赖）。
- `src/screens/UploadScreen.tsx`：Phase 1 占位 → 完整接入拍照/相册/预览/删除/追加/确认逻辑。
- `src/features/upload/types.ts`（新增）：SelectedImage / ImagePickerOutcome 类型。
- `src/features/upload/imageSelection.ts`（新增）：图片选择纯逻辑层（append/remove/clear/去重/防御性校验）。
- `src/features/upload/permissions.ts`（新增）：相机/相册权限查询与请求封装。
- `src/features/upload/picker.ts`（新增）：拍照/相册选择统一结果封装（权限+选择+取消+异常全部类型化）。
- `src/features/upload/__tests__/imageSelection.test.ts`（新增）：图片选择纯逻辑单测。
- `src/features/upload/__tests__/picker.test.ts`（新增）：picker 权限/取消/异常流程测试（mock expo 原生模块）。

## 新增依赖

- `expo-camera` 57.0.3（SDK 57 对齐版本）
- `expo-image-picker` 57.0.11（SDK 57 对齐版本）
- 传递依赖新增：`expo-camera` 相关 native 模块（8 个 packages）

## 权限方案

- **相机**：点击「拍照」→ 先检查 `getCameraPermissionsAsync`（不弹窗）→ 未授权则 `requestCameraPermissionsAsync` → 允许/拒绝/永久拒绝三态处理。
- **相册**：点击「相册」→ 先检查 `getMediaLibraryPermissionsAsync`（不弹窗）→ 未授权则 `requestMediaLibraryPermissionsAsync` → 允许/拒绝/永久拒绝三态处理。
- **最小权限**：App 启动**不**申请任何权限；只在用户主动触发时才请求；`microphonePermission: false`（Expo Camera 插件配置）；Android 只声明 `CAMERA` + `READ_MEDIA_IMAGES`。
- **Expo Go 注意**：Expo Go 自身管理权限弹窗，首次使用时会先请求 Expo Go 的权限，再由宿主系统提示；最终效果一致。

## 测试

### Phase 1 回归
- ✓ 六科常量（4 项）：六科唯一、 id 唯一、覆盖六科、名称非空
- ✓ 校验（3 项）：合法 id、非法 id、isSubjectName
- ✓ 严格隔离（5 项）：toSubjectId 非法丢弃、belongsToSubject 跨科 false、filterBySubject 不混、非法行剔除、subjectNameOf 抛错、prompt 约束
- **13 项全部通过，Phase 1 零回归**

### Phase 2 新增（32 项）
- imageSelection（19 项）：
  - uri 校验（合法/非法/空/空白/null/undefined）
  - toSelectedImage（合法/非法输入）
  - 追加：单张、多张、追加不覆盖、去重、非法项丢弃
  - 删除：单张、无此项幂等、删完清空
  - 清空 / countBySource
  - 边界：0 张、30 张批量、追加后 35 张、非法 URI 不入列
- picker（13 项）：
  - 拍照：已授权、未授权→允许、拒绝（非永久）、永久拒绝、用户取消、相机异常、非法 URI 返回 error
  - 相册：已授权、拒绝（非永久）、永久拒绝、用户取消、选择失败、空 assets、含非法 URI 时只保留合法项

**合计 45 项全部通过。**

### 验证
- ✓ `tsc --noEmit` 零错误
- ✓ Metro `expo export --platform android --no-bytecode` 打包通过（1.2MB JS bundle）
- ✓ `expo config --type public` 解析正确

## 真机验证

⚠️ **本开发环境无法直接操作真机**（无 adb、无连接手机、无 Android 模拟器）。Metro 可在本机启动（localhost:8081），用户可在同一 Wi-Fi 下用手机 **Expo Go** 扫码运行。

**以下验证清单需用户在真机上执行**（结果不计入开发方验证，见下方说明）：

1. 打开 Expo Go，扫码连接 `npm start` 显示的二维码
2. 进入「上传」Tab
3. 首次点击「📷 拍照」→ 系统应弹出相机权限请求 → 允许 → 拍一张照片 → 返回页面，缩略图出现
4. 点击同一张缩略图的「×」→ 图片被删除，列表回到空
5. 再次点击「📷 拍照」→ 取消拍照（按返回键）→ 无报错，正常回到页面
6. 点击「🖼 相册（多选）」→ 首次应弹出相册权限请求 → 允许 → 一次选择 3~5 张图片 → 返回，缩略图网格全部显示
7. 再次点击「🖼 相册（多选）」→ 再选 2~3 张 → 追加到已有列表（不覆盖，不重复）
8. 删除其中 1~2 张图片 → 列表数量正确减少，其他图片不受影响
9. 点击「清空」→ 所有图片被清空，回到空状态提示
10. 将 App 切到后台 → 回到前台 → 上传页面状态保持（若 Expo Go 保活）
11. 在系统设置里关闭相机/相册权限 → 回到 App，再点拍照/相册 → 应提示权限被拒绝，App 不崩溃
12. 直接拒绝权限（非永久）→ App 正常回到上传页，有提示

> **说明**：以上是结构化验证清单。Metro 服务器已在本机可启动，用户扫码即可执行这些测试。

## 发现的问题

- `expo-camera` 57 的权限 API 只通过 `Camera.requestCameraPermissionsAsync()` 命名空间导出（非顶层独立导出），与旧版教程不同 → 已用 `Camera.Camera` 命名空间方式解决，TS 类型正确。
- Expo Go 首次使用时会先请求 Expo Go 本身的权限（iOS 上常见），然后才是系统权限；这不影响本软件逻辑，但用户可能需要允许两次（Expo Go + 系统）。

## 未解决风险

- **真机验证依赖用户执行**：当前开发环境无法直接运行真机，Phase 2 功能需用户自行扫码验证（Metro 已确认可启动）。
- 相册 `selectionLimit: 0` 在 Android 上由系统控制（理论上不限）；iOS 14+ 不限但个别老旧版本可能有系统限制——已如实记录。
- 后续 Phase 3 接入数据库时，图片持久化路径需要与 `SelectedImage.uri` 衔接，确保错题保存时原图路径正确。

## 当前版本

- 应用版本：`1.0.0`（Phase 2 为功能增量，未升版本号）
- 数据库结构版本：`DB_VERSION = 1`（不变，Phase 3 起递增）

## Git

```
xxxxxx  Phase 2: 相机与相册（拍照/相册多选/预览/删除/追加/权限处理/最小权限配置）
```
（commit hash 在提交后补充）

## 下一阶段

**Phase 3：本地错题数据库**
- 错题表结构（含科目字段、图片路径、题目/答案/解析等字段）
- expo-sqlite 数据库初始化（WAL 模式）
- 数据库迁移机制（DB_VERSION 递增，禁止删库）
- 错题保存（图片 URI 存入文档目录，表中存相对路径）
- 错题列表查看 / 删除 / 编辑
- 六科分类查询

## 状态

**等待用户批准进入 Phase 3。**
