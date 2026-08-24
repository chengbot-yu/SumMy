# SumMy UI Reality Audit Report

> 审计目标：不修改 UI，只查清“代码改了，真机视觉却没变”的真实原因。
> 审计日期：基于当前工作区 `E:\dsh\proj` 与已连接真机 `7laab6ijkfcieiey` 的实测结果。
> 结论先行：**首页内容（SumMy、浅色玻璃卡片、快捷入口）在 Metro 运行时已真实生效；但自定义浮动弹跳式玻璃 TabBar 从未被挂载，真机一直渲染 React Navigation 的默认底部 TabBar。** 这是“视觉没变化”的核心代码原因。

---

## 1. 实测环境

| 项目 | 值 |
|---|---|
| 项目目录 | `E:\dsh\proj` |
| Expo / RN | `expo ~57.0.14` / `react-native 0.86.2` |
| 真机 | `7laab6ijkfcieiey`（Redmi M2104K10AC/chopin） |
| 安装包 | `com.alex110.aiwrongquestion`（Expo Dev Client） |
| Metro 命令 | `npx expo start --dev-client --clear --port 8081` |
| 设备分辨率/密度 | `1080x2400` / `440dpi`（uiautomator 高度 `2260`） |

---

## 2. 验证过程（不是理论推断，是实测）

### 2.1 启动 Metro 并确认设备真正加载当前源码

```text
Android Bundled 5569ms index.ts (1179 modules)
```

- Metro 返回成功打包，模块数 `1179`。
- 真机 DevLauncher 点击最近打开的 `AI错题本` 后，`topResumedActivity` 从 `DevLauncherActivity` 变为 `.MainActivity`。
- 当前工作区源码确实被设备执行，不是旧包。

### 2.2 真机 UI 层级实测（uiautomator dump）

当前首页实际可见文本：

```text
SumMy
你的智能学习整理空间
今日学习
READY
0
今日错题
待复习
学习分钟
搜索错题、知识点、试卷…
错题本 / AI 整理
拍照识题 / 上传识别
AI 组卷 / 生成试卷
设置中心 / Provider
```

底部 Tab 区域的实际 bounds：

```text
node content-desc="⏷, 首页" bounds="[0,2222][216,2260]" selected="true"
node content-desc="⏷, 错题" bounds="[216,2222][432,2260]"
node content-desc="⏷, 上传" bounds="[432,2222][648,2260]"
node content-desc="⏷, 试卷" bounds="[648,2222][864,2260]"
node content-desc="⏷, 我的" bounds="[864,2222][1080,2260]"
```

这 5 个节点是**等宽、贴底、整宽**的默认 TabBar 形态，不是 `GlassTabBar` 的悬浮胶囊形态。

### 2.3 截图像素抽样（证明当前页面是浅色，不是旧深色 UI）

```text
top-left     [50,50]   = #FBFBFC
header-bg    [540,180] = #FBFBFC
mid-bg       [540,1000]= #FBFBFC
near-tabbar  [540,2000]= #FAFAFB
tabbar-center[540,2130]= #FAFAFB
bottom-nav   [540,2230]= #FFFFFF
```

结论：当前真机渲染的是浅色/白色背景，不是黑色/深色旧视觉。

### 2.4 离线复测（解释“打开没变化”的另一种常见原因）

停掉 Metro 后强制重启 App 并点击最近项目，真机只显示：

```text
Connecting to the development server...
```

也就是说：**Dev Client 在 Metro 未运行时不会显示新 UI，会一直卡在连接页**。用户如果没先启动 Metro，就会误以为“改动没生效/没变化”。

---

## 3. 实际页面源码（当前工作区正在被 Metro 使用的源码）

### 3.1 入口：`App.tsx`

```tsx
import { StatusBar } from 'expo-status-bar';
import Navigation from './src/navigation/RootNavigator';

export default function App() {
  return (
    <>
      <Navigation />
      <StatusBar style="auto" />
    </>
  );
}
```

