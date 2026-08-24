# SumMy Final Release Visual Fix + Asset Verification Report

## 1. Home 搜索框调整

- 文件：`src/screens/HomeScreen.tsx`
- 修改：搜索 GlassCard 增加 `marginTop: 24`，并保持 `marginBottom: 28`
- 效果：搜索框与上方“今日学习”卡片距离增大，同时与下方快捷入口卡片保留足够间距
- 未改变卡片结构、未新增内容

## 2. Icon 问题原因

- 现象：Release APK 桌面图标未显示新 SumMy 图标
- 原因：`android/app/src/main/res/mipmap-*/` 仍使用旧 `.webp` 图标资源；仅更新 `assets/icon.png` 不会自动替换 Android 原生 mipmap
- 处理：将 `mipmap-mdpi/hdpi/xhdpi/xxhdpi/xxxhdpi` 中的 `ic_launcher`、`ic_launcher_round`、`ic_launcher_foreground`、`ic_launcher_monochrome` 替换为新的 SumMy 图标 PNG（按密度缩放）
- 重新构建 Release APK

## 3. Splash 问题原因

- 现象：冷启动 Splash 未显示新图片
- 原因：Android 原生 `splashscreen_logo.png` 需要同步更新；仅修改 Expo `app.json` splash 配置不会自动更新已存在的 `android/` 原生资源
- 处理：`drawable-mdpi/hdpi/xhdpi/xxhdpi/xxxhdpi/splashscreen_logo.png` 已替换为新的 SumMy Splash 图标
- 重新构建 Release APK

## 4. 真机验证结果

- 设备：Redmi M2104K10AC / `7laab6ijkfcieiey`
- 卸载旧 App：✅
- 安装新 APK：✅
- 桌面图标截图：`docs/screenshots/final-release-v2/launcher-icon.png`
- 冷启动 Splash 截图：`docs/screenshots/final-release-v2/splash.png`（中心色 `#303030`，非白屏）
- Home 截图：`docs/screenshots/final-release-v2/home.png`
- Upload 保存成功 Toast 截图：`docs/screenshots/final-release-v2/upload-toast.png`

## 5. 工程验证

- `npm run typecheck`：通过
- `assembleRelease`：**BUILD SUCCESSFUL**
- 未修改 API / AI / 数据库 / 上传逻辑 / UI 设计
