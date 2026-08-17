/**
 * picker.ts 行为测试 —— mock expo 原生模块，验证权限与选择流程的类型化结果。
 *
 * 覆盖规范第十九节「权限相关」：
 *   - 已授权 → 正常返回图片
 *   - 未授权 → 先请求权限
 *   - 拒绝 → denied（非永久）
 *   - 永久拒绝 → denied + permanently
 *   - 用户取消 → canceled（不报错）
 *   - 选择失败 / 返回非法 URI → error，不崩溃
 */

jest.mock('expo-image-picker', () => {
  const state: {
    cameraPerm: { granted: boolean; canAskAgain: boolean };
    libraryPerm: { granted: boolean; canAskAgain: boolean };
    cameraResult: unknown;
    libraryResult: unknown;
    throwOnLaunch: boolean;
  } = {
    cameraPerm: { granted: true, canAskAgain: true },
    libraryPerm: { granted: true, canAskAgain: true },
    cameraResult: { canceled: false, assets: [{ uri: 'file:///shot.png' }] },
    libraryResult: {
      canceled: false,
      assets: [{ uri: 'file:///lib1.png' }, { uri: 'file:///lib2.png' }],
    },
    throwOnLaunch: false,
  };

  return {
    __esModule: true,
    _state: state,
    launchCameraAsync: jest.fn(async () => {
      if (state.throwOnLaunch) throw new Error('camera exploded');
      return state.cameraResult;
    }),
    launchImageLibraryAsync: jest.fn(async () => {
      if (state.throwOnLaunch) throw new Error('picker exploded');
      return state.libraryResult;
    }),
    requestCameraPermissionsAsync: jest.fn(async () => state.cameraPerm),
    requestMediaLibraryPermissionsAsync: jest.fn(async () => state.libraryPerm),
    getCameraPermissionsAsync: jest.fn(async () => state.cameraPerm),
    getMediaLibraryPermissionsAsync: jest.fn(async () => state.libraryPerm),
  };
});

jest.mock('expo-camera', () => {
  const cameraNs = {
    requestCameraPermissionsAsync: jest.fn(async () => {
      const picker = require('expo-image-picker') as unknown as {
        _state: { cameraPerm: { granted: boolean; canAskAgain: boolean } };
      };
      return picker._state.cameraPerm;
    }),
    getCameraPermissionsAsync: jest.fn(async () => {
      const picker = require('expo-image-picker') as unknown as {
        _state: { cameraPerm: { granted: boolean; canAskAgain: boolean } };
      };
      return picker._state.cameraPerm;
    }),
  };
  return {
    __esModule: true,
    Camera: cameraNs,
    CameraView: jest.fn(() => null),
  };
});

import { takePhoto, pickFromLibrary } from '../picker';
import type { SelectedImage } from '../types';

const pickerMock = jest.requireMock('expo-image-picker') as unknown as {
  _state: {
    cameraPerm: { granted: boolean; canAskAgain: boolean };
    libraryPerm: { granted: boolean; canAskAgain: boolean };
    cameraResult: unknown;
    libraryResult: unknown;
    throwOnLaunch: boolean;
  };
  launchCameraAsync: jest.Mock;
  launchImageLibraryAsync: jest.Mock;
};

function resetState() {
  pickerMock._state.cameraPerm = { granted: true, canAskAgain: true };
  pickerMock._state.libraryPerm = { granted: true, canAskAgain: true };
  pickerMock._state.cameraResult = { canceled: false, assets: [{ uri: 'file:///shot.png' }] };
  pickerMock._state.libraryResult = {
    canceled: false,
    assets: [{ uri: 'file:///lib1.png' }, { uri: 'file:///lib2.png' }],
  };
  pickerMock._state.throwOnLaunch = false;
  pickerMock.launchCameraAsync.mockClear();
  pickerMock.launchImageLibraryAsync.mockClear();
}

