/**
 * features/vision/ui/VisionReviewScreen.tsx —— Vision 人工确认页面（Phase 7.6）。
 *
 * 流程：展示识别质量 + 可编辑字段 → 用户修正 → 「确认识别结果」
 *   → applyVisionReview() → 回调返回修正结果（继续 DeepSeek 分析）。
 *
 * 学科无关：学科/题型选择走统一映射。
 */

import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VisionFieldEditor, type VisionEditableFields } from './VisionFieldEditor';
import { VisionWarningBanner } from './VisionWarningBanner';
import { applyVisionReview } from '../visionReview';
import { detectMathSubjectiveHint, QUALITY_LEVEL_LABELS } from './visionUi';
import { COLORS, SPACING } from '../../../theme/colors';

export interface VisionReviewPayload {
  questionText: string;
  studentAnswer: string;
  correctAnswer: string;
  subject: string;
  questionType: string;
  answerSource: string;
  qualityLevel: string;
  qualityReasons: string[];
}

interface Props {
  payload: VisionReviewPayload;
  onConfirm: (result: {
    questionText: string;
    studentAnswer: string;
    correctAnswer: string;
    subject: string;
    questionType: string;
    confirmed: boolean;
  }) => void;
  onCancel: () => void;
}

export function VisionReviewScreen({ payload, onConfirm, onCancel }: Props) {
  const [fields, setFields] = useState<VisionEditableFields>({
    questionText: payload.questionText,
    studentAnswer: payload.studentAnswer,
    correctAnswer: payload.correctAnswer,
    subject: payload.subject,
    questionType: payload.questionType,
    answerSource: payload.answerSource,
  });

  const mathHint = useMemo(
    () => detectMathSubjectiveHint(fields.subject, fields.questionType, fields.questionText),
    [fields.subject, fields.questionType, fields.questionText],
  );

  const handleConfirm = () => {
    const review = applyVisionReview(
      {
        studentAnswer: payload.studentAnswer || null,
        questionType: payload.questionType,
        subject: payload.subject,
        needsHumanReview: true,
      },
      { confirmed: true, editedStudentAnswer: fields.studentAnswer || undefined, editedQuestionType: fields.questionType, editedSubject: fields.subject },
    );
    void review; // applyVisionReview 已并入 onConfirm 的编辑字段
    onConfirm({
      questionText: fields.questionText,
      studentAnswer: fields.studentAnswer,
      correctAnswer: fields.correctAnswer,
      subject: fields.subject,
      questionType: fields.questionType,
      confirmed: true,
    });
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>确认识别结果</Text>
        <Text style={styles.subtitle}>{QUALITY_LEVEL_LABELS[payload.qualityLevel] ?? payload.qualityLevel}</Text>
      </View>

      <VisionWarningBanner
        level={payload.qualityLevel}
        reasons={payload.qualityReasons}
        mathSubjectiveHint={mathHint}
      />

      <VisionFieldEditor fields={fields} onChange={(patch) => setFields((f) => ({ ...f, ...patch }))} />

      <View style={styles.actions}>
        <Pressable style={[styles.btn, styles.cancelBtn]} onPress={onCancel}>
          <Text style={styles.cancelText}>返回</Text>
        </Pressable>
        <Pressable style={[styles.btn, styles.confirmBtn]} onPress={handleConfirm}>
          <Text style={styles.confirmText}>确认识别结果</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { paddingHorizontal: SPACING.md, paddingTop: SPACING.md, paddingBottom: SPACING.sm, gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 13, color: COLORS.textSecondary },
  actions: { flexDirection: 'row', gap: SPACING.sm, padding: SPACING.md },
  btn: { flex: 1, borderRadius: 12, paddingVertical: SPACING.md, alignItems: 'center' },
  cancelBtn: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelText: { color: COLORS.textSecondary, fontSize: 15, fontWeight: '600' },
  confirmBtn: { backgroundColor: COLORS.primary },
  confirmText: { color: '#FFF', fontSize: 15, fontWeight: '600' },
});
