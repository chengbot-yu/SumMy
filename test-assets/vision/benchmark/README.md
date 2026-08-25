# Vision Benchmark Dataset

用于 DeepSeek Vision 识别质量的离线 benchmark。

## 结构
- `schema.json`：dataset 校验规则
- `dataset.json`：人工确认样本（当前为空，等待人工提供真实脱敏图片）
- `vision-case-template.json`：新增 case 模板

## 原则
- `expected` 必须由人工确认，禁止保存 AI 自动生成结果
- 图片必须是真实脱敏错题图片
- 不修改业务数据库 / 用户流程
