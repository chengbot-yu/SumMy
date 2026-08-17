/**
 * features/upload/permissions.ts —— 相机/相册权限流程封装。
 *
 * 原则（开发规范第十节「最小权限原则」）：
 *   - 只在用户主动点击「拍照/相册」时才发起权限请求（由 UI 层触发本模块）；
 *   - App 启动时不申请任何权限；
 *   - 拒绝 / 永久拒绝 / 取消 都以类型化结果返回，绝不抛出导致崩溃。
 *
 * 依赖 expo-camera / expo-image-picker，仅 UI 层引用。
 */

import * as Camera from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

import type { ImagePickerOutcome } from './types';

export interface PermissionResult {
  granted: boolean;
  /** 永久拒绝（系统不再弹窗，需去设置） */
  canAskAgain: boolean;
}

export interface CameraPermissionState {
  granted: boolean;
  canAskAgain: boolean;
}

/** 查询相机权限（不弹窗）。 */
export async function getCameraPermission(): Promise<CameraPermissionState> {
  const status = await Camera.Camera.getCameraPermissionsAsync();
  return {
    granted: status.granted,
    canAskAgain: status.canAskAgain,
  };
}

/** 发起相机权限请求（用户点「拍照」后调用）。 */
export async function requestCameraPermission(): Promise<ImagePickerOutcome> {
  try {
    const { granted, canAskAgain } = await Camera.Camera.requestCameraPermissionsAsync();
    if (granted) return { status: 'ok' };
    if (!canAskAgain) return { status: 'denied', permanently: true };
    return { status: 'denied', permanently: false };
  } catch (e) {
    return { status: 'error', message: errorMessage(e) };
  }
}

/** 发起照片库权限请求（用户点「相册」后调用）。 */
export async function requestMediaLibraryPermission(): Promise<ImagePickerOutcome> {
  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.granted) return { status: 'ok' };
    if (!permission.canAskAgain) return { status: 'denied', permanently: true };
    return { status: 'denied', permanently: false };
  } catch (e) {
    return { status: 'error', message: errorMessage(e) };
  }
}

/** 读取照片库权限当前状态（不弹窗）。 */
export async function getMediaLibraryPermission(): Promise<PermissionResult> {
  const permission = await ImagePicker.getMediaLibraryPermissionsAsync();
  return { granted: permission.granted, canAskAgain: permission.canAskAgain };
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : '未知权限错误';
}
