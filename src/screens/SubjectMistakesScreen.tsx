import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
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

type RouteParams = RouteProp<MistakeStackParamList, 'SubjectMistakes'>;

interface QuestionItem {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  thumbnailPath: string | null;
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
        let thumbnailPath: string | null = null;
        if (firstImage) {
          thumbnailPath = `${Paths.document.uri}${firstImage.filePath}`;
        }
        items.push({
          id: record.id,
          title: record.title || '未命名错题',
          status: record.status,
          createdAt: record.createdAt,
          thumbnailPath,
        });
      }
      setQuestions(items);
    } catch {
      // 静默失败
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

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

              // 先获取图片列表，删除文件
              const images = await irRepo.listByQuestion(questionId);
              for (const img of images) {
                await irRepo.deleteFile(img.filePath);
              }
              // 删除数据库记录（级联删除 image_records）
              await wqRepo.delete(questionId);
              // 刷新列表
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
        {item.thumbnailPath ? (
          <Image source={{ uri: item.thumbnailPath }} style={styles.thumbnail} resizeMode="cover" />
        ) : (
          <View style={[styles.thumbnail, styles.thumbnailPlaceholder]}>
            <Text style={styles.placeholderText}>无图</Text>
          </View>
        )}
        <View style={styles.itemInfo}>
          <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.itemStatus}>状态：{item.status}</Text>
          <Text style={styles.itemTime}>{new Date(item.createdAt).toLocaleDateString()}</Text>
        </View>
      </Pressable>
    ),
    [navigation, handleDelete],
  );

  const subjectName = subjectNameOf(subjectId);

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>{subjectName} 错题</Text>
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
  title: { fontSize: 22, fontWeight: '700', color: COLORS.text, marginBottom: SPACING.md },
  hint: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: SPACING.xl },
  list: { gap: SPACING.sm },
  item: {
    flexDirection: 'row', backgroundColor: COLORS.surface, borderRadius: 12,
    padding: SPACING.sm, gap: SPACING.sm, alignItems: 'center',
  },
  thumbnail: { width: 60, height: 60, borderRadius: 8, backgroundColor: COLORS.border },
  thumbnailPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  placeholderText: { fontSize: 12, color: COLORS.textSecondary },
  itemInfo: { flex: 1, gap: 2 },
  itemTitle: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  itemStatus: { fontSize: 12, color: COLORS.textSecondary },
  itemTime: { fontSize: 12, color: COLORS.textSecondary },
});
