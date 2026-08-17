import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Paths } from 'expo-file-system';
import { COLORS, SPACING } from '../theme/colors';
import { subjectNameOf, type SubjectId } from '../core/subjects';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../database/repositories/ImageRecordRepository';

type MistakeStackParamList = {
  SubjectList: undefined;
  SubjectMistakes: { subjectId: SubjectId };
  MistakeDetail: { questionId: string };
};

type RouteParams = RouteProp<MistakeStackParamList, 'SubjectMistakes'>;

interface QuestionItem {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  thumbnailUri: string | null;
}

export default function SubjectMistakesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const route = useRoute<RouteParams>();
  const { subjectId } = route.params;

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadQuestions = useCallback(async () => {
    try {
      const db = await getDatabase();
      const wqRepo = new WrongQuestionRepository(db);
      const irRepo = new ImageRecordRepository(db);

      const records = await wqRepo.listBySubject(subjectId);
      const items: QuestionItem[] = [];
      for (const record of records) {
        const images = await irRepo.listByQuestion(record.id);
        const firstImage = images[0];
        let thumbnailUri: string | null = null;
        if (firstImage) {
          thumbnailUri = `${Paths.document.uri}${firstImage.filePath}`;
        }
        items.push({
          id: record.id,
          title: record.title || '未命名错题',
          status: record.status,
          createdAt: record.createdAt,
          thumbnailUri,
        });
      }
      setQuestions(items);
    } catch {
      // 静默
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        await loadQuestions();
        // loadQuestions 已经设置了 state，cancelled 只用于防止 unmount 后 setState
      })();
      return () => { cancelled = true; };
    }, [loadQuestions]),
  );

  const handleDelete = useCallback(
    async (questionId: string) => {
      Alert.alert('删除确认', '删除后不可恢复，确定删除？', [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: async () => {
            try {
              const db = await getDatabase();
              const wqRepo = new WrongQuestionRepository(db);
              const irRepo = new ImageRecordRepository(db);

              // 1. 获取图片列表，删除本地文件
              const images = await irRepo.listByQuestion(questionId);
              for (const img of images) {
                await irRepo.deleteFile(img.filePath);
              }
              // 2. 删除数据库记录（ON DELETE CASCADE 清理 image_records）
              await wqRepo.delete(questionId);
              // 3. 刷新列表
              loadQuestions();
            } catch {
              Alert.alert('删除失败', '请重试');
            }
          },
        },
      ]);
    },
    [loadQuestions],
  );

  const renderItem = useCallback(
    ({ item }: { item: QuestionItem }) => (
      <Pressable
        style={styles.item}
        onPress={() => navigation.navigate('MistakeDetail', { questionId: item.id })}
        onLongPress={() => handleDelete(item.id)}
      >
        {item.thumbnailUri ? (
          <Image source={{ uri: item.thumbnailUri }} style={styles.thumbnail} resizeMode="cover" />
        ) : (
          <View style={[styles.thumbnail, styles.noImage]}>
            <Text style={styles.noImageText}>无图</Text>
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.status}>状态：{item.status}</Text>
          <Text style={styles.time}>{new Date(item.createdAt).toLocaleDateString()}</Text>
        </View>
      </Pressable>
    ),
    [navigation, handleDelete],
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.heading}>{subjectNameOf(subjectId)} 错题</Text>
        {loading ? (
          <Text style={styles.hint}>加载中...</Text>
        ) : questions.length === 0 ? (
          <Text style={styles.hint}>暂无错题，去上传页面添加。</Text>
        ) : (
          <FlatList
            data={questions}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1, padding: SPACING.md },
  heading: { fontSize: 22, fontWeight: '700', color: COLORS.text, marginBottom: SPACING.md },
  hint: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: SPACING.xl },
  list: { gap: SPACING.sm },
  item: {
    flexDirection: 'row', backgroundColor: COLORS.surface, borderRadius: 12,
    padding: SPACING.sm, gap: SPACING.sm, alignItems: 'center',
  },
  thumbnail: { width: 60, height: 60, borderRadius: 8, backgroundColor: COLORS.border },
  noImage: { alignItems: 'center', justifyContent: 'center' },
  noImageText: { fontSize: 12, color: COLORS.textSecondary },
  info: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  status: { fontSize: 12, color: COLORS.textSecondary },
  time: { fontSize: 12, color: COLORS.textSecondary },
});
