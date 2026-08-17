import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useFocusEffect, type RouteProp } from '@react-navigation/native';
import { Paths } from 'expo-file-system';
import { COLORS, SPACING } from '../theme/colors';
import { subjectNameOf, type SubjectId } from '../core/subjects';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../database/repositories/ImageRecordRepository';
import { useCallback } from 'react';

type MistakeStackParamList = {
  SubjectList: undefined;
  SubjectMistakes: { subjectId: SubjectId };
  MistakeDetail: { questionId: string };
};

type RouteParams = RouteProp<MistakeStackParamList, 'MistakeDetail'>;

interface DetailData {
  subjectId: SubjectId;
  title: string;
  status: string;
  createdAt: string;
  imageUris: string[];
}

export default function MistakeDetailScreen() {
  const route = useRoute<RouteParams>();
  const { questionId } = route.params;

  const [data, setData] = useState<DetailData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const db = await getDatabase();
      const wqRepo = new WrongQuestionRepository(db);
      const irRepo = new ImageRecordRepository(db);

      const question = await wqRepo.getById(questionId);
      if (!question) return;

      const images = await irRepo.listByQuestion(questionId);
      const uris = images.map((img) => `${Paths.document.uri}${img.filePath}`);

      setData({
        subjectId: question.subjectId,
        title: question.title,
        status: question.status,
        createdAt: question.createdAt,
        imageUris: uris,
      });
    } catch {
      // 静默
    } finally {
      setLoading(false);
    }
  }, [questionId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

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
        <Text style={styles.title}>{data.title}</Text>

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

        {data.imageUris.length > 0 && (
          <View style={styles.field}>
            <Text style={styles.label}>图片（{data.imageUris.length} 张）</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageScroll}>
              {data.imageUris.map((uri, i) => (
                <Image key={i} source={{ uri }} style={styles.image} resizeMode="cover" />
              ))}
            </ScrollView>
          </View>
        )}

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
  image: {
    width: 150, height: 150, borderRadius: 8, backgroundColor: COLORS.border,
    marginRight: SPACING.sm,
  },
  hint: { fontSize: 13, color: COLORS.textSecondary, fontStyle: 'italic', marginTop: SPACING.md },
});
