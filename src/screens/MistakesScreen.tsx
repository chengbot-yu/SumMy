import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, SPACING } from '../theme/colors';
import { SUBJECTS, type SubjectId } from '../core/subjects';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';

type MistakeStackParamList = {
  SubjectList: undefined;
  SubjectMistakes: { subjectId: SubjectId };
  MistakeDetail: { questionId: string };
};

export default function MistakesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const [counts, setCounts] = useState<Record<string, number>>({});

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

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>错题</Text>
        <View style={styles.cards}>
          {SUBJECTS.map((s) => (
            <Pressable
              key={s.id}
              style={styles.card}
              onPress={() => handleSubjectPress(s.id)}
            >
              <Text style={styles.cardText}>{s.name}</Text>
              <Text style={styles.cardCount}>{counts[s.id] ?? 0} 题</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.subtitle}>
          科目严格隔离：每道错题只属于一个科目，跨科目统计/组卷暂不开放。
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, gap: SPACING.md },
  title: { fontSize: 26, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 12, color: COLORS.textSecondary },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  card: {
    backgroundColor: COLORS.surface, borderRadius: 14, padding: SPACING.md,
    width: '48%', minWidth: 150,
  },
  cardText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  cardCount: { fontSize: 14, color: COLORS.primary, marginTop: SPACING.xs, fontWeight: '500' },
});
