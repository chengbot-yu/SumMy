# Golden Dataset Intake

本目录用于暂存待加入 Golden Dataset 的真实脱敏图片与标注 JSON。

## 使用流程

1. 将脱敏真实图片放入本目录，命名规则：
   ```text
   {subject}-{type}-{seq}.jpg
   ```
   示例：
   - `math-fill-001.jpg`
   - `japanese-choice-001.jpg`
   - `chinese-reading-001.jpg`
   - `english-choice-001.jpg`

2. 为每张图片创建同名 JSON 标注文件：
   ```text
   math-fill-001.jpg  →  math-fill-001.json
   ```

3. JSON 内容为单个 Golden case，示例：

   ```json
   {
     "id": "math-fill-001",
     "imagePath": "test-assets/vision/golden/intake/math-fill-001.jpg",
     "subject": "math",
     "questionType": "fill_blank",
     "category": "math-fill",
     "questionCount": 1,
     "expectsQuestionText": true,
     "expectsAnswer": true,
     "notes": "数学填空题"
   }
   ```

4. 运行检查：

   ```bash
   npx tsx server/src/vision/benchmark/runGoldenIntakeCheckCli.ts
   ```

   检查项：
   - 新增图片是否都有对应 JSON
   - 标注是否合法
   - 图片是否存在
   - 合并后 coverage 变化

5. 检查通过后，由人工将图片移动到 `test-assets/vision/` 并将 case 合并进 `dataset.json`，同时更新 `coverage-plan.json`。

## 约束

- 不生成伪造图片。
- 不自动修改人工标注。
- 本目录只作为暂存与检查区。
