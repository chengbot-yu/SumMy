import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../theme/colors';
import type { SelectedImage } from '../features/upload/types';
import { appendImages, removeImageByUri, clearImages } from '../features/upload/imageSelection';
import { takePhoto, pickFromLibrary, type PickResult } from '../features/upload/picker';
import type { ImagePickerOutcome } from '../features/upload/types';

const PERMISSION_DENIED_MSG = '需要相册权限才能选择错题图片，请在系统设置中开启「照片」权限。';
const CAMERA_PERM_DENIED_MSG = '需要相机权限才能拍摄错题，请在系统设置中开启「相机」权限。';

/**
 * 上传 —— Phase 2：拍照 + 相册多选 + 预览 + 删除 + 追加。
 *
 * 权限原则：只在点击「拍照/相册」时才请求对应权限，启动不申请；
 * 拒绝/取消/异常都安全返回页面，App 不崩溃；原始图片只保留 URI，不被修改。
 */
export default function UploadScreen() {
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [busy, setBusy] = useState(false);

  /** 处理拍照/相册的返回值：更新列表 + 必要提示。 */
  const handlePickResult = useCallback(
    (result: PickResult) => {
      if (result.outcome.status === 'ok') {
        setImages((prev) => appendImages(prev, result.images));
        return;
      }
      if (result.outcome.status === 'canceled') {
        // 用户取消：不提示错误，正常返回。
        return;
      }
      if (result.outcome.status === 'denied') {
        const permanently = result.outcome.permanently;
        Alert.alert(
          '权限被拒绝',
          permanently ? '未获得所需权限，请在系统设置中开启后重试。' : '未获得所需权限，无法继续操作。',
        );
        return;
      }
      // error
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
  }, []);

  const handleConfirm = useCallback(() => {
    Alert.alert(
      '已选择',
      `已选择 ${images.length} 张图片。下一阶段（Phase 3）将接入本地错题保存。`,
    );
  }, [images.length]);

  const renderItem = useCallback(
    ({ item }: { item: SelectedImage }) => (
      <View style={styles.thumbWrap}>
        <Image source={{ uri: item.uri }} style={styles.thumb} resizeMode="cover" />
        <Pressable
          style={styles.removeBtn}
          onPress={() => handleRemove(item.uri)}
          hitSlop={8}
          accessibilityLabel={`删除图片 ${item.uri}`}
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
        <Text style={styles.subtitle}>支持拍照与相册多选，一次可加入处理队列。</Text>

        <View style={styles.actions}>
          <Pressable
            style={[styles.actionBtn, busy && styles.actionBtnDisabled]}
            onPress={handleTakePhoto}
            disabled={busy}
          >
            <Text style={styles.actionBtnText}>📷 拍照</Text>
          </Pressable>
          <Pressable
            style={[styles.actionBtn, busy && styles.actionBtnDisabled]}
            onPress={handlePickLibrary}
            disabled={busy}
          >
            <Text style={styles.actionBtnText}>🖼 相册（多选）</Text>
          </Pressable>
        </View>

        {images.length > 0 ? (
          <View style={styles.previewBlock}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>
                已选择 {images.length} 张
              </Text>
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
            <Pressable style={[styles.confirmBtn, busy && styles.actionBtnDisabled]} onPress={handleConfirm} disabled={busy}>
              <Text style={styles.confirmText}>确认选择（{images.length} 张）</Text>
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
  actionBtnDisabled: { opacity: 0.5 },
  actionBtnText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  emptyHint: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: SPACING.lg },
  previewBlock: { flex: 1, gap: SPACING.sm },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  clearText: { color: COLORS.danger, fontSize: 14, fontWeight: '600' },
  grid: { flexGrow: 0 },
  row: { gap: SPACING.xs, marginBottom: SPACING.xs },
  thumbWrap: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: COLORS.border,
  },
  thumb: { width: '100%', height: '100%' },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnText: { color: '#FFF', fontSize: 15, lineHeight: 20 },
  confirmBtn: {
    backgroundColor: COLORS.success,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  confirmText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
});
