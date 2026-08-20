import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Paths } from 'expo-file-system';
import { COLORS, SPACING } from '../theme/colors';
import { subjectNameOf, type SubjectId } from '../core/subjects';
import { countVisionQuestions } from '../core/visionQuestionCount';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../database/repositories/ImageRecordRepository';
import { toggleQuestionSelection } from '../features/paper/paperFlow';
import PaperCreateModal from '../features/paper/ui/PaperCreateModal';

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
  favorite: boolean;
  /** 多题模式下子题数量（1=单题，>1=多题）。 */
  subCount: number;
}

export default function SubjectMistakesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const route = useRoute<RouteParams>();
  const { subjectId } = route.params;

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);

  // ── Phase 9.5：试卷选择模式（创建试卷最小闭环）──
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modalVisible, setModalVisible] = useState(false);

  const handleToggleMode = useCallback(() => {
    setSelectionMode((prev) => {
      const next = !prev;
      if (!next) setSelectedIds([]);
      return next;
    });
  }, []);

  const handleToggleSelect = useCallback((questionId: string) => {
    setSelectedIds((prev) => toggleQuestionSelection(prev, questionId));
  }, []);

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
        // 解析子题数量（从 vision_result.questions）
        const raw = await wqRepo.getRawById(record.id);
        const subCount = countVisionQuestions(raw?.vision_result);
        items.push({
          id: record.id,
          title: record.title || '未命名错题',
          status: record.status,
          createdAt: record.createdAt,
          thumbnailUri,
          favorite: record.favorite,
          subCount,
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
    ({ item }: { item: QuestionItem }) => {
      if (selectionMode) {
        const checked = selectedIds.includes(item.id);
        return (
          <Pressable
            style={[styles.item, checked && styles.itemChecked]}
            onPress={() => handleToggleSelect(item.id)}
          >
            <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
              {checked ? <Text style={styles.checkboxMark}>✓</Text> : null}
            </View>
            {item.thumbnailUri ? (
              <Image source={{ uri: item.thumbnailUri }} style={styles.thumbnail} resizeMode="cover" />
            ) : (
              <View style={[styles.thumbnail, styles.noImage]}>
                <Text style={styles.noImageText}>无图</Text>
              </View>
            )}
            <View style={styles.info}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                {item.subCount > 1 ? <Text style={styles.subCountText}>· {item.subCount}题</Text> : null}
              </View>
              <Text style={styles.time}>{new Date(item.createdAt).toLocaleDateString()}</Text>
            </View>
          </Pressable>
        );
      }
      return (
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
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
              {item.favorite ? <Text style={styles.favIcon}>★</Text> : null}
              {item.subCount > 1 ? <Text style={styles.subCountText}>· {item.subCount}题</Text> : null}
            </View>
            <Text style={styles.status}>状态：{item.status}</Text>
            <Text style={styles.time}>{new Date(item.createdAt).toLocaleDateString()}</Text>
          </View>
        </Pressable>
      );
    },
    [navigation, handleDelete, selectionMode, selectedIds, handleToggleSelect],
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.content}>
        <View style={styles.headRow}>
          <Text style={styles.heading}>{subjectNameOf(subjectId)} 错题</Text>
          <Pressable onPress={handleToggleMode} hitSlop={8}>
            <Text style={styles.selectBtn}>{selectionMode ? '取消' : '选择'}</Text>
          </Pressable>
        </View>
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

        {selectionMode ? (
          <View style={styles.selectionBar}>
            <Text style={styles.selectionText}>已选 {selectedIds.length} 题</Text>
            <Pressable
              style={[styles.createBtn, selectedIds.length === 0 && styles.createBtnDisabled]}
              disabled={selectedIds.length === 0}
              onPress={() => setModalVisible(true)}
            >
              <Text style={styles.createBtnText}>创建试卷</Text>
            </Pressable>
          </View>
        ) : null}

        <PaperCreateModal
          visible={modalVisible}
          subjectId={subjectId}
          subjectName={subjectNameOf(subjectId)}
          selectedIds={selectedIds}
          onClose={() => setModalVisible(false)}
          onDone={() => {
            setModalVisible(false);
            setSelectionMode(false);
            setSelectedIds([]);
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { flex: 1, padding: SPACING.md },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
  heading: { fontSize: 22, fontWeight: '700', color: COLORS.text },
  selectBtn: { fontSize: 15, color: COLORS.primary, fontWeight: '600' },
  hint: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: SPACING.xl },
  list: { gap: SPACING.sm },
  item: {
    flexDirection: 'row', backgroundColor: COLORS.surface, borderRadius: 12,
    padding: SPACING.sm, gap: SPACING.sm, alignItems: 'center',
  },
  itemChecked: { borderWidth: 1, borderColor: COLORS.primary },
  checkbox: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: COLORS.border,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  checkboxMark: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  thumbnail: { width: 60, height: 60, borderRadius: 8, backgroundColor: COLORS.border },
  noImage: { alignItems: 'center', justifyContent: 'center' },
  noImageText: { fontSize: 12, color: COLORS.textSecondary },
  info: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 15, fontWeight: '600', color: COLORS.text, flexShrink: 1 },
  favIcon: { color: '#F5A623', fontSize: 14 },
  subCountText: { fontSize: 12, color: COLORS.textSecondary },
  status: { fontSize: 12, color: COLORS.textSecondary },
  time: { fontSize: 12, color: COLORS.textSecondary },
  selectionBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: SPACING.sm, paddingTop: SPACING.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border,
  },
  selectionText: { fontSize: 14, color: COLORS.text },
  createBtn: { backgroundColor: COLORS.primary, borderRadius: 8, paddingHorizontal: SPACING.lg, paddingVertical: 10 },
  createBtnDisabled: { opacity: 0.4 },
  createBtnText: { color: '#FFF', fontWeight: '600' },
});
