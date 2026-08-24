# SumMy App Icon + Splash Screen Replacement Report

## 1. 修改文件

- `app.json`
  - 新增 `splash` 配置：`./assets/splash.png`
  - 支持 Light `#FFFFFF` / Dark `#1C1C1E` 背景
  - `userInterfaceStyle` 调整为 `automatic`
- `assets/icon.png`
  - 替换为新的 SumMy 图标（1024x1024）
- `assets/android-icon-foreground.png`
  - 替换为新的 SumMy 图标（1024x1024）
- `assets/splash.png`
  - 新增启动页资源
- Android 原生 `splashscreen_logo.png`
  - 已同步更新 mdpi / hdpi / xhdpi / xxhdpi / xxxhdpi 五档分辨率（android 目录未纳入 git 跟踪）

## 2. 新资源路径

- App Icon：`assets/icon.png`（1024x1024）
- Android Adaptive Foreground：`assets/android-icon-foreground.png`（1024x1024）
- Splash：`assets/splash.png`（1179x2096）
- Native Splash Logo：`android/app/src/main/res/drawable-*/splashscreen_logo.png`

## 3. Icon 验证结果

- 新图标尺寸：1024x1024
- 桌面图标使用 `assets/icon.png`
- Android adaptive icon 使用 `android-icon-foreground.png` + 背景/单色资源
- 未改变 App 名称（SumMy）、版本号（1.0.0）、包名

## 4. Splash 验证结果

- `app.json` 已配置 `splash.image = ./assets/splash.png`
- Light 背景 `#FFFFFF`，Dark 背景 `#1C1C1E`
- Android 原生 `splashscreen_logo.png` 五档密度已同步更新
- 当前未连接真机，未执行冷启动视觉截图验证

## 5. 工程验证

- `npm run typecheck`：通过
- `app.json` JSON 解析：通过
- Release 配置：未改变版本号 / 包名 / API / 数据库 / AI / 业务代码

## 6. 说明

- 由于未连接真机，桌面图标与 Splash 的实际视觉显示需在下次真机连接时确认。
- Android 原生资源已更新，但如需纳入版本管理，需确认 `android/` 是否被项目 git 跟踪。
