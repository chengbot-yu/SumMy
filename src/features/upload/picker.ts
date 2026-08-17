/**
 * features/upload/picker.ts —— 拍照 / 相册选取封装（Expo 官方组件）。
 *
 * 统一把「权限 + 选择」收敛为类型化结果，UI 层只消费结果做提示与列表更新。
 * 任何异常（权限异常、选择失败、返回非法 URI）都转成 outcome，不向外抛。
 *
 * 原始图片保护（规范第十五节）：选择后只保留 URI，不改图、不缩放、不裁剪、
 * 不生成替换文件；预览渲染交给 RN Image，不写任何派生文件。
 */

import * as ImagePicker from 'expo-image-picker';

import type { ImagePickerOutcome, SelectedImage } from './types';
import { requestCameraPermission, requestMediaLibraryPermission } from './permissions';
import { toSelectedImage } from './imageSelection';

export type PickResult =
  | { outcome: Extract<ImagePickerOutcome, { status: 'ok' }>; images: SelectedImage[] }
  | { outcome: Extract<ImagePickerOutcome, { status: 'canceled' }>; images: [] }
  | { outcome: Extract<ImagePickerOutcome, { status: 'denied' }>; images: [] }
  | { outcome: Extract<ImagePickerOutcome, { status: 'error' }>; images: [] };

/** 拍照：先按需申请权限，再拉起相机。 */
export async function takePhoto(): Promise<PickResult> {
  const perm = await requestCameraPermission();
  if (perm.status === 'denied') {
    return { outcome: { status: 'denied', permanently: perm.permanently }, images: [] };
  }
  if (perm.status === 'error') {
    return { outcome: { status: 'error', message: perm.message }, images: [] };
  }

  try {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsEditing: false,
    });

    if (result.canceled) {
      return { outcome: { status: 'canceled' }, images: [] };
    }

    const uri = result.assets?.[0]?.uri;
    const img = toSelectedImage(uri, 'camera');
    if (!img) {
      return { outcome: { status: 'error', message: '拍照返回的图片无效，请重试' }, images: [] };
    }
    return { outcome: { status: 'ok' }, images: [img] };
  } catch (e) {
    return {
      outcome: { status: 'error', message: e instanceof Error ? e.message : '拍照失败，请重试' },
      images: [],
    };
  }
}

/**
 * 相册多选：先按需申请权限，再拉起系统相册（支持多选）。
 * 一次可选择多张（上限遵循系统组件实际能力，不人为设小上限）。
 */
export async function pickFromLibrary(): Promise<PickResult> {
  const perm = await requestMediaLibraryPermission();
  if (perm.status === 'denied') {
    return { outcome: { status: 'denied', permanently: perm.permanently }, images: [] };
  }
  if (perm.status === 'error') {
    return { outcome: { status: 'error', message: perm.message }, images: [] };
  }

  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsMultipleSelection: true,
      selectionLimit: 0, // 0 = 不限制（遵循系统能力），不人为设小上限
      orderedSelection: true,
    });

    if (result.canceled) {
      return { outcome: { status: 'canceled' }, images: [] };
    }

    const assets = result.assets ?? [];
    const images: SelectedImage[] = [];
    for (const asset of assets) {
      const img = toSelectedImage(asset?.uri, 'library');
      if (img) images.push(img);
    }
    if (images.length === 0) {
      return { outcome: { status: 'error', message: '相册返回的图片无效，请重试' }, images: [] };
    }
    return { outcome: { status: 'ok' }, images };
  } catch (e) {
    return {
      outcome: { status: 'error', message: e instanceof Error ? e.message : '读取相册失败，请重试' },
      images: [],
    };
  }
}
