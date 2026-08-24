import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { GlassCard } from '../components/GlassCard';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { GlassToast } from '../components/GlassToast';
import { typography } from '../theme/glass';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { SUBJECTS, type SubjectId } from '../core/subjects';
import type { SelectedImage } from '../features/upload/types';
import { appendImages, removeImageByUri, clearImages } from '../features/upload/imageSelection';
import { takePhoto, pickFromLibrary, type PickResult } from '../features/upload/picker';
import { saveQuestions } from '../features/upload/saveQuestion';

const PERMISSION_DENIED_MSG = '需要相册权限才能选择错题图片，请在系统设置中开启「照片」权限。';
const CAMERA_PERM_DENIED_MSG = '需要相机权限才能拍摄错题，请在系统设置中开启「相机」权限。';

function AiScanAnimation() {
  const { theme } = useTheme();
  const styles = useMemo(() => createScanStyles(theme), [theme]);
  const scan = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scan, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(scan, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scan]);

  return (
    <View style={styles.scanWrap}>
      <View style={styles.scanRing}>
        <Animated.View
          style={[
            styles.scanLine,
            {
              transform: [
                { translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [-16, 16] }) },
              ],
            },
          ]}
        />
        <Ionicons name="scan" size={40} color={theme.primary} />
      </View>
      <Text style={[styles.scanText, typography.caption]}>AI 正在识别…</Text>
    </View>
  );
}

