> 生成时间：2026-08-19T09:51:21.210Z
> 生成方式：规则分类评估（未调用真实 DeepSeek，未修改任何错题数据）
# AI 分析 Benchmark 报告（Phase 8.1）

- 总用例：12

## 总体准确率

| 指标 | 数值 |
| --- | --- |
| 错误类型准确率 | 100% |
| 知识点准确率 | 100% |
| 解析质量（平均） | 90% |
| 避免方法质量（平均） | 80% |
| 推荐质量（平均） | 80% |

## 六科分类统计

| 学科 | 用例数 | 正确 | 准确率 |
| --- | --- | --- | --- |
| chinese | 2 | 2 | 100% |
| foreign | 1 | 1 | 100% |
| geography | 1 | 1 | 100% |
| history | 1 | 1 | 100% |
| math | 6 | 6 | 100% |
| politics | 1 | 1 | 100% |

## 错误类型混淆矩阵（期望 → 实际）

| 期望类型 | 实际类型 | 次数 |
| --- | --- | --- |
| CALCULATION_ERROR | CALCULATION_ERROR | 2 |
| CARELESS_ERROR | CARELESS_ERROR | 2 |
| KNOWLEDGE_GAP | KNOWLEDGE_GAP | 2 |
| METHOD_ERROR | METHOD_ERROR | 1 |
| MISCONCEPTION | MISCONCEPTION | 3 |
| READING_ERROR | READING_ERROR | 1 |
| UNKNOWN | UNKNOWN | 1 |

## 高风险案例（需人工复核）

无。

## 改进建议

- 错误类型准确率良好（>=80%），保持现有信号与权重，可继续扩充用例覆盖。
- 全部用例分类正确，无需人工复核。
