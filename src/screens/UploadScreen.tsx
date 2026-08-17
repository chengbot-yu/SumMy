import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';
import { SUBJECTS, type SubjectId } from '../core/subjects';
import type { SelectedImage } from '../features/upload/types';
import { appendImages, removeImageByUri, clearImages } from '../features/upload/imageSelection';
import { takePhoto, pickFromLibrary, type PickResult } from '../features/upload/picker';
import { saveQuestion } from '../features/upload/saveQuestion';

const PERMISSION_DENIED_MSG = '需要相册权限才能选择错题图片，请在系统设置中开启「照片」权限。';
const CAMERA_PERM_DENIED_MSG = '需要相机权限才能拍摄错题，请在系统设置中开启「相机」权限。';

/**
 * 上传 —— Phase 3：拍照 + 相册多选 + 科目选择 + 保存到数据库。
 */
export default function UploadScreen() {
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | null>(null);
  const [busy, setBusy] = useState(false);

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

  /** 保存：复制图片 + 创建数据库记录。 */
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
      const result = await saveQuestion(selectedSubject, images);
      if (result.success) {
        Alert.alert('保存成功', `已保存 ${images.length} 张图片到${SUBJECTS.find((s) => s.id === selectedSubject)?.name ?? ''}。`);
        setImages(clearImages());
        setSelectedSubject(null);
      } else {
        // 失败时保留用户选择，允许重试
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
          <Text style={styles.removeBtnText}>×</Text>
        </Pressable>
      </View>
    ),
    [handleRemove],
  );

  const gridData = useMemo(() => images, [images]);

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>上传错题</Text>
        <Text style={styles.subtitle}>支持拍照与相册多选，选择科目后保存。</Text>

        <View style={styles.actions}>
          <Pressable
            style={[styles.actionBtn, busy && styles.disabled]}
            onPress={handleTakePhoto}
            disabled={busy}
          >
            <Text style={styles.actionBtnText}>📷 拍照</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, busy && styles.disabled]}
            onPress={handlePickLibrary}
            disabled={busy}
          >
            <Text style={styles.actionBtnText}>🖼 相册（多选）</Text>
          </Pressable>
        </View>

        {images.length > 0 ? (
          <View style={styles.previewBlock}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>已选择 {images.length} 张</Text>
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
            />

            {/* 科目选择 */}
            <View style={styles.subjectBlock}>
              <Text style={styles.subjectLabel}>选择科目：</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.subjectScroll}>
                {SUBJECTS.map((s) => (
                  <Pressable
                    key={s.id}
                    style={[
                      styles.subjectChip,
                      selectedSubject === s.id && styles.subjectChipActive,
                    ]}
                    onPress={() => setSelectedSubject(s.id)}
                    disabled={busy}
                  >
                    <Text
                      style={[
                        styles.subjectChipText,
                        selectedSubject === s.id && styles.subjectChipTextActive,
                      ]}
                    >
                      {s.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            {/* 保存按钮 */}
            <Pressable
              style={[
                styles.saveBtn,
                (busy || !selectedSubject) && styles.disabled,
              ]}
              onPress={handleSave}
              disabled={busy || !selectedSubject}
            >
              {busy ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.saveBtnText}>
                  保存错题（{images.length} 张）
                </Text>
              )}
            </Pressable>
          </View>
        ) : (
          <Text style={styles.emptyHint}>还没有选择图片，点击上方按钮开始。</Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1, padding: SPACING.md, gap: SPACING.md },
  title: { fontSize: 26, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.textSecondary },
  actions: { flexDirection: 'row', gap: SPACING.sm },
  actionBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  disabled: { opacity: 0.5 },
  actionBtnText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  emptyHint: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: SPACING.lg },
  previewBlock: { flex: 1, gap: SPACING.sm },
  previewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  clearText: { color: COLORS.danger, fontSize: 14, fontWeight: '600' },
  grid: { flexGrow: 0 },
  row: { gap: SPACING.xs, marginBottom: SPACING.xs },
  thumbWrap: {
    flex: 1, aspectRatio: 1, borderRadius: 8, overflow: 'hidden',
    backgroundColor: COLORS.border,
  },
  thumb: { width: '100%', height: '100%' },
  removeBtn: {
    position: 'absolute', top: 4, right: 4, width: 22, height: 22,
    borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center', justifyContent: 'center',
  },
  removeBtnText: { color: '#FFF', fontSize: 15, lineHeight: 20 },
  subjectBlock: { gap: SPACING.xs },
  subjectLabel: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  subjectScroll: { flexGrow: 0 },
  subjectChip: {
    paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs + 2,
    borderRadius: 16, backgroundColor: COLORS.surface,
    borderWidth: 1, borderColor: COLORS.border, marginRight: SPACING.xs,
  },
  subjectChipActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  subjectChipText: { fontSize: 14, color: COLORS.textSecondary },
  subjectChipTextActive: { color: COLORS.primary, fontWeight: '600' },
  saveBtn: {
    backgroundColor: COLORS.success, borderRadius: 12,
    paddingVertical: SPACING.md, alignItems: 'center',
  },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
});
