# SumMy

SumMy 是一款本地优先的 AI 错题本 App。

- 错题数据全部保存在本地
- 错题图片本地保存
- 用户自行提供 AI API Key（BYOK）
- App 直接调用用户配置的 AI Provider
- SumMy 不提供 AI 中转服务器

## 核心特点

- **Local First**：错题、图片、配置全部留在本机
- **BYOK**：Bring Your Own Key，用户使用自己的 AI API Key
- **OpenAI Compatible**：支持 DeepSeek、Qwen DashScope、OpenAI Compatible、中转站
- **数据隐私**：不上传用户数据到 SumMy 服务器

## 功能

- 拍照 / 选择图片识别错题
- AI 分析错题原因
- 错题整理与分类
- 生成试卷

## AI 配置说明

在 App 的「我的 → AI 设置」中填写：

- Base URL
- API Key
- Model

支持 Provider：

- DeepSeek：`https://api.deepseek.com`
- Qwen DashScope：`https://dashscope.aliyuncs.com/compatible-mode/v1`
- OpenAI Compatible / 中转站：按服务商提供

API Key 使用系统安全存储保存，不会写入日志或 Git。

## 隐私说明

- SumMy 不收集用户错题
- 不上传数据到 SumMy 服务器
- AI 请求直接发送到用户选择的 Provider
- 用户自行承担 AI API 费用

## 开发运行

```bash
npm install
npm run start
```

可选：运行测试

```bash
npm run typecheck
npm test
```

## Server

`server/` 目录已标记为 DEPRECATED，App 运行不需要 server。
