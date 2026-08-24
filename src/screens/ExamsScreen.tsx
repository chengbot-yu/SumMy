import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { GlassCard } from '../components/GlassCard';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { typography } from '../theme/glass';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { getDatabase } from '../database/db';
import { PaperRepository, type PaperRecord } from '../database/repositories/PaperRepository';
import { subjectDisplayName } from '../core/subjectNames';
import type { ExamsStackParamList } from '../navigation/ExamsStack';

export default function ExamsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ExamsStackParamList>>();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [papers, setPapers] = useState<PaperRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const enterAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enterAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, [enterAnim]);

  const loadPapers = useCallback(async () => {
    setLoading(true);
    try {
      const db = await getDatabase();
      const repo = new PaperRepository(db);
      const list = await repo.listPapers();
      setPapers(list);
    } catch {
      // 列表加载失败保持现状
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPapers();
    }, [loadPapers]),
  );

  const handleCreate = useCallback(() => {
    navigation.navigate('ExamCreate');
  }, [navigation]);

  const handleOpen = useCallback(
    (paperId: string) => {
      navigation.navigate('ExamDetail', { paperId });
    },
    [navigation],
  );

  const handleDelete = useCallback(
    (paper: PaperRecord) => {
      Alert.alert('删除试卷', '确定删除该试卷？\n\n删除后无法恢复。', [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: async () => {
            try {
              const db = await getDatabase();
              const repo = new PaperRepository(db);
              await repo.deletePaper(paper.id);
              await loadPapers();
            } catch {
              Alert.alert('删除失败', '请稍后重试');
            }
          },
        },
      ]);
    },
    [loadPapers],
  );

  const renderPaper = useCallback(
    ({ item, index }: { item: PaperRecord; index: number }) => (
      <Animated.View
        style={{
          opacity: enterAnim,
          transform: [
            { translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [20 + index * 6, 0] }) },
            { scale: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
          ],
        }}
      >
        <GlassCard style={{ padding: 16 }}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleWrap}>
              <View style={styles.iconCircle}>
                <Ionicons name="document-text" size={18} color={theme.primary} />
              </View>
              <AnimatedPressable onPress={() => handleOpen(item.id)}>
                <Text style={[styles.cardTitle, typography.bodyLarge]}>{item.title}</Text>
                <Text style={[styles.cardMeta, typography.caption]}>
                  {subjectDisplayName(item.subjectId)} · {item.questionCount} 题
                </Text>
                <Text style={[styles.cardMeta, typography.caption]}>
                  {new Date(item.createdAt).toLocaleString()}
                </Text>
              </AnimatedPressable>
            </View>
            <Pressable style={styles.deleteBtn} onPress={() => handleDelete(item)} hitSlop={8}>
              <Ionicons name="trash-outline" size={16} color={theme.danger} />
            </Pressable>
          </View>
        </GlassCard>
      </Animated.View>
    ),
    [enterAnim, handleOpen, handleDelete, theme],
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
      <View style={styles.content}>
        <Animated.View style={{ opacity: enterAnim, transform: [{ translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>
          <Text style={[styles.title, typography.headingLarge]}>试卷</Text>
          <Text style={[styles.subtitle, typography.caption]}>AI 生成中心 · 创建 / 查看 / 删除</Text>
        </Animated.View>

        <AnimatedPressable style={styles.createBtn} onPress={handleCreate}>
          <Ionicons name="sparkles" size={18} color={theme.text} />
          <Text style={styles.createBtnText}>新建试卷</Text>
        </AnimatedPressable>

        {loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : papers.length === 0 ? (
          <Text style={[styles.empty, typography.bodyMedium]}>还没有试卷{'\n'}创建一份错题试卷开始练习</Text>
        ) : (
          <FlatList
            data={papers}
            keyExtractor={(p) => p.id}
            renderItem={renderPaper}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { flex: 1, padding: 20, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 16 },
    title: { color: theme.text },
    subtitle: { color: theme.textSecondary, marginTop: 4 },
    createBtn: {
      flexDirection: 'row',
      gap: 8,
      backgroundColor: theme.glass,
      borderWidth: 0.5,
      borderColor: theme.glassBorder,
      borderRadius: 28,
      paddingVertical: 16,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: theme.shadow,
      shadowOpacity: 0.08,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    createBtnText: { color: theme.text, fontSize: 16, fontWeight: '700' },
    empty: { color: theme.textSecondary, textAlign: 'center', marginTop: 40 },
    list: { gap: 12, paddingBottom: 120 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitleWrap: { flexDirection: 'row', gap: 10, alignItems: 'center', flex: 1 },
    iconCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
    cardTitle: { color: theme.text, fontWeight: '600' },
    cardMeta: { color: theme.textSecondary, marginTop: 2 },
    deleteBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  });