describe('takePhoto —— 拍照', () => {
  beforeEach(resetState);

  test('已授权：直接拉起相机并返回图片', async () => {
    const r = await takePhoto();
    expect(r.outcome.status).toBe('ok');
    if (r.outcome.status === 'ok') {
      expect(r.images.map((i: SelectedImage) => i.uri)).toEqual(['file:///shot.png']);
      expect(r.images[0].source).toBe('camera');
    }
  });

  test('未授权→允许：先请求权限再拍照', async () => {
    pickerMock._state.cameraPerm = { granted: false, canAskAgain: true };
    const cameraMock = require('expo-camera') as {
      Camera: { requestCameraPermissionsAsync: jest.Mock };
    };
    // 模拟：请求权限时用户点击允许（一次性实现，仅本次生效）
    cameraMock.Camera.requestCameraPermissionsAsync.mockImplementationOnce(async () => ({
      granted: true,
      canAskAgain: true,
    }));
    const r = await takePhoto();
    expect(r.outcome.status).toBe('ok');
    expect(pickerMock.launchCameraAsync).toHaveBeenCalled();
  });

  test('拒绝（非永久）：返回 denied，不崩溃，不拉相机', async () => {
    pickerMock._state.cameraPerm = { granted: false, canAskAgain: true };
    const r = await takePhoto();
    expect(r.outcome.status).toBe('denied');
    if (r.outcome.status === 'denied') {
      expect(r.outcome.permanently).toBe(false);
    }
    expect(pickerMock.launchCameraAsync).not.toHaveBeenCalled();
  });

  test('永久拒绝：返回 denied + permanently=true', async () => {
    pickerMock._state.cameraPerm = { granted: false, canAskAgain: false };
    const r = await takePhoto();
    expect(r.outcome.status).toBe('denied');
    if (r.outcome.status === 'denied') {
      expect(r.outcome.permanently).toBe(true);
    }
    expect(pickerMock.launchCameraAsync).not.toHaveBeenCalled();
  });

  test('用户取消拍照：返回 canceled，无图片', async () => {
    pickerMock._state.cameraResult = { canceled: true, assets: [] };
    const r = await takePhoto();
    expect(r.outcome.status).toBe('canceled');
    if (r.outcome.status === 'canceled') {
      expect(r.images).toHaveLength(0);
    }
  });

  test('相机异常：返回 error 而非崩溃', async () => {
    pickerMock._state.throwOnLaunch = true;
    const r = await takePhoto();
    expect(r.outcome.status).toBe('error');
  });

  test('拍照返回非法 URI：返回 error，不产生脏数据', async () => {
    pickerMock._state.cameraResult = { canceled: false, assets: [{ uri: '' }] };
    const r = await takePhoto();
    expect(r.outcome.status).toBe('error');
  });
});

describe('pickFromLibrary —— 相册多选', () => {
  beforeEach(resetState);

  test('已授权：一次返回多张图片', async () => {
    const r = await pickFromLibrary();
    expect(r.outcome.status).toBe('ok');
    if (r.outcome.status === 'ok') {
      expect(r.images.map((i: SelectedImage) => i.uri)).toEqual(['file:///lib1.png', 'file:///lib2.png']);
      expect(r.images.every((i: SelectedImage) => i.source === 'library')).toBe(true);
    }
  });

  test('拒绝（非永久）：返回 denied', async () => {
    pickerMock._state.libraryPerm = { granted: false, canAskAgain: true };
    const r = await pickFromLibrary();
    expect(r.outcome.status).toBe('denied');
    if (r.outcome.status === 'denied') {
      expect(r.outcome.permanently).toBe(false);
    }
    expect(pickerMock.launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  test('永久拒绝：返回 denied + permanently=true', async () => {
    pickerMock._state.libraryPerm = { granted: false, canAskAgain: false };
    const r = await pickFromLibrary();
    expect(r.outcome.status).toBe('denied');
    if (r.outcome.status === 'denied') {
      expect(r.outcome.permanently).toBe(true);
    }
  });

  test('用户取消选图：返回 canceled，不提示错误', async () => {
    pickerMock._state.libraryResult = { canceled: true, assets: [] };
    const r = await pickFromLibrary();
    expect(r.outcome.status).toBe('canceled');
  });

  test('选择失败：返回 error，不崩溃', async () => {
    pickerMock._state.throwOnLaunch = true;
    const r = await pickFromLibrary();
    expect(r.outcome.status).toBe('error');
  });

  test('返回空 assets：返回 error（避免 0 张假成功）', async () => {
    pickerMock._state.libraryResult = { canceled: false, assets: [] };
    const r = await pickFromLibrary();
    expect(r.outcome.status).toBe('error');
  });

  test('返回含非法 URI 的 assets：只保留合法项', async () => {
    pickerMock._state.libraryResult = {
      canceled: false,
      assets: [{ uri: 'file:///ok.png' }, { uri: '' }, { uri: '   ' }],
    };
    const r = await pickFromLibrary();
    expect(r.outcome.status).toBe('ok');
    if (r.outcome.status === 'ok') {
      expect(r.images.map((i: SelectedImage) => i.uri)).toEqual(['file:///ok.png']);
    }
  });
});
