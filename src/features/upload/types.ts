/**
 * features/upload/types.ts —— 上传阶段（Phase 2）共享类型。
 *
 * 本阶段只管理「待处理图片的选择」，不保存错题、不接 AI。
 * URI 统一使用 expo-image-picker / expo-camera 返回的 file:// URI，
 * 原图不被修改；预览由 RN Image 组件按需缩放渲染，不生成缩略图文件。
 */

/** 单张已选图片（唯一标识：本地 URI）。 */
export interface SelectedImage {
  /** 图片本地 URI（file://...），同时作为去重与删除的稳定 key。 */
  uri: string;
  /** 来源：拍照 or 相册。 */
  source: 'camera' | 'library';
  /** 加入列表的时间戳（便于稳定排序与日志）。 */
  addedAt: number;
}

/** 选择流程的权限/操作结果，供 UI 层友好提示。 */
export type ImagePickerOutcome =
  | { status: 'ok' }
  | { status: 'canceled' }
  | { status: 'denied'; permanently: boolean }
  | { status: 'error'; message: string };
