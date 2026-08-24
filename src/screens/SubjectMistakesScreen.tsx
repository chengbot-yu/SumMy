import React, { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Paths } from 'expo-file-system';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { SPACING } from '../theme/colors';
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
  subCount: number;
}

export default function SubjectMistakesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const route = useRoute<RouteParams>();
  const { subjectId } = route.params;
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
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
              const images = await irRepo.listByQuestion(questionId);
              for (const img of images) {
                await irRepo.deleteFile(img.filePath);
              }
              await wqRepo.delete(questionId);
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
    [navigation, handleDelete, selectionMode, selectedIds, handleToggleSelect, styles],
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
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

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { flex: 1, padding: SPACING.md },
    headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
    heading: { fontSize: 22, fontWeight: '700', color: theme.text },
    selectBtn: { fontSize: 15, color: theme.primary, fontWeight: '600' },
    hint: { fontSize: 14, color: theme.textSecondary, textAlign: 'center', marginTop: SPACING.xl },
    list: { gap: SPACING.sm, paddingBottom: 120 },
    item: {
      flexDirection: 'row', backgroundColor: theme.glass, borderRadius: 32,
      padding: 14, gap: 12, alignItems: 'center',
      shadowColor: theme.shadow, shadowOpacity: 0.08, shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 }, elevation: 3,
    },
    itemChecked: { borderWidth: 1, borderColor: theme.primary },
    checkbox: {
      width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: theme.glassBorderSoft,
      alignItems: 'center', justifyContent: 'center',
    },
    checkboxChecked: { backgroundColor: theme.glassStrong, borderColor: theme.primary },
    checkboxMark: { color: theme.primary, fontSize: 13, fontWeight: '700' },
    thumbnail: { width: 64, height: 64, borderRadius: 18 },
    noImage: { alignItems: 'center', justifyContent: 'center' },
    noImageText: { fontSize: 12, color: theme.textSecondary },
    info: { flex: 1, gap: 2 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    title: { fontSize: 15, fontWeight: '600', color: theme.text, flexShrink: 1 },
    favIcon: { color: theme.warning, fontSize: 14 },
    subCountText: { fontSize: 12, color: theme.textSecondary },
    status: { fontSize: 12, color: theme.textSecondary },
    time: { fontSize: 12, color: theme.textSecondary },
    selectionBar: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      marginTop: SPACING.sm, paddingTop: SPACING.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border,
    },
    selectionText: { fontSize: 14, color: theme.text },
    createBtn: { backgroundColor: theme.glassStrong, borderWidth: 0.5, borderColor: theme.glassBorder, borderRadius: 24, paddingHorizontal: SPACING.lg, paddingVertical: 12 },
    createBtnDisabled: { opacity: 0.4 },
    createBtnText: { color: theme.text, fontWeight: '600' },
  });
