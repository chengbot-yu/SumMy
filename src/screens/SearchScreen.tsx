/**
 * src/screens/SearchScreen.tsx —— 本地搜索结果页。
 */

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { GlassCard } from '../components/GlassCard';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { typography } from '../theme/glass';
import { useTheme } from '../theme/ThemeContext';
import { getDatabase } from '../database/db';
import { searchAll, type SearchResultItem } from '../features/search/searchService';
import { subjectNameOf } from '../core/subjects';
import type { RootStackParamList } from '../navigation/RootNavigator';

type SearchRoute = RouteProp<RootStackParamList, 'Search'>;

export default function SearchScreen() {
  const navigation = useNavigation();
  const route = useRoute<SearchRoute>();
  const { theme } = useTheme();
  const styles = createStyles(theme);
  const [keyword, setKeyword] = useState(route.params?.keyword ?? '');
  const [items, setItems] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    runSearch(route.params?.keyword ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.keyword]);

  const runSearch = async (kw: string) => {
    setLoading(true);
    try {
      const db = await getDatabase();
      const result = await searchAll(db, kw);
      setItems(result);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const openMistake = (id: string) => {
    (navigation as any).navigate('MainTabs', {
      screen: 'Mistakes',
      params: { screen: 'MistakeDetail', params: { questionId: id } },
    });
  };

  const openPaper = (id: string) => {
    (navigation as any).navigate('MainTabs', {
      screen: 'Exams',
      params: { screen: 'ExamDetail', params: { paperId: id } },
    });
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <Ionicons name="search" size={18} color={theme.textMuted} />
        <Text style={[styles.headerText, typography.bodyLarge]} numberOfLines={1}>
          {keyword || '搜索'}
        </Text>
      </View>
      <View style={styles.countRow}>
        {loading ? <ActivityIndicator size="small" color={theme.primary} /> : null}
        <Text style={[styles.count, typography.caption]}>
          {loading ? '搜索中…' : `匹配 ${items.length} 条`}
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.listContent}>
        {items.length === 0 && !loading ? (
          <View style={styles.empty}>
            <Ionicons name="search-outline" size={40} color={theme.textMuted} />
            <Text style={[styles.emptyText, typography.bodyMedium]}>没有找到相关结果</Text>
          </View>
        ) : null}
        {items.map((item) => (
          <AnimatedPressable
            key={`${item.type}-${item.id}`}
            onPress={() => (item.type === 'mistake' ? openMistake(item.id) : openPaper(item.id))}
          >
            <GlassCard style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={[styles.subject, typography.caption]}>{subjectNameOf(item.subjectId)}</Text>
                <Text style={[styles.time, typography.caption]}>
                  {item.type === 'paper' ? `试卷 · ${item.questionCount}题` : '错题'}
                </Text>
              </View>
              <Text style={[styles.title, typography.bodyLarge]} numberOfLines={2}>
                {item.type === 'mistake' ? item.title || item.questionText : item.title}
              </Text>
              {item.type === 'mistake' && item.questionText ? (
                <Text style={[styles.preview, typography.bodyMedium]} numberOfLines={3}>
                  {item.questionText}
                </Text>
              ) : null}
              {item.type === 'mistake' && item.knowledgePoints.length > 0 ? (
                <Text style={[styles.knowledge, typography.caption]} numberOfLines={2}>
                  {item.knowledgePoints.join(' · ')}
                </Text>
              ) : null}
            </GlassCard>
          </AnimatedPressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 20,
      paddingTop: 12,
    },
    headerText: { flex: 1, color: theme.text },
    countRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingTop: 4 },
    count: { color: theme.textSecondary },
    listContent: { padding: 20, gap: 12 },
    card: { padding: 16 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    subject: { color: theme.primary, fontWeight: '600' },
    time: { color: theme.textMuted },
    title: { color: theme.text, marginBottom: 4 },
    preview: { color: theme.textSecondary, marginBottom: 4 },
    knowledge: { color: theme.textMuted },
    empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
    emptyText: { color: theme.textMuted },
  });
}
