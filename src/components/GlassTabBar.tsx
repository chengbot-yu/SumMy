/**
 * src/components/GlassTabBar.tsx
 * Material Correction：Floating Glass Dock。
 *
 * - 一个整体毛玻璃胶囊，距离底部明显空间
 * - 5 个轻量导航按钮
 * - 选中高亮作为单个玻璃滑块，平滑移动到当前 Tab
 * - 无黑色方框、无双层结构
 */

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { glassColors } from '../theme/glass';
import { useTheme } from '../theme/ThemeContext';

const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: 'home',
  Mistakes: 'book',
  Upload: 'camera',
  Exams: 'document-text',
  Profile: 'person',
};

const ITEM_COUNT = 5;

function TabItem({
  route,
  label,
  focused,
  onPress,
}: {
  route: { name: string; key: string };
  label: string;
  focused: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable style={styles.tabItem} onPress={onPress} hitSlop={6}>
      <View style={styles.capsule}>
        <Ionicons
          name={ICONS[route.name] ?? 'ellipse'}
          size={19}
          color={focused ? theme.text : theme.textMuted}
        />
        <Text style={[styles.label, { color: focused ? theme.text : theme.textMuted }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function GlassTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const [barWidth, setBarWidth] = useState(0);
  const slide = useRef(new Animated.Value(state.index)).current;

  useEffect(() => {
    Animated.timing(slide, {
      toValue: state.index,
      duration: 360,
      useNativeDriver: true,
    }).start();
  }, [state.index, slide]);

  const itemWidth = barWidth > 0 ? (barWidth - 16) / ITEM_COUNT : 0;
  const highlightTranslate = slide.interpolate({
    inputRange: [0, 1, 2, 3, 4],
    outputRange: [0, itemWidth, itemWidth * 2, itemWidth * 3, itemWidth * 4],
  });

  return (
    <View
      style={[styles.wrapper, { bottom: Math.max(insets.bottom, 18) + 28 }]}
      pointerEvents="box-none"
    >
      <View
        style={[styles.bar, { backgroundColor: theme.glass, borderColor: theme.glassBorder, shadowColor: theme.shadow }]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {itemWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingHighlight,
              {
                backgroundColor: theme.glassHighlight,
                shadowColor: theme.shadow,
                width: itemWidth,
                transform: [{ translateX: highlightTranslate }],
              },
            ]}
          />
        ) : null}

        {state.routes.map((route, index) => {
          const options = descriptors[route.key].options;
          const label = (options.tabBarLabel as string) ?? route.name;
          const focused = state.index === index;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };
          return (
            <TabItem
              key={route.key}
              route={route}
              label={label}
              focused={focused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 20,
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: glassColors.glass,
    borderRadius: 40,
    borderWidth: 0.5,
    borderColor: glassColors.glassBorder,
    paddingVertical: 8,
    paddingHorizontal: 8,
    shadowColor: glassColors.glassShadow,
    shadowOpacity: 0.14,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  slidingHighlight: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    left: 8,
    borderRadius: 30,
    backgroundColor: glassColors.glassHighlight,
    shadowColor: glassColors.glassShadow,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  tabItem: { flex: 1 },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 30,
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  label: { fontSize: 11, color: glassColors.textMuted, letterSpacing: 0.4, lineHeight: 14 },
  labelActive: { color: glassColors.textPrimary, fontWeight: '600' },
});
