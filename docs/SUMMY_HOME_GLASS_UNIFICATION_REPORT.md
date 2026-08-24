# SumMy Home Glass Material Unification Report

## 1. 删除的旧容器 / 旧结构

审计真实代码后，Home 页面的功能入口实际结构为：

```tsx
<AnimatedPressable style={styles.shortcutCard}>
  <View style={styles.iconCircle}>   {/* 白色圆底 */}
    <Ionicons ... />
  </View>
  <Text>标题</Text>
  <Text>副标题</Text>
</AnimatedPressable>
```

其中：

- `shortcutCard` 自带一套独立的半透明白色背景 `rgba(255,255,255,0.5)`，与 `GlassCard` 的材质参数不统一。
- `iconCircle` 使用 `rgba(255,255,255,0.7)` + 明显边框 + 阴影，视觉上像一个独立白色按钮/白色小方框。

本次删除/弱化：

| 旧内容 | 处理 |
|---|---|
| `shortcutCard` 上的独立背景/边框/阴影 | 删除，视觉层改由 `GlassCard` 统一提供 |
| `iconCircle` 的 `rgba(255,255,255,0.7)` 白色底 | 降为 `rgba(255,255,255,0.25)` 轻微透明玻璃 |
| `iconCircle` 的 `0.95` 高亮边框 | 降为 `rgba(255,255,255,0.6)` 极弱边缘 |
| `iconCircle` 的 shadow / elevation | 删除 |

## 2. 修改组件

### 2.1 `src/screens/HomeScreen.tsx`（主要修改）

功能入口从“自带玻璃样式的 Pressable + 白色图标底座”改为：

```tsx
<AnimatedPressable
  style={styles.shortcutPressable}
  onPress={() => navigation.navigate(item.key as never)}
>
  <GlassCard style={styles.shortcutCard}>
    <View style={styles.iconCircle}>
      <Ionicons name={item.icon} size={22} color={glassColors.primary} />
    </View>
    <Text style={[styles.shortcutTitle, typography.bodyLarge]}>{item.label}</Text>
    <Text style={[styles.shortcutSub, typography.caption]}>{item.sub}</Text>
  </GlassCard>
</AnimatedPressable>
```

最终结构：

```text
AnimatedPressable（透明交互层）
  └─ GlassCard（唯一玻璃视觉层）
       ├─ 图标（轻微透明圆形玻璃）
       ├─ 标题
       └─ 副标题
```

### 2.2 `src/components/GlassCard.tsx`

审计结论：已经是单层玻璃，没有内部白色 View、没有双层结构，不需要修改。

```tsx
<View style={[glassCardStyle, active && {...}, style]}>
  {children}
</View>
```

### 2.3 `src/components/GlassButton.tsx`

审计结论：Home 页面当前未使用 `GlassButton`；组件本身已是单层半透明白玻璃，没有内嵌白色矩形，不需要修改。

## 3. Glass 材质统一内容

所有首页卡片现在统一使用 `GlassCard`，材质来自 `src/theme/glass.ts` 的 `glassCardStyle`：

| 属性 | 值 |
|---|---|
| 背景 | `rgba(255,255,255,0.52)`（半透明白，能看到背景变化） |
| 圆角 | `32` |
| 边框 | `rgba(255,255,255,0.9)` 极弱高光边 |
| 阴影 | `#8E8E93` 柔和空间阴影 |
| 层数 | 单层视觉容器 |

统一范围：

- 今日学习卡片 → `GlassCard`
- 搜索卡片 → `GlassCard`
- 错题本 / 拍照识题 / AI 组卷 / 设置中心 → `GlassCard`

图标区域不再像独立按钮：

```tsx
iconCircle: {
  width: 46,
  height: 46,
  borderRadius: 23,
  backgroundColor: 'rgba(255,255,255,0.25)',
  borderWidth: 0.5,
  borderColor: 'rgba(255,255,255,0.6)',
  alignItems: 'center',
  justifyContent: 'center',
}
```

文字层级保持：

- 标题：`COLORS.text` = `#1C1C1E` 深灰
- 副标题：`COLORS.textSecondary` = `#6E6E73` 浅灰
- 无额外文字背景

## 4. 真机验证结果

### 4.1 类型检查

```text
npm run typecheck
> tsc --noEmit
```

通过，无 TypeScript 错误。

### 4.2 Metro / 真机加载

```text
Android Bundled 4976ms index.ts (1179 modules)
```

真机已重新加载最新 Home 页面，`uiautomator` 可见：

```text
SumMy
你的智能学习整理空间
今日学习 / READY / 0 / 今日错题 / 待复习 / 学习分钟
搜索错题、知识点、试卷…
错题本 / AI 整理
拍照识题 / 上传识别
AI 组卷 / 生成试卷
设置中心 / Provider
```

### 4.3 截图像素抽样

真机全屏截图（1080x2400）抽样：

| 位置 | 颜色 | 说明 |
|---|---|---|
| 页面背景（卡片外） | `#FAFAFB` / `#FFFFFF` | 白色空间背景 |
| 今日学习 GlassCard | `#F2F2F3` | 半透明玻璃，非纯白实心 |
| 功能入口 GlassCard | `#F4F4F4` ~ `#F6F6F6` | 与首页卡片材质一致 |
| 图标圆形区域 | `#F5F5F6` ~ `#FFFFFF` | 轻微透明，不再是大面积白色底座 |

结果：

- 卡片不再是纯白不透明方框。
- 卡片之间与背景有色差，能看出玻璃层次。
- 图标区域不再是独立白色按钮。
- 未发现白色小方框。

## 5. 范围确认

| 项目 | 是否修改 |
|---|---|
| Home 页面 UI | ✅ 已修改 |
| Home 使用的 GlassCard | ✅ 已统一使用（组件本身无需改） |
| GlassButton | ❌ 未修改（Home 未使用） |
| TabBar | ❌ 未修改 |
| Profile / 其他页面 | ❌ 未修改 |
| API / 数据库 / AI 流程 / 上传流程 | ❌ 未修改 |
