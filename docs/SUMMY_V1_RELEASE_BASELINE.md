# SumMy v1.0.0 Release Baseline

## 版本信息

- App 名称：SumMy
- versionName：1.0.0
- versionCode：1
- Package：com.alex110.aiwrongquestion
- 当前 commit：`b6f9abd`（Fix Android splash resource mismatch and verify on device）

## 构建产物

- APK：`E:\SumMy\android\app\build\outputs\apk\release\app-release.apk`
- 文件大小：约 115.9 MB（115,864,376 bytes）
- 构建时间：2026-08-24 10:33:29

## 已验证功能

- ✅ Light / Dark Theme 切换
- ✅ Theme 持久化
- ✅ Profile 编辑资料（昵称 / 头像）
- ✅ Upload 图片选择 → 保存错题 → GlassToast
- ✅ Home / Mistakes / Upload / Exams / Profile 无崩溃
- ✅ 新 SumMy App Icon
- ✅ 新 Splash 启动页
- ✅ 冷启动进入首页正常

## 已知限制

1. 未接入正式 Crash 上报 / 日志采集。
2. 部分二级页面（AIProviderManager 等）深色模式已适配，但未进行长时间稳定性观察。
3. 图片上传 / AI 识别耗时依赖后端服务，Beta 阶段需记录真实网络表现。
4. 当前为本地 Release 构建，未生成 AAB / 未上架。