export default function UploadScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | null>(null);
  const [busy, setBusy] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const enterAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enterAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, [enterAnim]);

  const handlePickResult = useCallback(
    (result: PickResult) => {
      if (result.outcome.status === 'ok') {
        setImages((prev) => appendImages(prev, result.images));
        return;
      }
      if (result.outcome.status === 'canceled') return;
      if (result.outcome.status === 'denied') {
        Alert.alert(
          '权限被拒绝',
          result.outcome.permanently
            ? '未获得所需权限，请在系统设置中开启后重试。'
            : '未获得所需权限，无法继续操作。',
        );
        return;
      }
      Alert.alert('操作失败', result.outcome.message);
    },
    [],
  );

  const handleTakePhoto = useCallback(async () => {
    setBusy(true);
    try {
      const result = await takePhoto();
      if (result.outcome.status === 'denied' && result.outcome.permanently) {
        Alert.alert('需要相机权限', CAMERA_PERM_DENIED_MSG);
        return;
      }
      handlePickResult(result);
    } catch {
      Alert.alert('拍照失败', '出现异常，请重试。');
    } finally {
      setBusy(false);
    }
  }, [handlePickResult]);

  const handlePickLibrary = useCallback(async () => {
    setBusy(true);
    try {
      const result = await pickFromLibrary();
      if (result.outcome.status === 'denied' && result.outcome.permanently) {
        Alert.alert('需要相册权限', PERMISSION_DENIED_MSG);
        return;
      }
      handlePickResult(result);
    } catch {
      Alert.alert('相册读取失败', '出现异常，请重试。');
    } finally {
      setBusy(false);
    }
  }, [handlePickResult]);

  const handleRemove = useCallback(
    (uri: string) => setImages((prev) => removeImageByUri(prev, uri)),
    [],
  );

  const handleClear = useCallback(() => {
    setImages(clearImages());
    setSelectedSubject(null);
  }, []);

  const handleSave = useCallback(async () => {
    if (images.length === 0) {
      Alert.alert('提示', '请先选择图片');
      return;
    }
    if (!selectedSubject) {
      Alert.alert('提示', '请选择科目');
      return;
    }

    setBusy(true);
    try {
      const result = await saveQuestions(selectedSubject, images);
      if (result.success) {
        setToastMessage(`已保存 ${result.savedCount} 道错题`);
        setToastVisible(true);
        setImages(clearImages());
        setSelectedSubject(null);
      } else {
        Alert.alert('保存失败', result.error ?? '请重试');
      }
    } catch {
      Alert.alert('保存失败', '出现异常，请重试。');
    } finally {
      setBusy(false);
    }
  }, [images, selectedSubject]);

  const renderItem = useCallback(
    ({ item }: { item: SelectedImage }) => (
      <View style={styles.thumbWrap}>
        <Image source={{ uri: item.uri }} style={styles.thumb} resizeMode="cover" />
        <Pressable
          style={styles.removeBtn}
          onPress={() => handleRemove(item.uri)}
          hitSlop={8}
        >
          <Ionicons name="close" size={12} color={theme.text} />
        </Pressable>
      </View>
    ),
    [handleRemove, theme],
  );

  const gridData = useMemo(() => images, [images]);
  const heroStyle = {
    opacity: enterAnim,
    transform: [
      { translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
      { scale: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
    ],
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View style={heroStyle}>
          <Text style={[styles.title, typography.headingLarge]}>拍照识题</Text>
          <Text style={[styles.subtitle, typography.bodyMedium]}>AI 识别中心 · 拍照或相册多选</Text>
        </Animated.View>

        <GlassCard style={{ padding: 24, alignItems: 'center', gap: 16 }}>
          <View style={styles.iconCircle}>
            <Ionicons name="aperture" size={34} color={theme.primary} />
          </View>
          {busy ? (
            <AiScanAnimation />
          ) : (
            <View style={styles.actionRow}>
              <AnimatedPressable
                style={[styles.actionBtn, busy && styles.disabled]}
                onPress={handleTakePhoto}
                disabled={busy}
              >
                <Ionicons name="camera" size={20} color={theme.text} />
                <Text style={styles.actionBtnText}>拍照</Text>
              </AnimatedPressable>
              <AnimatedPressable
                style={[styles.actionBtn, busy && styles.disabled]}
                onPress={handlePickLibrary}
                disabled={busy}
              >
                <Ionicons name="images" size={20} color={theme.text} />
                <Text style={styles.actionBtnText}>相册多选</Text>
              </AnimatedPressable>
            </View>
          )}
          <Text style={[styles.helper, typography.caption]}>选择图片后选择科目并保存</Text>
        </GlassCard>

        {images.length > 0 ? (
          <GlassCard style={{ padding: 16, gap: 12 }}>
            <View style={styles.previewHeader}>
              <Text style={[styles.previewTitle, typography.bodyLarge]}>已选择 {images.length} 张</Text>
              <Pressable onPress={handleClear} hitSlop={8}>
                <Text style={styles.clearText}>清空</Text>
              </Pressable>
            </View>

            <FlatList
              data={gridData}
              keyExtractor={(item) => item.uri}
              renderItem={renderItem}
              numColumns={3}
              columnWrapperStyle={styles.row}
              style={styles.grid}
              scrollEnabled={false}
            />

            <View style={styles.subjectBlock}>
              <Text style={[styles.subjectLabel, typography.bodyMedium]}>选择科目：</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.subjectScroll}>
                {SUBJECTS.map((s) => (
                  <Pressable
                    key={s.id}
                    style={[styles.subjectChip, selectedSubject === s.id && styles.subjectChipActive]}
                    onPress={() => setSelectedSubject(s.id)}
                    disabled={busy}
                  >
                    <Text style={[styles.subjectChipText, selectedSubject === s.id && styles.subjectChipTextActive]}>
                      {s.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            <AnimatedPressable
              style={[styles.saveBtn, (busy || !selectedSubject) && styles.disabled]}
              onPress={handleSave}
              disabled={busy || !selectedSubject}
            >
              <Ionicons name="save" size={18} color={theme.text} />
              <Text style={styles.saveBtnText}>保存错题（{images.length} 张）</Text>
            </AnimatedPressable>
          </GlassCard>
        ) : (
          <Text style={[styles.emptyHint, typography.bodyMedium]}>还没有选择图片，点击上方按钮开始。</Text>
        )}
      </ScrollView>
      <GlassToast
        visible={toastVisible}
        message={toastMessage}
        onHide={() => setToastVisible(false)}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    scroll: { flex: 1 },
    content: { padding: 20, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 16 },
    title: { color: theme.text },
    subtitle: { color: theme.textSecondary, marginTop: 4 },
    iconCircle: {
      width: 72,
      height: 72,
      borderRadius: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionRow: { flexDirection: 'row', gap: 12, width: '100%' },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      gap: 8,
      borderWidth: 0.5,
      borderColor: theme.glassBorderSoft,
      borderRadius: 28,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disabled: { opacity: 0.5 },
    actionBtnText: { color: theme.text, fontSize: 15, fontWeight: '700' },
    helper: { color: theme.textSecondary },
    previewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    previewTitle: { color: theme.text, fontWeight: '600' },
    clearText: { color: theme.danger, fontSize: 14, fontWeight: '600' },
    grid: { flexGrow: 0 },
    row: { gap: 6, marginBottom: 6 },
    thumbWrap: { flex: 1, aspectRatio: 1, borderRadius: 18, overflow: 'hidden' },
    thumb: { width: '100%', height: '100%' },
    removeBtn: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, borderWidth: 0.5, borderColor: theme.glassBorderSoft, alignItems: 'center', justifyContent: 'center' },
    subjectBlock: { gap: 8 },
    subjectLabel: { color: theme.text },
    subjectScroll: { flexGrow: 0 },
    subjectChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22, borderWidth: 0.5, borderColor: theme.glassBorderSoft, marginRight: 8 },
    subjectChipActive: { borderColor: theme.primary },
    subjectChipText: { fontSize: 14, color: theme.textSecondary },
    subjectChipTextActive: { color: theme.text, fontWeight: '600' },
    saveBtn: {
      flexDirection: 'row',
      gap: 8,
      backgroundColor: theme.glass,
      borderWidth: 1,
      borderColor: theme.glassBorder,
      borderRadius: 28,
      paddingVertical: 16,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: theme.shadow,
      shadowOpacity: 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 4,
    },
    saveBtnText: { color: theme.text, fontSize: 16, fontWeight: '700' },
    emptyHint: { color: theme.textSecondary, textAlign: 'center', marginTop: 24 },
  });

const createScanStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    scanWrap: { alignItems: 'center', gap: 8 },
    scanRing: { width: 80, height: 80, borderRadius: 40, borderWidth: 0.5, borderColor: theme.glassBorderSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    scanLine: { position: 'absolute', left: 10, right: 10, height: 2, backgroundColor: theme.border, opacity: 0.7 },
    scanText: { color: theme.textSecondary },
  });
