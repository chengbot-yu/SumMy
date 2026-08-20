# VISION_MATH_SUBJECTIVE_REPORT.md —— 数学主观题识别优化报告

> 阶段2 完成。生成时间：2026-08-22

## 目标

提高数学大题 studentWork 完整率和 studentAnswer 正确率。

## 修改文件

| 文件 | 修改内容 |
|------|----------|
| `server/src/vision/QwenVisionProvider.ts` | 增强 MATH SUBJECTIVE RULES（8 条新规则） |

## 新增规则

| 规则 | 说明 |
|------|------|
| 严格区分三者 | questionText（题目）/ studentWork（学生推导）/ studentAnswer（最终答案） |
| 禁止模型计算答案 | 严禁根据题目推导出答案填入 studentAnswer |
| 无最终答案 → studentAnswer 空 | 学生没写"答：..."或明确答案 → 返回空字符串 |
| 推断答案标记 | 从 studentWork 最后一句推断 → recognitionWarnings 标注"推断来源" |
| answerSource 不受影响 | handwriting/none/unknown 规则保持不变 |

## 测试结果

```
Server TSC: 0 errors
Client TSC: 0 errors
Jest:       57 suites / 845 tests / 0 failed
```

## 不影响

- answerSource 规则不变
- choice/fill_blank 等题型不变
- 后端数据库/路由不变
- 前端不修改

## 预期效果

| 场景 | 修改前 | 预期修改后 |
|------|--------|------------|
| 数学大题 + 学生写了解答 | studentWork 有内容，studentAnswer 可能是模型计算 | studentWork 保留，studentAnswer 仅来自学生书写 |
| 数学大题 + 学生没写答案 | studentAnswer 可能有模型补充 | studentAnswer 为空 |
| 数学选择题 | 正确识别 | 不受影响 |
