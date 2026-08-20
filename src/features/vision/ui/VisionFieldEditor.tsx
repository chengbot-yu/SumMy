/**
 * features/vision/ui/VisionFieldEditor.tsx —— 识别字段编辑组件（Phase 7.6）。
 *
 * 可编辑：题干 / 学生答案 / 标准答案（明确区分标签）/ 学科 / 题型。
 * 学科与题型用统一映射，禁止单科特判。
 */

import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { subjectDisplayName } from '../../../core/subjectNames';
import { QUESTION_TYPE_LABELS, QUESTION_TYPE_OPTIONS } from './visionUi';
import { COLORS, SPACING } from '../../../theme/colors';

export interface VisionEditableFields {
  questionText: string;
  studentAnswer: string;
  correctAnswer: string;
  subject: string;
  questionType: string;
  answerSource: string;
}

interface Props {
  fields: VisionEditableFields;
  onChange: (patch: Partial<VisionEditableFields>) => void;
}

export function VisionFieldEditor({ fields, onChange }: Props) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.fieldLabel}>题目内容</Text>
      <TextInput
        style={styles.input}
        value={fields.questionText}
        onChangeText={(t) => onChange({ questionText: t })}
        multiline
        placeholder="题干"
      />

      {/* 学生答案 与 标准答案 明确区分 */}
      <Text style={styles.fieldLabel}>学生答案（学生真实作答）</Text>
      <TextInput
        style={styles.input}
        value={fields.studentAnswer}
        onChangeText={(t) => onChange({ studentAnswer: t })}
        placeholder="学生答案"
      />

      <Text style={styles.fieldLabel}>标准答案（教师/参考答案）</Text>
      <TextInput
        style={styles.input}
        value={fields.correctAnswer}
        onChangeText={(t) => onChange({ correctAnswer: t })}
        placeholder="标准答案"
      />

      {/* 答案来源显示 */}
      <Text style={styles.fieldLabel}>答案来源</Text>
      <Text style={styles.sourceValue}>
        {fields.answerSource === 'handwriting' ? '手写答案'
          : fields.answerSource === 'printed_choice' ? '选择题勾选'
          : '无法确认'}
      </Text>

      {/* 学科选择（统一映射） */}
      <Text style={styles.fieldLabel}>学科</Text>
      <View style={styles.chips}>
        {['chinese', 'math', 'foreign', 'politics', 'history', 'geography'].map((s) => {
          const active = fields.subject === s;
          return (
            <Pressable
              key={s}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChange({ subject: s })}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {subjectDisplayName(s)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 题型选择 */}
      <Text style={styles.fieldLabel}>题型</Text>
      <View style={styles.chips}>
        {QUESTION_TYPE_OPTIONS.map((qt) => {
          const active = fields.questionType === qt;
          return (
            <Pressable
              key={qt}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChange({ questionType: qt })}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {QUESTION_TYPE_LABELS[qt] ?? qt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SPACING.md, gap: SPACING.sm },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, marginTop: SPACING.xs },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: 15,
    color: COLORS.text,
  },
  sourceValue: { fontSize: 15, color: COLORS.primary, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.primary, fontWeight: '600' },
});
