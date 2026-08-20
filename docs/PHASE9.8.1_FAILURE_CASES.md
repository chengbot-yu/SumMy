# Phase 9.8.1 Failure Cases

> 仅记录失败样本，不提供修复方案。
> 数据来源：Phase 9.8 Golden Benchmark 真实运行 + Phase 9.7 全链路压测记录。

## 1. Golden Benchmark 失败样本

| 图片名称 | 期望结果 | Vision 实际结果 | 错误类型 | 是否属于模型能力问题 |
| --- | --- | --- | --- | --- |
| `test-assets/vision/choice-test.jpg` | subject=math, questionType=choice, questionText 非空 | subject=japanese, questionType=other, questionText 为空 | Vision 模型识别问题（科目/题型/题干） | 是 |

## 2. Phase 9.7 全链路记录（非 Golden 直接失败，但属于可靠性风险）

| 图片名称 | 期望结果 | 实际结果 | 错误类型 | 是否属于模型能力问题 |
| --- | --- | --- | --- | --- |
| 全部 4 张真实图片 | quality 通过 | quality 全部 `poor` / 不通过 | quality 规则问题 | 否（规则/环境问题） |
| 全部 4 张真实图片 | consensus 可修正 | 副模型不可用，未产生实际修正 | consensus 环境问题 | 否 |
| `test-assets/vision/japanese-question-01.jpg` | 元数据稳定 | 历史运行中 confidence/answerSource 缺失，兜底为 0/unknown | Vision 模型能力问题 | 是 |

## 3. 数据缺口（非失败，但限制验证范围）

- 数学填空题：无真实图片。
- 语文阅读 / 古诗文：无真实图片。
- 英语阅读 / 选择题：无真实图片。
- 日语手写答案：无独立真实图片。

> 本文件仅记录，不包含任何修复建议或代码改动。
