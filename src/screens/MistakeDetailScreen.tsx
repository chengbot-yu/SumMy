import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { COLORS, SPACING } from '../theme/colors';
import { subjectNameOf, type SubjectId } from '../core/subjects';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../database/repositories/ImageRecordRepository';
import { Paths } from 'expo-file-system';

type MistakeStackParamList = {
  SubjectList: undefined;
  SubjectMistakes: { subjectId: SubjectId };
  MistakeDetail: { questionId: string };
};

type RouteParams = RouteProp<MistakeStackParamList, 'MistakeDetail'>;

interface DetailData {
  subjectId: SubjectId;
  status: string;
  createdAt: string;
  imagePaths: string[];
}

export default function MistakeDetailScreen() {
  const route = useRoute<RouteParams>();
  const { questionId } = route.params;

  const [data, setData] = useState<DetailData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const db = await getDatabase();
        const wqRepo = new WrongQuestionRepository(db);
        const irRepo = new ImageRecordRepository(db);

        const question = await wqRepo.getById(questionId);
        if (!question) return;

        const images = await irRepo.listByQuestion(questionId);
        const paths = images.map((img) => `${Paths.document.uri}${img.filePath}`);

        setData({
          subjectId: question.subjectId,
          status: question.status,
          createdAt: question.createdAt,
          imagePaths: paths,
        });
      } catch {
        // 静默
      } finally {
        setLoading(false);
      }
    })();
  }, [questionId]);

  if (loading) {
    return (
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.center}><Text>加载中...</Text></View>
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.center}><Text>错题不存在</Text></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>错题详情</Text>

        <View style={styles.field}>
          <Text style={styles.label}>科目</Text>
          <Text style={styles.value}>{subjectNameOf(data.subjectId)}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>状态</Text>
          <Text style={styles.value}>{data.status}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>创建时间</Text>
          <Text style={styles.value}>{new Date(data.createdAt).toLocaleString()}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>图片（{data.imagePaths.length} 张）</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageScroll}>
            {data.imagePaths.map((path, i) => (
              <View key={i} style={styles.imagePlaceholder}>
                <Text style={styles.imagePlaceholderText}>图片 {i + 1}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <Text style={styles.hint}>
          AI 分析、知识点、错因等功能将在后续版本接入。
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, gap: SPACING.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.text },
  field: { gap: SPACING.xs },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  value: { fontSize: 16, color: COLORS.text },
  imageScroll: { flexGrow: 0 },
  imagePlaceholder: {
    width: 120, height: 120, borderRadius: 8, backgroundColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center', marginRight: SPACING.sm,
  },
  imagePlaceholderText: { fontSize: 12, color: COLORS.textSecondary },
  hint: { fontSize: 13, color: COLORS.textSecondary, fontStyle: 'italic', marginTop: SPACING.md },
});