### 3.2 导航：`src/navigation/RootNavigator.tsx`

```tsx
<Tab.Navigator
  screenOptions={() => ({
    headerShown: false,
    animation: 'fade',
    tabBar: (props: BottomTabBarProps) => <GlassTabBar {...props} />, // ⚠️ 这里无效
  })}
>
  <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: '首页' }} />
  <Tab.Screen name="Mistakes" component={MistakeStack} options={{ tabBarLabel: '错题' }} />
  <Tab.Screen name="Upload" component={UploadScreen} options={{ tabBarLabel: '上传' }} />
  <Tab.Screen name="Exams" component={ExamsStack} options={{ tabBarLabel: '试卷' }} />
  <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: '我的' }} />
</Tab.Navigator>
```

### 3.3 首页：`src/screens/HomeScreen.tsx`

关键渲染片段：

```tsx
<SafeAreaView edges={['top']} style={styles.safe}>
  <GlassBackdrop />
  <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <Animated.View style={[styles.hero, stagger(0)]}>
      <Text style={[styles.heroTitle, typography.displayLarge]}>SumMy</Text>
      <Text style={[styles.heroSub, typography.bodyMedium]}>你的智能学习整理空间</Text>
    </Animated.View>
    {/* GlassCard 今日学习 / 搜索 / AnimatedPressable 快捷入口 */}
  </ScrollView>
</SafeAreaView>
```

快捷入口卡片样式（当前源码确实已是浅色玻璃）：

```tsx
shortcutCard: {
  backgroundColor: 'rgba(255,255,255,0.5)',
  borderRadius: 28,
  borderWidth: 0.5,
  borderColor: 'rgba(255,255,255,0.9)',
  shadowColor: '#8E8E93',
  ...
}
```

### 3.4 自定义 TabBar：`src/components/GlassTabBar.tsx`

源码存在且会被打包，但**没有被渲染**：

```tsx
export function GlassTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  ...
  return (
    <View
      style={[styles.wrapper, { bottom: Math.max(insets.bottom, 18) + 28 }]}
      pointerEvents="box-none"
    >
      <View style={styles.bar} onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
        {/* 滑动高亮 + TabItem */}
      </View>
    </View>
  );
}
```

### 3.5 其他已改为浅色玻璃的页面

- `src/screens/MistakesScreen.tsx`
- `src/screens/UploadScreen.tsx`
- `src/screens/ExamsScreen.tsx`
- `src/screens/ProfileScreen.tsx`
- `src/components/GlassBackdrop.tsx`
- `src/components/GlassCard.tsx`

这些页面在 Metro 运行时会正常加载；真机首页文本已证明这一点。

---

## 4. 非生效原因（核心）

### 4.1 代码原因：`tabBar` 放错了位置

在 `@react-navigation/bottom-tabs` v7 中：

- `tabBar` 是 **`BottomTabNavigationConfig`（导航器级 prop）**，不是 `BottomTabNavigationOptions`（屏幕选项）。
- `RootNavigator.tsx` 目前把它写在 `screenOptions` 返回对象里。
- `BottomTabNavigator` 只把 `...rest` 中剩余的 props 传给 `BottomTabView`；`screenOptions` 中的 `tabBar` 不会变成 `BottomTabView` 的 `tabBar` prop。
- 因此 `BottomTabView` 使用默认 `renderTabBarDefault`，渲染 React Navigation 自带 `BottomTabBar`。

源码证据（`node_modules/@react-navigation/bottom-tabs/lib/typescript/src/types.d.ts`）：

```ts
export type BottomTabNavigationConfig = {
  tabBar?: (props: BottomTabBarProps) => React.ReactNode;
  ...
};
```

运行证据：

- 真机底部是 5 个等宽、贴底、整宽节点 `[0,2222][216,2260]` … `[864,2222][1080,2260]`。
- 没有出现 `GlassTabBar` 的悬浮胶囊/滑动高亮/离底 46dp 的布局。
- 打包产物中虽有 `GlassTabBar` 与 `slidingHighlight` 字符串，但只说明源码被打进 bundle，不代表组件被挂载。

