/**
 * src/screens/ProfileScreen.tsx
 * SumMy 我的页面 —— Apple 设置式空间布局 + 主题/资料编辑。
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { typography } from '../theme/glass';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors, ThemeMode } from '../theme/theme';
import { getLocalProviderById } from '../ai/providerStorage';
import { testProviderConnection } from '../ai/localAiClient';
import { getDatabase } from '../database/db';
import { SettingsRepository } from '../database/repositories/SettingsRepository';
import AIProviderManager from '../features/aiConfig/AIProviderManager';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function ProfileScreen() {
  const { theme, mode, setMode, profile, updateProfile } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [testing, setTesting] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [draftNickname, setDraftNickname] = useState(profile.nickname);
  const [draftAvatarUri, setDraftAvatarUri] = useState<string | undefined>(profile.avatarUri);
  const [textAiEnabled, setTextAiEnabled] = useState(false);
  const [imageAiEnabled, setImageAiEnabled] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const db = await getDatabase();
        const repo = new SettingsRepository(db);
        const [selectedPid, selectedModel, analysisPid, analysisModel, visionPid, visionModel] = await Promise.all([
          repo.get('ai_selected_provider_id'),
          repo.get('ai_selected_model'),
          repo.get('ai_analysis_provider_id'),
          repo.get('ai_analysis_model'),
          repo.get('ai_vision_provider_id'),
          repo.get('ai_vision_model'),
        ]);

        const textProviderId = analysisPid || selectedPid;
        const textModel = analysisModel || selectedModel;
        const textProvider = textProviderId ? await getLocalProviderById(textProviderId) : null;
        setTextAiEnabled(!!(textProvider && textProvider.apiKey.trim() && textModel));

        const visionProvider = visionPid ? await getLocalProviderById(visionPid) : null;
        setImageAiEnabled(!!(visionProvider && visionProvider.apiKey.trim() && visionModel));
      } catch {
        // 数据库不可用时保持未启用
      }
    })();
  }, []);

  const handleApiTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const db = await getDatabase();
      const repo = new SettingsRepository(db);
      const providerId = await repo.get('ai_selected_provider_id');
      const provider = providerId ? await getLocalProviderById(providerId) : null;
      if (!provider) {
        Alert.alert('AI 连接测试失败', '请先配置并选择 AI Provider');
        return;
      }
      const result = await testProviderConnection(provider, '请返回一个简短的测试结果');
      if (result.success) {
        Alert.alert('AI 连接测试成功', `模型：${result.model ?? 'unknown'}`);
      } else {
        Alert.alert('AI 连接测试失败', result.error ?? '未知错误');
      }
    } catch {
      Alert.alert('AI 连接测试失败', '网络连接异常');
    } finally {
      setTesting(false);
    }
  };

  const openEditProfile = () => {
    setDraftNickname(profile.nickname);
    setDraftAvatarUri(profile.avatarUri);
    setShowEditProfile(true);
  };

  const toggleAiSettings = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setShowAiSettings((v) => !v);
  };

  const pickAvatar = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) {
        const sourceUri = result.assets[0].uri;
        try {
          const dest = new File(Paths.document, 'avatar.jpg');
          if (dest.exists) dest.delete();
          await new File(sourceUri).copy(dest);
          setDraftAvatarUri(dest.uri);
        } catch {
          setDraftAvatarUri(sourceUri);
        }
      }
    } catch {
      Alert.alert('选择头像失败', '请重试');
    }
  };

  const saveProfile = () => {
    const name = draftNickname.trim() || 'SumMy 用户';
    updateProfile({ nickname: name, avatarUri: draftAvatarUri });
    setShowEditProfile(false);
  };

  const selectTheme = (next: ThemeMode) => {
    setMode(next);
    setShowThemeModal(false);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* 顶部用户区域 */}
        <View style={styles.userSection}>
          <View style={styles.avatarHalo}>
            {profile.avatarUri ? (
              <Image source={{ uri: profile.avatarUri }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatar}>
                <Ionicons name="person" size={30} color={theme.textSecondary} />
              </View>
            )}
          </View>
          <Text style={[styles.userName, typography.headingMedium]}>{profile.nickname}</Text>
        </View>

        {/* 核心信息区域 */}
        <View style={styles.coreGlass}>
          <View style={styles.coreItem}>
            <Text style={[styles.coreValue, typography.title]}>
              {textAiEnabled ? '已启用' : '未启用'}
            </Text>
            <Text style={[styles.coreLabel, typography.caption]}>文字 AI</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.coreItem}>
            <Text style={[styles.coreValue, typography.title]}>
              {imageAiEnabled ? '已启用' : '未启用'}
            </Text>
            <Text style={[styles.coreLabel, typography.caption]}>图像 AI</Text>
          </View>
        </View>

        {/* 设置区域 */}
        <View style={styles.settingsGroup}>
          <Pressable style={styles.row} onPress={() => setShowThemeModal(true)}>
            <View style={styles.rowIcon}>
              <Ionicons name="color-palette" size={18} color={theme.textSecondary} />
            </View>
            <Text style={[styles.rowText, typography.bodyLarge]}>主题</Text>
            <Text style={[styles.rowValue, typography.caption]}>{mode === 'dark' ? '深色' : '浅色'}</Text>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </Pressable>

          <Pressable style={styles.row} onPress={openEditProfile}>
            <View style={styles.rowIcon}>
              <Ionicons name="create" size={18} color={theme.textSecondary} />
            </View>
            <Text style={[styles.rowText, typography.bodyLarge]}>编辑资料</Text>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </Pressable>

          <Pressable style={styles.row} onPress={toggleAiSettings}>
            <View style={styles.rowIcon}>
              <Ionicons name="sparkles" size={18} color={theme.textSecondary} />
            </View>
            <Text style={[styles.rowText, typography.bodyLarge]}>AI 设置</Text>
            <Text style={[styles.rowValue, typography.caption]}>
              {showAiSettings ? '收起' : '配置'}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </Pressable>

          <Pressable style={styles.row} onPress={handleApiTest} disabled={testing}>
            <View style={styles.rowIcon}>
              <Ionicons name="flash" size={18} color={theme.textSecondary} />
            </View>
            <Text style={[styles.rowText, typography.bodyLarge]}>
              {testing ? '测试中…' : 'AI 连接测试'}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </Pressable>

          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="information-circle" size={18} color={theme.textSecondary} />
            </View>
            <Text style={[styles.rowText, typography.bodyLarge]}>版本</Text>
            <Text style={[styles.rowValue, typography.caption]}>1.0.0</Text>
          </View>
        </View>

        {/* AI 设置展开区 */}
        {showAiSettings ? (
          <View style={styles.aiSettings}>
            <AIProviderManager />
          </View>
        ) : null}

        <Text style={[styles.footer, typography.caption]}>SumMy · Local First</Text>
      </ScrollView>

      {/* 主题选择 Modal */}
      <Modal visible={showThemeModal} transparent animationType="fade" onRequestClose={() => setShowThemeModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, typography.title]}>主题</Text>
            <Pressable style={[styles.themeOption, mode === 'light' && styles.themeOptionActive]} onPress={() => selectTheme('light')}>
              <Text style={styles.themeOptionText}>浅色模式</Text>
              {mode === 'light' ? <Ionicons name="checkmark-circle" size={20} color={theme.primary} /> : null}
            </Pressable>
            <Pressable style={[styles.themeOption, mode === 'dark' && styles.themeOptionActive]} onPress={() => selectTheme('dark')}>
              <Text style={styles.themeOptionText}>深色模式</Text>
              {mode === 'dark' ? <Ionicons name="checkmark-circle" size={20} color={theme.primary} /> : null}
            </Pressable>
            <Pressable style={styles.modalCancel} onPress={() => setShowThemeModal(false)}>
              <Text style={styles.modalCancelText}>取消</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* 编辑资料 Modal */}
      <Modal visible={showEditProfile} transparent animationType="fade" onRequestClose={() => setShowEditProfile(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, typography.title]}>编辑资料</Text>
            <Pressable onPress={pickAvatar} style={styles.avatarPicker}>
              {draftAvatarUri ? (
                <Image source={{ uri: draftAvatarUri }} style={styles.avatarPreview} />
              ) : (
                <Ionicons name="person" size={40} color={theme.textSecondary} />
              )}
              <Text style={styles.avatarPickerText}>选择头像</Text>
            </Pressable>
            <TextInput
              style={styles.input}
              value={draftNickname}
              onChangeText={setDraftNickname}
              placeholder="昵称"
              placeholderTextColor={theme.textMuted}
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancel} onPress={() => setShowEditProfile(false)}>
                <Text style={styles.modalCancelText}>取消</Text>
              </Pressable>
              <Pressable style={styles.modalSave} onPress={saveProfile}>
                <Text style={styles.modalSaveText}>保存</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    scroll: { flex: 1 },
    content: { padding: 28, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' },
    userSection: {
      alignItems: 'center',
      paddingTop: 64,
      paddingBottom: 48,
    },
    avatarHalo: {
      width: 108,
      height: 108,
      borderRadius: 54,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 20,
      shadowColor: theme.shadow,
      shadowOpacity: 0.12,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
      elevation: 4,
    },
    avatar: {
      width: 84,
      height: 84,
      borderRadius: 42,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImage: {
      width: 84,
      height: 84,
      borderRadius: 42,
    },
    userName: { color: theme.text, marginTop: 4 },
    userDesc: { color: theme.textSecondary, marginTop: 6, letterSpacing: 0.8 },
    coreGlass: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.glass,
      borderRadius: 32,
      borderWidth: 0.5,
      borderColor: theme.glassBorder,
      paddingVertical: 22,
      paddingHorizontal: 12,
      marginBottom: 24,
      shadowColor: theme.shadow,
      shadowOpacity: 0.08,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 8 },
      elevation: 4,
    },
    coreItem: { flex: 1, alignItems: 'center', gap: 6 },
    coreValue: { color: theme.text, fontWeight: '700' },
    coreLabel: { color: theme.textSecondary, letterSpacing: 0.6 },
    divider: { width: StyleSheet.hairlineWidth, height: 36, backgroundColor: theme.border },
    settingsGroup: {
      backgroundColor: theme.glass,
      borderRadius: 32,
      borderWidth: 0.5,
      borderColor: theme.glassBorder,
      overflow: 'hidden',
      marginBottom: 24,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingHorizontal: 18,
      paddingVertical: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    rowIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowText: { color: theme.text, flex: 1 },
    rowValue: { color: theme.textSecondary },
    aiSettings: {
      marginBottom: 24,
      borderRadius: 32,
      borderWidth: 0.5,
      borderColor: theme.glassBorder,
      backgroundColor: theme.glass,
      shadowColor: theme.shadow,
      shadowOpacity: 0.08,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 8 },
      elevation: 4,
      overflow: 'hidden',
    },
    footer: {
      color: theme.textSecondary,
      textAlign: 'center',
      letterSpacing: 1,
      marginTop: 8,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.4)',
      justifyContent: 'center',
      padding: 32,
    },
    modalCard: {
      backgroundColor: theme.surface,
      borderRadius: 28,
      borderWidth: 0.5,
      borderColor: theme.glassBorder,
      padding: 20,
      gap: 12,
      shadowColor: theme.shadow,
      shadowOpacity: 0.2,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 12 },
      elevation: 12,
    },
    modalTitle: { color: theme.text, textAlign: 'center' },
    themeOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.glassBorder,
    },
    themeOptionActive: { borderColor: theme.primary, backgroundColor: theme.glassLight },
    themeOptionText: { color: theme.text, fontSize: 16 },
    modalCancel: {
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: 18,
      backgroundColor: theme.glassLight,
    },
    modalCancelText: { color: theme.textSecondary, fontSize: 15, fontWeight: '600' },
    modalSave: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: 18,
      backgroundColor: theme.glassStrong,
    },
    modalSaveText: { color: theme.text, fontSize: 15, fontWeight: '700' },
    modalActions: { flexDirection: 'row', gap: 12 },
    avatarPicker: {
      alignItems: 'center',
      gap: 8,
      paddingVertical: 12,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.glassBorder,
      borderStyle: 'dashed',
    },
    avatarPreview: { width: 72, height: 72, borderRadius: 36 },
    avatarPickerText: { color: theme.textSecondary, fontSize: 14 },
    input: {
      borderWidth: 1,
      borderColor: theme.glassBorder,
      borderRadius: 18,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: 16,
      color: theme.text,
      backgroundColor: theme.glassLight,
    },
  });
