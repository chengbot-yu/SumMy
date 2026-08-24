# SumMy Release Build Report

## 1. 构建环境

- 系统：Windows
- Java：OpenJDK 17.0.20
- Android SDK：`%LOCALAPPDATA%\Android\Sdk`
- 项目：Expo SDK 57 / React Native 0.86.2
- 构建方式：本地 Gradle `assembleRelease`

## 2. 构建命令

```bash
cd android
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat assembleRelease --no-daemon
```

## 3. 输出文件位置

- 未生成 APK / AAB。
- 构建在 CMake/ninja 阶段失败。

## 4. Build 状态

**FAILED**

失败信息：

```text
ninja: error: manifest 'build.ninja' still dirty after 100 tries
BUILD FAILED in 2m 21s
```

伴随大量 CMake 警告：

```text
The object file directory ... has 200/205 characters.
The maximum full path to an object file is 250 characters.
This build may not work correctly.
```

原因：项目位于 `E:\dsh\proj`，且使用 pnpm 的深层 `node_modules/.pnpm/...` 路径，导致 Android CMake/ninja 在 Windows 下遇到路径长度与 manifest 写入问题。

## 5. 真机安装测试结果

- 未执行：没有可安装的 Release APK。

## 6. 已知问题

1. Android Release 本地构建在 Windows + pnpm 长路径下失败。
2. 建议改用：
   - EAS Build（云构建），或
   - 将项目复制到更短路径（如 `C:\proj`）后重新构建，或
   - 调整 Gradle/CMake 输出目录以缩短路径。
3. App 显示名称已配置为 `SumMy`（`app.json` + Android `strings.xml`），已提交 `app.json` 变更。

## 7. 结论

**RELEASE BUILD FAILED — 当前无法生成正式 APK/AAB。**