### 4.2 环境原因：Metro 未运行时 Dev Client 不显示任何 UI

- 停掉 Metro 后重启 App，点击最近项目，真机只显示 `Connecting to the development server...`。
- 因此如果用户直接打开手机上的 App 而没有先启动 Metro，会看到“连接中”，或误以为还是旧版/没变化。

---

## 5. 错误组件位置（Wrong Component Locations）

| 位置 | 现在（错误） | 应该（正确） |
|---|---|---|
| 自定义 TabBar 挂载点 | `screenOptions` 内返回 `tabBar: ...` | `Tab.Navigator` 直接 prop `tabBar={...}` |
| 自定义 TabBar 组件 | `GlassTabBar` 已导入、已打包、未挂载 | `GlassTabBar` 应作为 `BottomTabView` 的 `tabBar` 函数被实际调用 |
| 默认 TabBar | 真机渲染默认 `BottomTabBar`，贴底整宽 | 不应再渲染；由 `GlassTabBar` 取代 |

---

## 6. 当前真机实际渲染的组件

| 区域 | 实际渲染组件 |
|---|---|
| 首页内容 | `HomeScreen` + `GlassBackdrop` + `GlassCard` + `AnimatedPressable` 快捷卡片 |
| 顶部品牌 | `SumMy` / `你的智能学习整理空间`（已生效） |
| 底部导航 | **React Navigation 默认 `BottomTabBar`**（非 `GlassTabBar`） |
| 错题/上传/试卷/我的 | 浅色玻璃页面源码已就绪，Metro 运行时生效 |
| 未启动 Metro | 只显示 Dev Client “Connecting to the development server...” |

---

## 7. 最小修复计划（仅改导航挂载方式，不改 UI 样式）

### 7.1 必改项：把 `tabBar` 从 `screenOptions` 移到 `Tab.Navigator` 直接 props

`src/navigation/RootNavigator.tsx` 修改为类似：

```tsx
<Tab.Navigator
  tabBar={(props: BottomTabBarProps) => <GlassTabBar {...props} />}
  screenOptions={() => ({
    headerShown: false,
    animation: 'fade',
  })}
>
  {/* Tab.Screen 不变 */}
</Tab.Navigator>
```

或直接：

```tsx
<Tab.Navigator
  tabBar={(props) => <GlassTabBar {...props} />}
  screenOptions={{ headerShown: false, animation: 'fade' }}
>
```

### 7.2 验证步骤

1. `npx expo start --dev-client --clear --port 8081`
2. 真机 DevLauncher 点击最近 `AI错题本`
3. `uiautomator dump` 应看到底部 Tab 节点不再贴底整宽，而是悬浮在底部上方约 46dp+ 的胶囊区域。
4. 截图像素/目视确认白色悬浮 Dock 与滑动高亮。

### 7.3 不需要改的部分

- `GlassTabBar.tsx` 本身样式无需改动。
- 首页/错题/上传/试卷/我的页面样式无需改动。
- 不新增 `expo-blur`、不重建原生包、不改业务逻辑/API/数据库。

---

## 8. 报告结论

1. **首页/浅色玻璃内容改动是真实的**：Metro 运行时真机已渲染 `SumMy`、浅色背景、玻璃卡片。
2. **自定义 TabBar 一直没生效**：`tabBar` 被错误地放在 `screenOptions` 中，React Navigation v7 不消费该值，真机一直使用默认底部 TabBar。
3. **“真机视觉没变化”的主要代码原因 = 自定义 TabBar 从未挂载**；另外 Metro 未启动时 Dev Client 会卡在连接页，也会造成“看不到新 UI”的体验。
4. 最小修复只需把 `tabBar` 移到 `Tab.Navigator` 直接 props，然后重新加载即可。
