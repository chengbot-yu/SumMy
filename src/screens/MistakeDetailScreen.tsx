import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, useFocusEffect, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Paths, File } from 'expo-file-system';
import { COLORS, SPACING } from '../theme/colors';
import { subjectNameOf, type SubjectId } from '../core/subjects';
import { formatStudentAnswers } from '../core/studentAnswers';
import { cleanAiText, cleanKnowledgePoints } from '../core/aiCleaner';
import { shouldShowVisionSection } from '../core/visionSection';
import { extractAnalysisText } from '../core/analysisText';
import { getDatabase } from '../database/db';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../database/repositories/ImageRecordRepository';
import { analyzeQuestion, analyzeReview } from '../api/ai';
import type { MistakeStackParamList } from '../navigation/MistakeStack';
import { VisionReviewScreen, type VisionReviewPayload } from '../features/vision/ui/VisionReviewScreen';
import {
  shouldRunReviewFlow,
  buildReviewPayload,
  buildReviewedVisionResult,
} from '../features/vision/visionFlow';

type RouteParams = RouteProp<MistakeStackParamList, 'MistakeDetail'>;

interface AnalysisData {
  analysisStatus: string;
  extractedText: string;
  knowledgePoints: string[];
  errorReason: string;
  difficulty: number;
  analysisResult: string;
  /** 详细解析正文（仅 analysis 字段；兼容纯文本旧数据）。 */
  analysisText: string;
  /** Phase 8.2：简短总结。 */
  summary?: string;
  /** Phase 8.2：避免方法。 */
  avoidMethod?: string;
  /** Phase 8.2：推荐训练方向。 */
  nextTraining?: string;
}

interface DetailData {
  subjectId: SubjectId;
  title: string;
  status: string;
  createdAt: string;
  imageUris: string[];
  analysis: AnalysisData | null;
  visionText: string | null;
  visionOptions: Array<{ label: string; text: string }> | null;
  visionStudentAnswer: string | null;
  visionStudentWork: string | null;
  /** 多题模式：编号答案列表（如 [{41,B},{42,A}]）。 */
  visionStudentAnswers: Array<{ questionNo: number; answer: string }> | null;
  /** 多题模式：完整题目列表（含题干/选项/答案）。 */
  visionQuestions: Array<{ questionNo?: number; questionText: string; options: Array<{ label: string; text: string }>; studentAnswer: string | null }> | null;
  /** 识别置信度（0-1）。 */
  visionConfidence: number | null;
  /** 识别质量警告（如"图片模糊"）。 */
  recognitionWarnings: string[] | null;
  /** 是否收藏。 */
  favorite: boolean;
}

