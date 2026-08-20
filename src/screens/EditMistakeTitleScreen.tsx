/**
 * src/screens/EditMistakeTitleScreen.tsx —— 错题标题编辑页。
 *
 * 功能：修改错题标题，保存后返回并刷新。
 */

import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, SPACING } from '../theme/colors';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import type { MistakeStackParamList } from '../navigation/MistakeStack';

type RouteParams = RouteProp<MistakeStackParamList, 'EditTitle'>;

export default function EditMistakeTitleScreen() {
  const route = useRoute<RouteParams>();
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const { questionId, currentTitle } = route.params;

  const [title, setTitle] = useState(currentTitle ?? '');
  const [saving, setSaving] = useState(false);

  const handleCancel = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleSave = useCallback(async () => {
    const trimmed = title.trim();
    if (trimmed.length === 0) {
      Alert.alert('提示', '标题不能为空');
      return;
    }
    if (trimmed === currentTitle) {
      navigation.goBack();
      return;
    }

    setSaving(true);
    try {
      const db = await getDatabase();
      const wqRepo = new WrongQuestionRepository(db);
      await wqRepo.update(questionId, { title: trimmed });
      navigation.goBack();
    } catch {
      Alert.alert('保存失败', '请重试');
    } finally {
      setSaving(false);
    }
  }, [title, currentTitle, questionId, navigation]);

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.label}>错题标题</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="请输入标题"
          placeholderTextColor={COLORS.textSecondary}
          maxLength={100}
          autoFocus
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

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, gap: SPACING.md },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontSize: 16,
    color: COLORS.text,
  },
  actions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm },
  btn: { flex: 1, borderRadius: 12, paddingVertical: SPACING.md, alignItems: 'center' },
  cancelBtn: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelText: { color: COLORS.textSecondary, fontSize: 16, fontWeight: '600' },
  saveBtn: { backgroundColor: COLORS.primary },
  saveText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
