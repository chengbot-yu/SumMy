# SumMy Floating Glass TabBar Mount Fix Report

## 1. 原因

UI Reality Audit 已确认：

- `GlassTabBar` 组件存在，并且已经被打包进 bundle。
- 但 React Navigation bottom-tabs v7 **从未调用它**。
- 根因：`RootNavigator.tsx` 把 `tabBar` 写进了 `screenOptions`。
- 在 v7 中，`tabBar` 是 **`BottomTabNavigationConfig`（导航器级 prop）**，不是屏幕选项；`screenOptions` 里的 `tabBar` 不会被 `BottomTabView` 消费。
- 因此真机一直渲染 React Navigation 默认底部 TabBar：贴底、五个等宽按钮、无悬浮胶囊。

## 2. 修改位置

- 文件：`src/navigation/RootNavigator.tsx`
- 未修改任何页面、API、数据、AI 逻辑、数据库。
- 未修改 `GlassTabBar` 的样式设计。

## 3. 修复方式

把 `tabBar` 从 `screenOptions` 移到 `Tab.Navigator` 直接 prop：

```tsx
<Tab.Navigator
  tabBar={(props: BottomTabBarProps) => <GlassTabBar {...props} />}
  screenOptions={{
    headerShown: false,
    animation: 'fade',
  }}
>
  {/* Tab.Screen 不变 */}
</Tab.Navigator>
```

同时补充导入：

```tsx
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { GlassTabBar } from '../components/GlassTabBar';
```

## 4. 真机验证结果

### 4.1 类型检查

```text
npm run typecheck
> tsc --noEmit
```

通过，无 TypeScript 错误。

### 4.2 GlassTabBar 确实被调用

临时加入 `console.log` 后，Metro 日志出现：

```text
LOG  GlassTabBar mounted {"bottom": 46, "insets": {"bottom": 16, "left": 0, "right": 0, "top": 34.90909194946289}}
LOG  GlassTabBar wrapper layout {"height": 55.27276611328125, "width": 392.7272644042969, "x": 0, "y": 771.6363525390625}
LOG  GlassTabBar bar layout {"height": 54.18182373046875, "width": 352.7272644042969, "x": 20, "y": 0}
```

- `insets.bottom = 16dp`
- 计算出的悬浮偏移 `bottom = 46dp`
- `GlassTabBar` 的 `render` 被调用，`bar` 正常布局

验证完成后，临时 `console.log` 已全部删除。

### 4.3 真机 UI 层级变化

修复前（默认 TabBar）：

```text
node content-desc="⏷, 首页" bounds="[0,2222][216,2260]" selected="true"
node content-desc="⏷, 错题" bounds="[216,2222][432,2260]"
node content-desc="⏷, 上传" bounds="[432,2222][648,2260]"
node content-desc="⏷, 试卷" bounds="[648,2222][864,2260]"
node content-desc="⏷, 我的" bounds="[864,2222][1080,2260]"
```

修复后（GlassTabBar 胶囊）：

```text
ViewGroup bounds="[55,2122][1025,2260]"   ← 玻璃胶囊容器，左右有 55px 边距
  item 1 bounds="[78,2145][263,2249]"
  item 2 bounds="[263,2145][448,2249]"
  item 3 bounds="[448,2145][632,2249]"
  item 4 bounds="[632,2145][817,2249]"
  item 5 bounds="[817,2145][1002,2249]"
```

- 旧：五个等宽按钮直接贴底 `[0,2222][1080,2260]`
- 新：单个胶囊容器带左右边距，内部五个 TabItem
- 注：`uiautomator` 的窗口高度 `2260px` 不含底部系统导航区；真机全屏截图高度为 `2400px`，胶囊下方仍有安全区/背景空间，底部手势条在更下方。

### 4.4 视觉抽样：选中态滑动高亮

真机截图按 TabItem 中心点采样（同一水平线）：

```text
首页（选中） x=171 = #FCFCFC   ← 更亮的滑动高亮
错题         x=355 = #F1F1F2
上传         x=540 = #F1F1F2
试卷         x=724 = #F1F1F2
我的         x=909 = #F1F1F2
```

选中项明显更亮，与 `GlassTabBar` 的 `slidingHighlight` 行为一致。

### 4.5 验证结论

| 检查项 | 结果 |
|---|---|
| `GlassTabBar` 是否被 React Navigation 使用 | ✅ 已挂载 |
| 是否还是默认贴底 TabBar | ❌ 已替换 |
| 是否出现悬浮胶囊容器 | ✅ 是 |
| 是否有左右边距/胶囊形态 | ✅ 是 |
| 是否有选中滑动高亮 | ✅ 是 |
| 临时日志是否清除 | ✅ 已清除 |
| 是否修改页面/API/数据/AI/数据库 | ❌ 未修改 |

## 5. 最终变更

- `src/navigation/RootNavigator.tsx`：`tabBar` 移到 `Tab.Navigator` 直接 prop。
- `src/components/GlassTabBar.tsx`：验证用临时 `console.log` 已移除，无样式变更。
