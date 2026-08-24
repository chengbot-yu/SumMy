/**
 * src/screens/ImageViewerScreen.tsx —— 全屏高清图片查看。
 *
 * 功能：查看原图、双指缩放、拖动、返回。
 * 实现：RN 内置 ScrollView（iOS 原生 maximumZoomScale 支持双指缩放；
 *       Android 用双向滚动 + 缩放按钮）。
 * 不引入大型图片库。
 */

import React, { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { COLORS, SPACING } from '../theme/colors';

type ImageViewerParamList = {
  ImageViewer: { uri: string; title?: string };
};

type RouteParams = RouteProp<ImageViewerParamList, 'ImageViewer'>;

export default function ImageViewerScreen() {
  const route = useRoute<RouteParams>();
  const { uri, title } = route.params;

  // Android 缩放状态（iOS 用原生双指缩放）
  const [zoom, setZoom] = useState(1);

  const handleZoomToggle = () => {
    // 1x ↔ 2x ↔ 3x 循环
    setZoom((prev) => (prev >= 3 ? 1 : prev + 1));
  };

  const zoomStyle = Platform.OS === 'ios'
    ? styles.image
    : { width: '100%' as DimensionValue, height: '100%' as DimensionValue, transform: [{ scale: zoom }] };

  return (
    <SafeAreaView style={styles.safe}>
      <GlassBackdrop />
      {/* 顶部工具条 */}
      <View style={styles.toolbar}>
        <Text style={styles.title} numberOfLines={1}>{title ?? '图片查看'}</Text>
        {Platform.OS === 'android' ? (
          <Pressable style={styles.zoomBtn} onPress={handleZoomToggle} hitSlop={8}>
            <Text style={styles.zoomBtnText}>{zoom}×</Text>
          </Pressable>
        ) : null}
      </View>

      {/* iOS：原生双指缩放 */}
      {Platform.OS === 'ios' ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          maximumZoomScale={5}
          minimumZoomScale={1}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          <Image source={{ uri }} style={styles.image} resizeMode="contain" />
        </ScrollView>
      ) : (
        /* Android：双向滚动 + 缩放按钮 */
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          <Image source={{ uri }} style={zoomStyle} resizeMode="contain" />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: '#111',
  },
  title: { color: '#FFF', fontSize: 15, flex: 1, marginRight: SPACING.sm },
  zoomBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  zoomBtnText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  scroll: { flex: 1, backgroundColor: '#000' },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
});
