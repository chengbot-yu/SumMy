# Vision Risk Report

> 生成时间：2026-08-20T10:16:45.246Z

总测试：1 | 高风险：1 | 污染：0

## High Risk Cases

### math-calculation-001.jpg

问题：
- Vision: questionType=choice
- Expected: calculation

错误详情：
- FALSE CHOICE：主观题被误判为选择题

原因：
- structureConfidence 低（或未设置）
- questionTypeConfidence 低
- provider disagreement（若启用共识）

修复建议：
- 检查该图片的版面结构分析是否识别正确
- 确认数学主观题强制保护是否生效
- 必要时在 metadata 中标记 riskLevel=high 以重点回归

## Student Answer Pollution

无答案污染用例。

---
> 本报告仅用于分析与回归，不自动修改识别结果。