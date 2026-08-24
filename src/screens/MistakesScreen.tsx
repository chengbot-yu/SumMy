import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { GlassCard } from '../components/GlassCard';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { typography } from '../theme/glass';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { SUBJECTS, type SubjectId } from '../core/subjects';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';

type MistakeStackParamList = {
  SubjectList: undefined;
  SubjectMistakes: { subjectId: SubjectId };
  MistakeDetail: { questionId: string };
};

const SUBJECT_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  math: 'calculator',
  japanese: 'language',
  chinese: 'book',
  english: 'book',
  history: 'time',
  politics: 'flag',
  geography: 'earth',
};

export default function MistakesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const enterAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enterAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, [enterAnim]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const db = await getDatabase();
          const repo = new WrongQuestionRepository(db);
          const c = await repo.getSubjectCounts();
          if (!cancelled) setCounts(c);
        } catch {
          // 静默
        }
      })();
      return () => { cancelled = true; };
    }, []),
  );

  const handleSubjectPress = useCallback(
    (subjectId: SubjectId) => {
      navigation.navigate('SubjectMistakes', { subjectId });
    },
    [navigation],
  );

  const stagger = (i: number) => ({
    opacity: enterAnim,
    transform: [
      { translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [24 + i * 6, 0] }) },
      { scale: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
    ],
  });

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View style={stagger(0)}>
          <Text style={[styles.title, typography.headingLarge]}>错题</Text>
          <Text style={[styles.subtitle, typography.caption]}>科目严格隔离 · 每道错题只属于一个科目</Text>
        </Animated.View>

        <View style={styles.cards}>
          {SUBJECTS.map((s, i) => (
            <Animated.View key={s.id} style={[styles.cardWrap, stagger(1 + i)]}>
              <AnimatedPressable style={styles.cardPressable} onPress={() => handleSubjectPress(s.id)}>
                <GlassCard style={styles.card}>
                  <View style={styles.iconCircle}>
                    <Ionicons name={SUBJECT_ICONS[s.id] ?? 'book'} size={20} color={theme.primary} />
                  </View>
                  <Text style={[styles.cardText, typography.bodyLarge]}>{s.name}</Text>
                  <Text style={[styles.cardCount, typography.caption]}>{counts[s.id] ?? 0} 题</Text>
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
    content: { padding: 20, paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 16 },
    title: { color: theme.text },
    subtitle: { color: theme.textSecondary, marginTop: 4 },
    cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    cardWrap: { width: '48%' },
    cardPressable: { width: '100%' },
    card: {
      padding: 18,
      gap: 8,
      width: '100%',
    },
    iconCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardText: { color: theme.text },
    cardCount: { color: theme.primary, fontWeight: '600' },
  });