export default function MistakeDetailScreen() {
  const route = useRoute<RouteParams>();
  const navigation = useNavigation<NativeStackNavigationProp<MistakeStackParamList>>();
  const { questionId } = route.params;

  const [data, setData] = useState<DetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  /** Phase 7.11：待人工确认的 Review 状态。 */
  const [reviewState, setReviewState] = useState<{
    payload: VisionReviewPayload;
    originalVision: Record<string, unknown>;
    imageBase64: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const db = await getDatabase();
      const wqRepo = new WrongQuestionRepository(db);
      const irRepo = new ImageRecordRepository(db);

      const question = await wqRepo.getRawById(questionId);
      if (!question) return;

      const images = await irRepo.listByQuestion(questionId);
      const uris = images.map((img) => `${Paths.document.uri}${img.filePath}`);

      // 解析 AI 分析结果
      let analysis: AnalysisData | null = null;
      if (question.analysis_status) {
        let parsedAnalysis: string | Record<string, unknown> = question.analysis_result;
        try {
          parsedAnalysis = JSON.parse(question.analysis_result);
        } catch {
          // 保持原始字符串
        }
        analysis = {
          analysisStatus: question.analysis_status,
          extractedText: question.extracted_text,
          knowledgePoints: (() => {
            try { return JSON.parse(question.knowledge_points); } catch { return []; }
          })(),
          errorReason: question.error_reason,
          difficulty: question.difficulty,
          analysisResult: typeof parsedAnalysis === 'string' ? parsedAnalysis : JSON.stringify(parsedAnalysis),
          analysisText: extractAnalysisText(question.analysis_result),
          summary: typeof parsedAnalysis === 'object' && parsedAnalysis !== null && typeof (parsedAnalysis as Record<string, unknown>).summary === 'string' ? (parsedAnalysis as Record<string, unknown>).summary as string : undefined,
          avoidMethod: typeof parsedAnalysis === 'object' && parsedAnalysis !== null && typeof (parsedAnalysis as Record<string, unknown>).avoidMethod === 'string' ? (parsedAnalysis as Record<string, unknown>).avoidMethod as string : undefined,
          nextTraining: typeof parsedAnalysis === 'object' && parsedAnalysis !== null && typeof (parsedAnalysis as Record<string, unknown>).nextTraining === 'string' ? (parsedAnalysis as Record<string, unknown>).nextTraining as string : undefined,
        };
      }

      // 解析 Vision 结果
      let visionText: string | null = null;
      let visionOptions: Array<{ label: string; text: string }> | null = null;
      let visionStudentAnswer: string | null = null;
      let visionStudentWork: string | null = null;
      let visionStudentAnswers: Array<{ questionNo: number; answer: string }> | null = null;
      let visionQuestions: Array<{ questionNo?: number; questionText: string; options: Array<{ label: string; text: string }>; studentAnswer: string | null }> | null = null;
      let visionConfidence: number | null = null;
      let recognitionWarnings: string[] | null = null;
      if (question.vision_result) {
        try {
          const vr = JSON.parse(question.vision_result);
          visionText = vr.questionText ?? null;
          visionOptions = Array.isArray(vr.options) ? vr.options : null;
          visionStudentAnswer = vr.studentAnswer ?? null;
          visionStudentWork = vr.studentWork ?? null;
          visionStudentAnswers = Array.isArray(vr.studentAnswers) ? vr.studentAnswers : null;
          visionQuestions = Array.isArray(vr.questions) ? vr.questions : null;
          visionConfidence = typeof vr.confidence === 'number' ? vr.confidence : null;
          recognitionWarnings = Array.isArray(vr.recognitionWarnings) ? vr.recognitionWarnings : null;
        } catch { /* 忽略 */ }
      }

      setData({
        subjectId: question.subject_id as SubjectId,
        title: question.title,
        status: question.status,
        createdAt: question.created_at,
        imageUris: uris,
        analysis,
        visionText,
        visionOptions,
        visionStudentAnswer,
        visionStudentWork,
        visionStudentAnswers,
        visionQuestions,
        visionConfidence,
        recognitionWarnings,
        favorite: question.favorite === 1,
      });
    } catch {
      // 静默
    } finally {
      setLoading(false);
    }
  }, [questionId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const handleToggleFavorite = useCallback(async () => {
    if (!data) return;
    try {
      const db = await getDatabase();
      const wqRepo = new WrongQuestionRepository(db);
      await wqRepo.updateFavorite(questionId, !data.favorite);
      setData({ ...data, favorite: !data.favorite });
    } catch {
      Alert.alert('操作失败', '请重试');
    }
  }, [data, questionId]);

  /** Phase 7.11：保存后更新知识画像（复用已有 profileService，不重设计算法）。 */
  const refreshProfile = useCallback(async () => {
    try {
      const db = await getDatabase();
      const { generateSubjectProfile } = await import('../features/profile/profileService');
      if (data?.subjectId) {
        await generateSubjectProfile(db, data.subjectId);
      }
    } catch {
      // 画像更新失败不阻塞主流程
    }
  }, [data]);

  /** 保存分析结果到数据库（复用，Review 确认后与首次分析共用）。 */
  const persistAnalysis = useCallback(
    async (visionResult: Record<string, unknown> | undefined, analysisResult: Record<string, unknown> | undefined, model: string | undefined) => {
      const db = await getDatabase();
      const wqRepo = new WrongQuestionRepository(db);
      await wqRepo.updateAnalysis(questionId, {
        status: 'completed',
        // Vision 字段
        vision_status: 'completed',
        vision_provider: 'qwen',
        vision_model: model ?? 'qwen3-vl-plus',
        extracted_text: (visionResult as { questionText?: string } | undefined)?.questionText ?? '',
        ocr_confidence: (visionResult as { confidence?: number } | undefined)?.confidence ?? 0,
        vision_result: JSON.stringify(visionResult ?? {}),
        // Analysis 字段
        analysis_status: 'completed',
        analysis_provider: 'deepseek',
        analysis_model: (analysisResult as { model?: string } | undefined)?.model ?? 'deepseek-chat',
        analysis_result: JSON.stringify(analysisResult ?? {}),
        knowledge_points: JSON.stringify((analysisResult as { knowledgePoints?: string[] } | undefined)?.knowledgePoints ?? []),
        error_reason: (analysisResult as { errorReason?: string } | undefined)?.errorReason ?? '',
        difficulty: (analysisResult as { difficulty?: number } | undefined)?.difficulty ?? 0,
      });
    },
    [questionId],
  );

  const handleAnalyze = useCallback(async (retry = false) => {
    if (analyzing) return;

    if (!data) {
      Alert.alert('分析失败', '错题数据未加载');
      return;
    }
    if (!data.imageUris || data.imageUris.length === 0) {
      Alert.alert('分析失败', '该错题没有图片');
      return;
    }

    setAnalyzing(true);
    try {
      // 读取第一张图片 → base64
      const firstImageUri = data.imageUris[0];
      const imageFile = new File(firstImageUri);
      const imageBase64 = imageFile.base64Sync();

      const subjectName = subjectNameOf(data.subjectId);
      const result = await analyzeQuestion(imageBase64, subjectName);

      if (result.success) {
        // Phase 7.11：高风险 → 进入人工确认（不直接保存）
        if (shouldRunReviewFlow(result)) {
          setReviewState({
            payload: buildReviewPayload(result),
            originalVision: (result.data?.visionResult ?? {}) as Record<string, unknown>,
            imageBase64,
          });
          setAnalyzing(false);
          return;
        }

        await persistAnalysis(
          result.data?.visionResult as Record<string, unknown> | undefined,
          result.data?.analysisResult as Record<string, unknown> | undefined,
          result.data?.visionModel,
        );
        await refreshProfile();
        Alert.alert('分析完成', '图片识别与 AI 分析结果已更新');
        loadData();
      } else {
        Alert.alert('分析失败', result.error?.message ?? '未知错误');
      }
    } catch {
      Alert.alert('分析失败', '网络连接异常');
    } finally {
      setAnalyzing(false);
    }
  }, [analyzing, data, loadData, persistAnalysis, refreshProfile]);

  /** Review 确认：用修正后的 Vision 结果重新分析（不重跑 Vision），然后保存。 */
  const handleReviewConfirm = useCallback(
    async (review: { questionText: string; studentAnswer: string; correctAnswer: string; subject: string; questionType: string }) => {
      if (!reviewState) return;
      const { originalVision, imageBase64 } = reviewState;
      setReviewState(null);
      setAnalyzing(true);
      try {
        const subjectName = subjectNameOf(data?.subjectId as never) ?? '';
        // 人工确认结果 → 重新分析（复用 imageBase64 不需要；review 路由只需 reviewedVisionResult）
        const reviewed = buildReviewedVisionResult(originalVision, review);
        const result = await analyzeReview(reviewed, subjectName);
        if (result.success) {
          await persistAnalysis(
            result.data?.visionResult as Record<string, unknown> | undefined,
            result.data?.analysisResult as Record<string, unknown> | undefined,
            result.data?.visionModel,
          );
          await refreshProfile();
          Alert.alert('分析完成', '已按确认结果完成分析');
          loadData();
        } else {
          Alert.alert('分析失败', result.error?.message ?? '未知错误');
        }
      } catch {
        Alert.alert('分析失败', '网络连接异常');
      } finally {
        setAnalyzing(false);
      }
    },
    [reviewState, data, loadData, persistAnalysis, refreshProfile],
  );

  if (loading) {
    return (
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.center}><Text>加载中...</Text></View>
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <SafeAreaView edges={['top']} style={styles.safe}>
        <View style={styles.center}><Text>错题不存在</Text></View>
      </SafeAreaView>
    );
  }

  const analysis = data.analysis;
  const analysisStatus = analysis?.analysisStatus ?? '';

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>{data.title}</Text>
          <Pressable
            style={styles.editTitleBtn}
            onPress={handleToggleFavorite}
            hitSlop={8}
          >
            <Text style={styles.editTitleText}>{data.favorite ? '★ 已收藏' : '☆ 收藏'}</Text>
          </Pressable>
          <Pressable
            style={styles.editTitleBtn}
            onPress={() => navigation.navigate('EditTitle', { questionId, currentTitle: data.title })}
            hitSlop={8}
          >
            <Text style={styles.editTitleText}>编辑</Text>
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>科目</Text>
          <Text style={styles.value}>{subjectNameOf(data.subjectId)}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>状态</Text>
          <Text style={styles.value}>{data.status}</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>创建时间</Text>
          <Text style={styles.value}>{new Date(data.createdAt).toLocaleString()}</Text>
        </View>

        {data.imageUris.length > 0 && (
          <View style={styles.field}>
            <Text style={styles.label}>图片（{data.imageUris.length} 张，点击查看大图）</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageScroll}>
              {data.imageUris.map((uri, i) => (
                <Pressable
                  key={i}
                  onPress={() => navigation.navigate('ImageViewer', { uri, title: data.title })}
                >
                  <Image source={{ uri }} style={styles.image} resizeMode="cover" />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Vision 识别结果：单题文本 / 多题列表 / 学生答案 / 警告 任一存在即显示 */}
        {shouldShowVisionSection({
          visionText: data.visionText,
          visionQuestions: data.visionQuestions,
          visionStudentAnswers: data.visionStudentAnswers,
          recognitionWarnings: data.recognitionWarnings,
        }) ? (
          <View style={styles.aiSection}>
            <Text style={styles.sectionTitle}>图片识别结果</Text>

            {/* 识别质量警告：低置信度或识别警告时不阻断，仅提示 */}
            {(data.visionConfidence !== null && data.visionConfidence < 0.7) || (data.recognitionWarnings && data.recognitionWarnings.length > 0) ? (
              <View style={styles.warningBox}>
                {data.visionConfidence !== null && data.visionConfidence < 0.7 ? (
                  <Text style={styles.warningText}>
                    图片识别置信度较低（{data.visionConfidence.toFixed(2)}），建议重新拍摄以获得更准确的结果。
                  </Text>
                ) : null}
                {data.recognitionWarnings && data.recognitionWarnings.length > 0
                  ? data.recognitionWarnings.map((w, i) => (
                      <Text key={i} style={styles.warningText}>⚠ {w}</Text>
                    ))
                  : null}
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={styles.label}>题目文本</Text>
              <Text style={styles.value}>{data.visionText}</Text>
            </View>

            {data.visionOptions && data.visionOptions.length > 0 ? (
              <View style={styles.field}>
                <Text style={styles.label}>选项</Text>
                {data.visionOptions.map((opt, i) => (
                  <Text key={i} style={styles.value}>{opt.label}. {opt.text}</Text>
                ))}
              </View>
            ) : null}

            {/* 学生答案：多题显示汇总列表，单题显示单值 */}
            {(() => {
              const fmt = formatStudentAnswers(data.visionStudentAnswers, data.visionStudentAnswer);
              if (fmt.isMulti) {
                return (
                  <View style={styles.field}>
                    <Text style={styles.label}>学生答案</Text>
                    {fmt.summaryLines.map((line) => (
                      <Text key={line} style={styles.value}>{line}</Text>
                    ))}
                  </View>
                );
              }
              if (fmt.singleAnswer) {
                return (
                  <View style={styles.field}>
                    <Text style={styles.label}>学生答案</Text>
                    <Text style={styles.value}>{fmt.singleAnswer}</Text>
                  </View>
                );
              }
              return null;
            })()}

            {/* 多题展开：展示每道子题的题干/选项/答案（Task 4） */}
            {data.visionQuestions && data.visionQuestions.length > 1 ? (
              <View style={styles.field}>
                <Text style={styles.label}>题目列表（{data.visionQuestions.length} 题）</Text>
                {data.visionQuestions.map((q, i) => (
                  <View key={i} style={styles.subQuestion}>
                    <Text style={styles.subQuestionNo}>第{q.questionNo ?? i + 1}题</Text>
                    {q.questionText ? (
                      <Text style={styles.subQuestionText}>{q.questionText}</Text>
                    ) : null}
                    {q.options && q.options.length > 0 ? (
                      <View style={styles.subOptions}>
                        {q.options.map((opt, j) => (
                          <Text key={j} style={styles.subOptionText}>{opt.label}. {opt.text}</Text>
                        ))}
                      </View>
                    ) : null}
                    {q.studentAnswer ? (
                      <Text style={styles.subAnswer}>答案：{q.studentAnswer}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}

            {data.visionStudentWork ? (
              <View style={styles.field}>
                <Text style={styles.label}>手写内容</Text>
                <Text style={styles.value}>{data.visionStudentWork}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* AI 分析区域 */}
        <View style={styles.aiSection}>
          <Text style={styles.sectionTitle}>AI 分析</Text>

          {analysisStatus === '' || analysisStatus === 'failed' ? (
            <Pressable
              style={[styles.analyzeBtn, analyzing && styles.btnDisabled]}
              onPress={() => handleAnalyze(analysisStatus === 'failed')}
              disabled={analyzing}
            >
              {analyzing ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={styles.analyzeBtnText}>
                  {analysisStatus === 'failed' ? '重新分析' : '开始 AI 分析'}
                </Text>
              )}
            </Pressable>
          ) : analysisStatus === 'processing' ? (
            <View style={styles.processingRow}>
              <ActivityIndicator color={COLORS.primary} size="small" />
              <Text style={styles.processingText}>AI 分析中…</Text>
            </View>
          ) : analysis && analysisStatus === 'completed' ? (
            <View style={styles.analysisResult}>
              {analysis.errorReason ? (
                <View style={styles.field}>
                  <Text style={styles.label}>错误原因</Text>
                  <Text style={styles.value}>{cleanAiText(analysis.errorReason)}</Text>
                </View>
              ) : null}

              {analysis.knowledgePoints.length > 0 ? (
                <View style={styles.field}>
                  <Text style={styles.label}>知识点</Text>
                  <View style={styles.chips}>
                    {cleanKnowledgePoints(analysis.knowledgePoints).map((kp, i) => (
                      <View key={i} style={styles.chip}>
                        <Text style={styles.chipText}>{kp}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.label}>难度</Text>
                <Text style={styles.value}>
                  {analysis.difficulty <= 0.3 ? '基础' : analysis.difficulty <= 0.6 ? '中等' : '较难'}
                  （{analysis.difficulty.toFixed(1)}）
                </Text>
              </View>

              {analysis.analysisText ? (
                <View style={styles.field}>
                  <Text style={styles.label}>详细解析</Text>
                  <Text style={styles.analysisText}>{cleanAiText(analysis.analysisText)}</Text>
                </View>
              ) : null}

              {/* Phase 8.5：AI 智能诊断增强 */}
              {analysis.summary ? (
                <View style={styles.field}>
                  <Text style={styles.label}>AI 错误诊断</Text>
                  <Text style={styles.value}>{cleanAiText(analysis.summary)}</Text>
                </View>
              ) : null}

              {analysis.avoidMethod ? (
                <View style={styles.field}>
                  <Text style={styles.label}>改进建议</Text>
                  <Text style={styles.value}>{cleanAiText(analysis.avoidMethod)}</Text>
                </View>
              ) : null}

              {analysis.nextTraining ? (
                <View style={styles.field}>
                  <Text style={styles.label}>知识漏洞</Text>
                  <Text style={styles.value}>{cleanAiText(analysis.nextTraining)}</Text>
                </View>
              ) : null}

              <Pressable
                style={[styles.retryBtn, analyzing && styles.btnDisabled]}
                onPress={() => handleAnalyze(true)}
                disabled={analyzing}
              >
                <Text style={styles.retryBtnText}>重新分析</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Phase 7.11：高风险识别结果 → 人工确认 */}
      {reviewState ? (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => setReviewState(null)}
        >
          <VisionReviewScreen
            payload={reviewState.payload}
            onConfirm={handleReviewConfirm}
            onCancel={() => setReviewState(null)}
          />
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.md, gap: SPACING.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.text, flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm },
  editTitleBtn: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  editTitleText: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  field: { gap: SPACING.xs },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  value: { fontSize: 16, color: COLORS.text },
  imageScroll: { flexGrow: 0 },
  image: {
    width: 150, height: 150, borderRadius: 8, backgroundColor: COLORS.border,
    marginRight: SPACING.sm,
  },
  aiSection: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  analyzeBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  analyzeBtnText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  processingRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  processingText: { fontSize: 14, color: COLORS.textSecondary },
  analysisResult: { gap: SPACING.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 12,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  chipText: { color: COLORS.primary, fontSize: 12 },
  analysisText: { fontSize: 15, color: COLORS.text, lineHeight: 22 },
  retryBtn: {
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  retryBtnText: { color: COLORS.primary, fontSize: 14, fontWeight: '600' },
  warningBox: {
    backgroundColor: '#FFF7E6',
    borderRadius: 8,
    padding: SPACING.sm,
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.warning,
  },
  warningText: { fontSize: 13, color: '#8A6D00' },
  subQuestion: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: SPACING.sm,
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  subQuestionNo: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  subQuestionText: { fontSize: 14, color: COLORS.text, lineHeight: 20 },
  subOptions: { gap: 2 },
  subOptionText: { fontSize: 13, color: COLORS.textSecondary },
  subAnswer: { fontSize: 13, color: COLORS.primary, fontWeight: '600' },
});
