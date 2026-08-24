import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { GlassCard } from '../components/GlassCard';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { StatusBadge } from '../components/StatusBadge';
import { typography } from '../theme/glass';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';

const SHORTCUTS = [
  { key: 'Mistakes', label: '错题本', sub: 'AI 整理', icon: 'book' as const },
  { key: 'Upload', label: '拍照识题', sub: '上传识别', icon: 'camera' as const },
  { key: 'Exams', label: 'AI 组卷', sub: '生成试卷', icon: 'document-text' as const },
  { key: 'Profile', label: '设置中心', sub: 'Provider', icon: 'settings' as const },
];

export default function HomeScreen() {
  const navigation = useNavigation();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const enterAnim = useRef(new Animated.Value(0)).current;
  const [searchText, setSearchText] = useState('');
  const [stats, setStats] = useState({ todayCount: 0, totalCount: 0, reviewCount: 0 });

  const loadStats = useCallback(async () => {
    try {
      const db = await getDatabase();
      const repo = new WrongQuestionRepository(db);
      const next = await repo.getDashboardStats();
      setStats(next);
    } catch {
      // 保持现有统计
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats]),
  );

  const submitSearch = () => {
    const keyword = searchText.trim();
    if (!keyword) return;
    (navigation as any).navigate('Search', { keyword });
  };

  useEffect(() => {
    Animated.timing(enterAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, [enterAnim]);

  const stagger = (i: number) => ({
    opacity: enterAnim,
    transform: [
      { translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [30 + i * 8, 0] }) },
      { scale: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
    ],
  });

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View style={[styles.hero, stagger(0)]}>
          <Text style={[styles.heroTitle, typography.displayLarge]}>SumMy</Text>
          <Text style={[styles.heroSub, typography.bodyMedium]}>
            你的智能学习整理空间
          </Text>
        </Animated.View>

        <Animated.View style={stagger(1)}>
          <GlassCard style={{ padding: 20 }}>
            <View style={styles.dashboardHeader}>
              <Text style={[styles.dashboardTitle, typography.title]}>今日学习</Text>
              <StatusBadge label="READY" active />
            </View>
            <View style={styles.dashboardRow}>
              <View style={styles.dashboardItem}>
                <Text style={[styles.dashboardValue, typography.headingMedium]}>{stats.todayCount}</Text>
                <Text style={[styles.dashboardLabel, typography.caption]}>今日错题</Text>
              </View>
              <View style={styles.dashboardItem}>
                <Text style={[styles.dashboardValue, typography.headingMedium]}>{stats.reviewCount}</Text>
                <Text style={[styles.dashboardLabel, typography.caption]}>待复习</Text>
              </View>
              <View style={styles.dashboardItem}>
                <Text style={[styles.dashboardValue, typography.headingMedium]}>0</Text>
                <Text style={[styles.dashboardLabel, typography.caption]}>学习分钟</Text>
              </View>
            </View>
          </GlassCard>
        </Animated.View>

        <Animated.View style={stagger(2)}>
          <GlassCard style={{ padding: 16, marginTop: 24, marginBottom: 28 }}>
            <View style={styles.searchRow}>
              <Ionicons name="search" size={18} color={theme.textMuted} />
              <TextInput
                style={[styles.searchInput, typography.bodyMedium]}
                value={searchText}
                onChangeText={setSearchText}
                onSubmitEditing={submitSearch}
                placeholder="搜索错题、知识点、试卷…"
                placeholderTextColor={theme.textMuted}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </GlassCard>
        </Animated.View>

        <View style={styles.grid}>
          {SHORTCUTS.map((item, i) => (
            <Animated.View key={item.key} style={[styles.gridItem, stagger(3 + i)]}>
              <AnimatedPressable
                style={styles.shortcutPressable}
                onPress={() => navigation.navigate(item.key as never)}
              >
                <GlassCard style={styles.shortcutCard}>
                  <View style={styles.iconCircle}>
                    <Ionicons name={item.icon} size={22} color={theme.primary} />
                  </View>
                  <Text style={[styles.shortcutTitle, typography.bodyLarge]}>{item.label}</Text>
                  <Text style={[styles.shortcutSub, typography.caption]}>{item.sub}</Text>
                </GlassCard>
              </AnimatedPressable>
            </Animated.View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { padding: 20, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' },
    hero: { marginBottom: 28 },
    heroTitle: {
      color: theme.text,
      fontSize: 36,
      fontWeight: '800',
      letterSpacing: -0.6,
    },
    heroSub: { color: theme.textSecondary, marginTop: 8 },
    dashboardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    dashboardTitle: { color: theme.text },
    dashboardRow: { flexDirection: 'row', justifyContent: 'space-between' },
    dashboardItem: { alignItems: 'center', flex: 1 },
    dashboardValue: { color: theme.primary },
    dashboardLabel: { color: theme.textSecondary, marginTop: 4 },
    searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    searchInput: { color: theme.text, flex: 1, padding: 0 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    gridItem: { width: '48%' },
    shortcutPressable: { width: '100%' },
    shortcutCard: {
      padding: 18,
      gap: 8,
      width: '100%',
    },
    iconCircle: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: 'center',
      justifyContent: 'center',
    },
    shortcutTitle: { color: theme.text, marginTop: 4 },
    shortcutSub: { color: theme.textSecondary },
  });
