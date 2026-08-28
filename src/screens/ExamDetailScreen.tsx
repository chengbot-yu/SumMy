import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { RouteProp } from '@react-navigation/native';
import { getDatabase } from '../database/db';
import { PaperRepository, type PaperRecord } from '../database/repositories/PaperRepository';
import { PaperQuestionRepository, type PaperQuestionRecord } from '../database/repositories/PaperQuestionRepository';
import { generatePaperPdf } from '../features/paper/pdf/paperPdfGenerator';
import { subjectDisplayName } from '../core/subjectNames';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { MathTextRenderer } from '../components/MathTextRenderer';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { SPACING } from '../theme/colors';
import * as Sharing from 'expo-sharing';
import type { ExamsStackParamList } from '../navigation/ExamsStack';

type Props = {
  route: RouteProp<ExamsStackParamList, 'ExamDetail'>;
};

export default function ExamDetailScreen({ route }: Props) {
  const { paperId } = route.params;
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [paper, setPaper] = useState<PaperRecord | null>(null);
  const [questions, setQuestions] = useState<PaperQuestionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pdfing, setPdfing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const db = await getDatabase();
      const paperRepo = new PaperRepository(db);
      const qRepo = new PaperQuestionRepository(db);
      const p = await paperRepo.getPaperById(paperId);
      const qs = await qRepo.getQuestionsByPaperId(paperId);
      setPaper(p);
      setQuestions(qs);
    } catch {
      Alert.alert('加载失败', '无法读取试卷数据');
    } finally {
      setLoading(false);
    }
  }, [paperId]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePdf = useCallback(async () => {
    if (!paper) return;
    if (pdfing) return;
    setPdfing(true);
    try {
      if (questions.length === 0) {
        Alert.alert('无法生成 PDF', '该试卷没有题目');
        return;
      }
      const result = await generatePaperPdf({
        title: paper.title,
        subjectName: subjectDisplayName(paper.subjectId),
        questions: questions.map((q) => ({
          sortOrder: q.sortOrder,
          snapshot: q.snapshot,
        })),
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri);
      } else {
        Alert.alert('PDF 已生成', result.uri);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('PDF 生成失败', msg);
    } finally {
      setPdfing(false);
    }
  }, [paper, questions, pdfing]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <GlassBackdrop />
        <ActivityIndicator color={theme.primary} style={{ marginTop: SPACING.xl }} />
      </SafeAreaView>
    );
  }

  if (!paper) {
    return (
      <SafeAreaView style={styles.safe}>
        <GlassBackdrop />
        <Text style={styles.empty}>试卷不存在</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <GlassBackdrop />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{paper.title}</Text>
        <View style={styles.meta}>
          <Text style={styles.metaText}>科目：{subjectDisplayName(paper.subjectId)}</Text>
          <Text style={styles.metaText}>题目数量：{questions.length}</Text>
          <Text style={styles.metaText}>创建时间：{new Date(paper.createdAt).toLocaleString()}</Text>
        </View>

        <Pressable style={styles.button} onPress={handlePdf} disabled={pdfing}>
          <Text style={styles.buttonText}>{pdfing ? '生成中...' : '生成 PDF / 分享'}</Text>
        </Pressable>

        <Text style={styles.sectionTitle}>题目列表</Text>
        {questions.length === 0 ? (
          <Text style={styles.empty}>暂无题目</Text>
        ) : (
          questions.map((q) => (
            <View key={q.id} style={styles.card}>
              <Text style={styles.cardNo}>第 {q.sortOrder + 1} 题</Text>
              <MathTextRenderer style={styles.cardText}>
                {q.snapshot.questionText || '(无题干)'}
              </MathTextRenderer>
              {Array.isArray(q.snapshot.options) && q.snapshot.options.length > 0 ? (
                <View style={styles.optionsBlock}>
                  {q.snapshot.options.map((o, i) => (
                    <MathTextRenderer key={`${q.id}-${i}`} style={styles.optionText}>
                      {`${o.label}. ${o.text}`}
                    </MathTextRenderer>
                  ))}
                </View>
              ) : null}
                            {q.snapshot.diagramType && q.snapshot.diagramType !== 'none' ? (
                <View style={styles.optionsBlock}>
                  <Text style={styles.optionText}>图示：{q.snapshot.diagramDescription || q.snapshot.diagramType}</Text>
                </View>
              ) : null}
              {q.snapshot.hint ? (
                <View style={styles.optionsBlock}>
                  <Text style={styles.optionText}>提示：{q.snapshot.hint}</Text>
                </View>
              ) : null}
              {q.snapshot.studentAnswer ? (
                <MathTextRenderer style={styles.answerText}>
                  学生答案：{q.snapshot.studentAnswer}
                </MathTextRenderer>
              ) : null}
              {q.snapshot.answer ? (
                <MathTextRenderer style={styles.answerText}>
                  答案：{q.snapshot.answer}
                </MathTextRenderer>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: SPACING.md, paddingBottom: 120, gap: SPACING.md },
  title: { fontSize: 24, fontWeight: '700', color: theme.text },
  meta: { gap: 4 },
  metaText: { fontSize: 14, color: theme.textSecondary },
  button: {
    backgroundColor: theme.glassStrong,
    borderWidth: 0.5,
    borderColor: theme.glassBorder,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: theme.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  buttonText: { color: theme.text, fontSize: 16, fontWeight: '600' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: theme.text, marginTop: SPACING.sm },
  card: {
    backgroundColor: theme.glass,
    borderRadius: 32,
    padding: 20,
    gap: 8,
    shadowColor: theme.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  cardNo: { fontSize: 14, fontWeight: '600', color: theme.text },
  cardText: { fontSize: 15, color: theme.text, lineHeight: 24 },
  optionsBlock: { marginTop: 8, gap: 4 },
  optionText: { fontSize: 14, color: theme.textSecondary, lineHeight: 22 },
  answerText: { marginTop: 12, fontSize: 14, fontWeight: '600', color: theme.text, lineHeight: 22 },
  analysisText: { marginTop: 8, fontSize: 13, color: theme.textSecondary, lineHeight: 22 },
  empty: { color: theme.textSecondary, textAlign: 'center', marginTop: SPACING.lg },
});
