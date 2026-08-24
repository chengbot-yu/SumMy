import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { SPACING } from '../theme/colors';
import { SUBJECTS, type SubjectId } from '../core/subjects';
import { generatePaper, type PaperDifficultyFilter } from '../features/paper/paperGenerator';
import type { ExamsStackParamList } from '../navigation/ExamsStack';

const DIFFICULTY_OPTIONS: Array<{ label: string; value?: PaperDifficultyFilter }> = [
  { label: '不限', value: undefined },
  { label: '简单', value: 'easy' },
  { label: '中等', value: 'medium' },
  { label: '困难', value: 'hard' },
];

export default function ExamCreateScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ExamsStackParamList>>();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [subject, setSubject] = useState<SubjectId>('math');
  const [difficulty, setDifficulty] = useState<PaperDifficultyFilter | undefined>(undefined);
  const [questionCount, setQuestionCount] = useState('1');
  const [knowledgePoints, setKnowledgePoints] = useState('');
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState('');

  const parsedCount = useMemo(() => {
    const n = Number(questionCount);
    return Number.isInteger(n) && n > 0 ? n : 1;
  }, [questionCount]);

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setProgress('');
    try {
      const kps = knowledgePoints
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const result = await generatePaper({
        subject,
        questionCount: parsedCount,
        ...(difficulty ? { difficulty } : {}),
        ...(kps.length > 0 ? { knowledgePoints: kps } : {}),
        aiGenerate: true,
        onProgress: (current, total) => setProgress(`正在生成第 ${current}/${total} 题...`),
      });
      navigation.replace('ExamDetail', { paperId: result.paper.id });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('生成失败', msg);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <GlassBackdrop />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>新建试卷</Text>

        <Text style={styles.label}>科目</Text>
        <View style={styles.chipRow}>
          {SUBJECTS.map((s) => (
            <Pressable
              key={s.id}
              style={[styles.chip, subject === s.id && styles.chipActive]}
              onPress={() => setSubject(s.id)}
            >
              <Text style={subject === s.id ? styles.chipTextActive : styles.chipText}>{s.name}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>难度</Text>
        <View style={styles.chipRow}>
          {DIFFICULTY_OPTIONS.map((opt) => (
            <Pressable
              key={opt.label}
              style={[styles.chip, difficulty === opt.value && styles.chipActive]}
              onPress={() => setDifficulty(opt.value)}
            >
              <Text style={difficulty === opt.value ? styles.chipTextActive : styles.chipText}>
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>知识点（可留空；多个用逗号分隔）</Text>
        <TextInput
          style={styles.input}
          value={knowledgePoints}
          onChangeText={setKnowledgePoints}
          placeholder="例如：二次函数, 数列"
          autoCapitalize="none"
          autoCorrect={false}
        />

        <Text style={styles.label}>题目数量</Text>
        <TextInput
          style={styles.input}
          value={questionCount}
          onChangeText={setQuestionCount}
          keyboardType="number-pad"
          placeholder="1"
        />

        <Pressable style={styles.button} onPress={handleGenerate} disabled={generating}>
          <Text style={styles.buttonText}>{generating ? (progress || '正在分析错题...') : '生成试卷'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: SPACING.md, paddingBottom: 120, gap: SPACING.md },
  title: { fontSize: 26, fontWeight: '700', color: theme.text },
  label: { fontSize: 14, color: theme.textSecondary, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 0.5,
    borderColor: theme.glassBorder,
    backgroundColor: theme.glass,
  },
  chipActive: { backgroundColor: theme.glassStrong, borderColor: theme.glassBorder },
  chipText: { color: theme.text },
  chipTextActive: { color: theme.text, fontWeight: '600' },
  input: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: theme.text,
    borderWidth: 0.5,
    borderColor: theme.glassBorder,
  },
  button: {
    backgroundColor: theme.glassStrong,
    borderWidth: 0.5,
    borderColor: theme.glassBorder,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: SPACING.sm,
    shadowColor: theme.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  buttonText: { color: theme.text, fontSize: 16, fontWeight: '600' },
});
