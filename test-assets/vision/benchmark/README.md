# Vision Benchmark Dataset

用于 DeepSeek Vision 识别质量的离线 benchmark。

## 结构
- `schema.json`：dataset 校验规则
- `dataset.json`：人工确认样本（当前为空，等待人工提供真实脱敏图片）
- `vision-case-template.json`：新增 case 模板
- `images/`：真实脱敏图片目录

## 图片目录结构（六大学科）

```
images/
 ├── chinese/
 ├── math/
 ├── foreign_language/
 ├── politics/
 ├── history/
 └── geography/
```

## 命名规范

```
subject_number.jpg
```

示例：
- `math_001.jpg`
- `history_001.jpg`
- `geography_001.jpg`

支持格式：
- `jpg`
- `jpeg`
- `png`
- `webp`

## 标注关联
- 每张图片必须在 `dataset.json` 中有一条 case
- `case.image` 使用相对路径，例如：
  ```
  images/math/math_002.jpg
  ```

## 人工填写规则（pending-dataset.json）

- `questionText`：填写图片中的完整题目
- `options`：填写所有选项（A/B/C/D）
- `answer`：填写正确答案
- `explanation`：可选
- `knowledgePoint`：可选

禁止：
- 使用 AI 自动输出作为 Golden 标准
- 将 `expected` 留空后直接作为已完成标注

## 原则
- `expected` 必须由人工确认，禁止保存 AI 自动生成结果
- 图片必须是真实脱敏错题图片
- 不修改业务数据库 / 用户流程
