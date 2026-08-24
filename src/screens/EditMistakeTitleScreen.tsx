/**
 * src/screens/EditMistakeTitleScreen.tsx —— 错题标题编辑页。
 */

import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { SPACING } from '../theme/colors';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import type { MistakeStackParamList } from '../navigation/MistakeStack';

type RouteParams = RouteProp<MistakeStackParamList, 'EditTitle'>;

export default function EditMistakeTitleScreen() {
  const route = useRoute<RouteParams>();
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [title, setTitle] = useState(route.params.currentTitle);
  const [saving, setSaving] = useState(false);

  const handleCancel = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleSave = useCallback(async () => {
    const next = title.trim();
    if (!next) {
      Alert.alert('提示', '标题不能为空');
      return;
    }
    setSaving(true);
    try {
      const db = await getDatabase();
      const repo = new WrongQuestionRepository(db);
      await repo.update(route.params.questionId, { title: next });
      navigation.goBack();
    } catch {
      Alert.alert('保存失败', '请稍后重试');
    } finally {
      setSaving(false);
    }
  }, [title, navigation, route.params.questionId]);

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
      <View style={styles.content}>
        <Text style={styles.label}>错题标题</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="输入标题"
          placeholderTextColor={theme.textMuted}
        />

        <View style={styles.actions}>
          <Pressable style={[styles.btn, styles.cancelBtn]} onPress={handleCancel} disabled={saving}>
            <Text style={styles.cancelText}>取消</Text>
          </Pressable>
          <Pressable style={[styles.btn, styles.saveBtn, saving && styles.disabled]} onPress={handleSave} disabled={saving}>
            <Text style={styles.saveText}>{saving ? '保存中...' : '保存'}</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { padding: SPACING.md, paddingBottom: 120, gap: SPACING.md },
    label: { fontSize: 14, fontWeight: '600', color: theme.textSecondary },
    input: {
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.glassBorder,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 16,
      color: theme.text,
      backgroundColor: theme.glassLight,
    },
    actions: { flexDirection: 'row', gap: 12, marginTop: SPACING.sm },
    btn: { flex: 1, borderRadius: 24, paddingVertical: 14, alignItems: 'center' },
    cancelBtn: { backgroundColor: theme.glass, borderWidth: 0.5, borderColor: theme.glassBorder },
    cancelText: { color: theme.textSecondary, fontSize: 16, fontWeight: '600' },
    saveBtn: { backgroundColor: theme.glassStrong, borderWidth: 0.5, borderColor: theme.glassBorder },
    saveText: { color: theme.text, fontSize: 16, fontWeight: '600' },
    disabled: { opacity: 0.5 },
  });
