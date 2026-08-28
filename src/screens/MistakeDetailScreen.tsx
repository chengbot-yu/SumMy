import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, useFocusEffect, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Paths, File } from 'expo-file-system';
import { GlassBackdrop } from '../components/GlassBackdrop';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/theme';
import { SPACING } from '../theme/colors';
import { subjectNameOf, type SubjectId } from '../core/subjects';
import { formatStudentAnswers } from '../core/studentAnswers';
import { cleanAiText, cleanKnowledgePoints } from '../core/aiCleaner';
import { shouldShowVisionSection } from '../core/visionSection';
import { extractAnalysisText } from '../core/analysisText';
import { MathTextRenderer } from '../components/MathTextRenderer';
import { convertLatexToUnicode } from '../utils/mathText';
import { getDatabase } from '../database/db';
import { SettingsRepository } from '../database/repositories/SettingsRepository';
import { WrongQuestionRepository } from '../database/repositories/WrongQuestionRepository';
import { ImageRecordRepository } from '../database/repositories/ImageRecordRepository';
import { safeOptions } from '../database/repositories/MistakeSelectionRepository';
import { analyzeReview } from '../api/ai';
import { getLocalProviderById } from '../ai/providerStorage';
import { analyzeImageWithProvider } from '../ai/localAiClient';
import { parseProviderJson } from '../ai/parseJson';
import { compressImageForAI } from '../features/upload/imagePreprocess';

import type { MistakeStackParamList } from '../navigation/MistakeStack';
import { VisionReviewScreen, type VisionReviewPayload } from '../features/vision/ui/VisionReviewScreen';
import {
  shouldRunReviewFlow,
  buildReviewPayload,
  buildReviewedVisionResult,
} from '../features/vision/visionFlow';

/** Phase 12.8：把 Vision warning 转成用户语言。 */
function visionStatusMessage(
  needsReview: boolean,
  warnings: string[] | undefined,
  hasAnswer: boolean,
): string | null {
  if (!needsReview && hasAnswer) {
    return 'AI已识别题目和你的作答内容';
  }
  if (warnings?.some((w) => w.includes('handwriting') || w.includes('REGION') || w.includes('LEGACY'))) {
    return 'AI已识别题目，但部分作答内容无法确认。\n可能原因：手写区域不清晰、图片角度问题、字迹无法识别。\n你可以手动补充答案。';
  }
  if (!hasAnswer) {
    return 'AI未能识别清晰作答内容，请重新拍摄或手动补充';
  }
  return null;
}

type RouteParams = RouteProp<MistakeStackParamList, 'MistakeDetail'>;

interface AnalysisData {
  analysisStatus: string;
  extractedText: string;
  knowledgePoints: string[];
  errorReason: string;
  difficulty: number;
  analysisResult: string;
  /** Phase 8.2：简短总结。 */
  summary?: string;
  /** Phase 8.2：避免方法。 */
  avoidMethod?: string;
  /** Phase 8.2：推荐训练方向。 */
  nextTraining?: string;
  /** Phase：简短提示，不等同于完整答案。 */
  hint?: string;
  /** Phase：详细解析正文。 */
  analysisText: string;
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
  visionDiagramType: string | null;
  visionDiagramDescription: string | null;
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
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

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
      if (!question) {
        setData(null);
        Alert.alert('错题不存在', '该错题可能已被删除。');
        return;
      }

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
          hint: typeof parsedAnalysis === 'object' && parsedAnalysis !== null && typeof (parsedAnalysis as Record<string, unknown>).hint === 'string' ? (parsedAnalysis as Record<string, unknown>).hint as string : undefined,
        };
        console.log('[Repository Load] difficulty =', question.difficulty);
      }

      // 解析 Vision 结果
      let visionText: string | null = null;
      let visionOptions: Array<{ label: string; text: string }> | null = null;
      let visionStudentAnswer: string | null = null;
        let visionStudentWork: string | null = null;
  let visionDiagramType: string | null = null;
  let visionDiagramDescription: string | null = null;
      let visionStudentAnswers: Array<{ questionNo: number; answer: string }> | null = null;
      let visionQuestions: Array<{ questionNo?: number; questionText: string; options: Array<{ label: string; text: string }>; studentAnswer: string | null }> | null = null;
      let visionConfidence: number | null = null;
      let recognitionWarnings: string[] | null = null;
      if (question.vision_result) {
        try {
          const vr = JSON.parse(question.vision_result);
          visionText = vr.questionText ?? null;
          visionOptions = safeOptions(vr.options);
          visionStudentAnswer = vr.studentAnswer ?? null;
                    visionStudentWork = vr.studentWork ?? null;
          visionDiagramType = typeof vr.diagramType === 'string' ? vr.diagramType : null;
          visionDiagramDescription = typeof vr.diagramDescription === 'string' ? vr.diagramDescription : null;
          visionStudentAnswers = Array.isArray(vr.studentAnswers) ? vr.studentAnswers : null;
          visionQuestions = Array.isArray(vr.questions) ? (vr.questions as Array<{ questionText?: unknown; options?: unknown; studentAnswer?: unknown }>).map((q) => ({
          questionNo: typeof (q as { questionNo?: unknown }).questionNo === 'number' ? (q as { questionNo: number }).questionNo : undefined,
          questionText: typeof q.questionText === 'string' ? q.questionText : '',
          options: safeOptions(q.options),
          studentAnswer: typeof q.studentAnswer === 'string' ? q.studentAnswer : null,
        })) : null;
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
        visionDiagramType,
        visionDiagramDescription,
        visionStudentAnswers,
        visionQuestions,
        visionConfidence,
        recognitionWarnings,
        favorite: question.favorite === 1,
      });
    } catch {
      setData(null);
      Alert.alert('加载失败', '无法读取错题详情，请重试。');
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
      const difficultyRaw = (analysisResult as Record<string, unknown> | undefined)?.difficulty
        ?? (analysisResult as Record<string, unknown> | undefined)?.difficultyScore
        ?? (analysisResult as Record<string, unknown> | undefined)?.difficulty_level
        ?? (analysisResult as Record<string, unknown> | undefined)?.difficultyLabel;
      const difficultyNum = typeof difficultyRaw === 'number' ? difficultyRaw : typeof difficultyRaw === 'string' ? Number(difficultyRaw) : Number.NaN;
      const difficulty = Number.isFinite(difficultyNum) ? Math.min(1, Math.max(0, difficultyNum)) : 0;
            console.log('[DifficultyDebug]', JSON.stringify({
        hasDifficulty: difficultyRaw !== undefined && difficultyRaw !== null,
        difficultyValue: difficultyRaw ?? null,
        availableKeys: analysisResult ? Object.keys(analysisResult) : [],
      }));
      console.log('[Repository Save] difficulty =', difficulty);
      await wqRepo.updateAnalysis(questionId, {
        status: 'completed',
        // Vision 字段
        vision_status: 'completed',
        vision_provider: 'qwen',
        vision_model: model ?? 'qwen3.7-flash',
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
        difficulty,
        userAnswer: typeof (visionResult as { studentAnswer?: unknown } | undefined)?.studentAnswer === 'string'
          ? (visionResult as { studentAnswer: string }).studentAnswer
          : '',
        correctAnswer: typeof (visionResult as { correctAnswer?: unknown; answer?: unknown } | undefined)?.correctAnswer === 'string'
          ? (visionResult as { correctAnswer: string }).correctAnswer
          : typeof (visionResult as { answer?: unknown } | undefined)?.answer === 'string'
            ? (visionResult as { answer: string }).answer
            : '',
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
      // 读取第一张图片 → 压缩副本 → base64（只优化发送给 AI 的副本）
      const firstImageUri = data.imageUris[0];
      const compressedUri = await compressImageForAI(firstImageUri);
      const imageFile = new File(compressedUri);
      const imageBase64 = imageFile.base64Sync();
      Image.getSize(
        compressedUri,
        (width, height) => console.log('[VisionImageDebug]', JSON.stringify({ width, height, byteLength: imageBase64.length })),
        () => console.log('[VisionImageDebug]', JSON.stringify({ width: null, height: null, byteLength: imageBase64.length })),
      );

      const db = await getDatabase();
      const settingsRepo = new SettingsRepository(db);
      const [providerId, visionProviderId, visionModel, selectedModel] = await Promise.all([
        settingsRepo.get('ai_selected_provider_id'),
        settingsRepo.get('ai_vision_provider_id'),
        settingsRepo.get('ai_vision_model'),
        settingsRepo.get('ai_selected_model'),
      ]);
      const targetProviderId = visionProviderId || providerId;
      const targetModel = visionModel || selectedModel || '';
      const provider = targetProviderId ? await getLocalProviderById(targetProviderId) : null;
      if (!provider) {
        Alert.alert('分析失败', '请先配置并选择 AI Provider');
        setAnalyzing(false);
        return;
      }
      const visionProvider = targetModel ? { ...provider, models: [targetModel] } : provider;
      const localResult = await analyzeImageWithProvider(visionProvider, imageBase64, 'image/jpeg');
      if (!localResult.success || !localResult.content) {
        Alert.alert('分析失败', localResult.error ?? 'AI Provider 调用失败');
        setAnalyzing(false);
        return;
      }
            let parsedVision: Record<string, unknown>;
      try {
        parsedVision = parseProviderJson(localResult.content) as Record<string, unknown>;
      } catch (err) {
        console.log('[VisionParseError]', JSON.stringify({
          contentType: typeof localResult.content,
          contentLength: typeof localResult.content === 'string' ? localResult.content.length : undefined,
          preview: typeof localResult.content === 'string' ? localResult.content.slice(0, 300) : undefined,
          reason: err instanceof Error ? err.message : String(err),
        }));
        Alert.alert('分析失败', `Vision 解析失败：${err instanceof Error ? err.message : 'AI Provider 返回结果无法解析'}`);
        setAnalyzing(false);
        return;
      }
      console.log('[VisionSubjectDebug]', JSON.stringify({
        questionTextLength: typeof parsedVision.questionText === 'string' ? parsedVision.questionText.length : 0,
        optionsCount: Array.isArray(parsedVision.options) ? parsedVision.options.length : 0,
        hasAnswer: parsedVision.correctAnswer != null || parsedVision.answer != null,
        confidence: typeof parsedVision.confidence === 'number' ? parsedVision.confidence : null,
        questionType: typeof parsedVision.questionType === 'string' ? parsedVision.questionType : null,
      }));
      console.log('[VisionAI] normalized', JSON.stringify({
        questionTextLength: typeof parsedVision.questionText === 'string' ? parsedVision.questionText.length : 0,
        optionsCount: Array.isArray(parsedVision.options) ? parsedVision.options.length : 0,
        hasStudentAnswer: parsedVision.studentAnswer != null,
        hasCorrectAnswer: parsedVision.correctAnswer != null,
        confidence: typeof parsedVision.confidence === 'number' ? parsedVision.confidence : null,
      }));
      const questionText = typeof parsedVision.questionText === 'string' ? parsedVision.questionText.trim() : '';
      const optionsCount = Array.isArray(parsedVision.options) ? parsedVision.options.length : 0;
      const questionType = typeof parsedVision.questionType === 'string' ? parsedVision.questionType : '';
      if (questionText.length === 0 || questionText.length < 5) {
        Alert.alert('分析失败', '题目识别不完整，请重新拍摄清晰图片');
        setAnalyzing(false);
        return;
      }
      if ((questionType.includes('choice') || questionType.includes('选择')) && optionsCount > 0 && optionsCount < 2) {
        Alert.alert('分析失败', '题目识别不完整，请重新拍摄清晰图片');
        setAnalyzing(false);
        return;
      }
      const visionConfidence = typeof parsedVision.confidence === 'number' ? parsedVision.confidence : 0;
      if (visionConfidence > 0 && visionConfidence < 0.3) {
        Alert.alert('分析失败', '题目识别不完整，请重新拍摄清晰图片');
        setAnalyzing(false);
        return;
      }
            const result = {
        success: true,
        data: {
          visionResult: parsedVision,
          visionModel: localResult.model,
          analysisResult: undefined,
        },
      } as unknown as import('../api/ai').AnalyzeResult;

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

        const subjectName = subjectNameOf(data.subjectId as never) ?? '';
        const analysis = await analyzeReview(parsedVision as Record<string, unknown>, subjectName);
        if (!analysis.success || !analysis.data?.analysisResult) {
          Alert.alert('分析失败', analysis.error?.message ?? 'AI 分析失败，请重试');
          return;
        }

        await persistAnalysis(
          analysis.data.visionResult as Record<string, unknown> | undefined,
          analysis.data.analysisResult as Record<string, unknown> | undefined,
          localResult.model,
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
        <GlassBackdrop />
        <View style={styles.center}><Text>加载中...</Text></View>
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <SafeAreaView edges={['top']} style={styles.safe}>
        <GlassBackdrop />
        <View style={styles.center}><Text>错题不存在</Text></View>
      </SafeAreaView>
    );
  }

  const analysis = data.analysis;
  const analysisStatus = analysis?.analysisStatus ?? '';

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <GlassBackdrop />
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

            {/* 用户语言状态 */}
            {visionStatusMessage(
              false,
              data.recognitionWarnings ?? [],
              !!data.visionStudentAnswer || !!data.visionStudentWork,
            ) ? (
              <Text style={styles.statusText}>{visionStatusMessage(
                false,
                data.recognitionWarnings ?? [],
                !!data.visionStudentAnswer || !!data.visionStudentWork,
              )}</Text>
            ) : null}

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
              <MathTextRenderer style={styles.value}>{data.visionText}</MathTextRenderer>
            </View>

            {data.visionDiagramType && data.visionDiagramType !== 'none' ? (
              <View style={styles.field}>
                <Text style={styles.label}>图示</Text>
                {data.visionDiagramDescription ? (
                  <Text style={styles.value}>{data.visionDiagramDescription}</Text>
                ) : (
                  <Text style={styles.value}>{data.visionDiagramType}</Text>
                )}
              </View>
            ) : null}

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
                      <MathTextRenderer style={styles.subQuestionText}>{q.questionText}</MathTextRenderer>
                    ) : null}
                    {q.options && q.options.length > 0 ? (
                      <View style={styles.subOptions}>
                        {q.options.map((opt, j) => (
                          <MathTextRenderer key={j} style={styles.subOptionText}>{opt.label}. {opt.text}</MathTextRenderer>
                        ))}
                      </View>
                    ) : null}
                    {q.studentAnswer ? (
                      <MathTextRenderer style={styles.subAnswer}>答案：{q.studentAnswer}</MathTextRenderer>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}

            {data.visionStudentWork ? (
              <View style={styles.field}>
                <Text style={styles.label}>手写内容</Text>
                <MathTextRenderer style={styles.value}>{data.visionStudentWork}</MathTextRenderer>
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
              <ActivityIndicator color={theme.primary} size="small" />
              <Text style={styles.processingText}>AI 分析中…</Text>
            </View>
          ) : analysis && analysisStatus === 'completed' ? (
            <View style={styles.analysisResult}>
              {analysis.errorReason ? (
                <View style={styles.field}>
                  <Text style={styles.label}>错误原因</Text>
                  <MathTextRenderer style={styles.value}>{cleanAiText(analysis.errorReason)}</MathTextRenderer>
                </View>
              ) : null}

              {analysis.knowledgePoints.length > 0 ? (
                <View style={styles.field}>
                  <Text style={styles.label}>知识点</Text>
                  <View style={styles.chips}>
                    {cleanKnowledgePoints(analysis.knowledgePoints).map((kp, i) => (
                      <View key={i} style={styles.chip}>
                        <MathTextRenderer style={styles.chipText}>{kp}</MathTextRenderer>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.label}>难度</Text>
                <Text style={styles.value}>
                  {analysis.difficulty <= 0
                    ? '未评估'
                    : `${analysis.difficulty <= 0.3 ? '基础' : analysis.difficulty <= 0.6 ? '中等' : '较难'}（${analysis.difficulty.toFixed(1)}）`}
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

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.background },
  content: { padding: SPACING.md, paddingBottom: 120, gap: SPACING.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: theme.text, flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: SPACING.sm },
  editTitleBtn: {
    backgroundColor: theme.glass,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: theme.glassBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editTitleText: { color: theme.primary, fontSize: 13, fontWeight: '600' },
  field: { gap: SPACING.xs },
  label: { fontSize: 14, fontWeight: '600', color: theme.textSecondary },
  value: { fontSize: 16, color: theme.text },
  imageScroll: { flexGrow: 0 },
  image: {
    width: 150, height: 150, borderRadius: 20,
    marginRight: SPACING.sm,
  },
  aiSection: {
    backgroundColor: theme.glass,
    borderRadius: 32,
    padding: 20,
    gap: 16,
    shadowColor: theme.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: theme.text },
  analyzeBtn: {
    backgroundColor: theme.glassStrong,
    borderWidth: 0.5,
    borderColor: theme.glassBorder,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: theme.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  btnDisabled: { opacity: 0.5 },
  analyzeBtnText: { color: theme.text, fontSize: 16, fontWeight: '600' },
  processingRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  processingText: { fontSize: 14, color: theme.textSecondary },
  analysisResult: { gap: SPACING.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs },
  chip: {
    backgroundColor: theme.glassLight,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { color: theme.primary, fontSize: 12 },
  analysisText: { fontSize: 15, color: theme.text, lineHeight: 22 },
  retryBtn: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 24,
    paddingVertical: 12,
    alignItems: 'center',
  },
  retryBtnText: { color: theme.primary, fontSize: 14, fontWeight: '600' },
  warningBox: {
    backgroundColor: theme.glassLight,
    borderRadius: 18,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: theme.border,
  },
  warningText: { fontSize: 13, color: theme.warning },
  statusText: { fontSize: 13, color: theme.success, marginBottom: 6 },
  subQuestion: {
    backgroundColor: theme.glass,
    borderRadius: 18,
    padding: 14,
    gap: 8,
    borderWidth: 0.5,
    borderColor: theme.glassBorder,
  },
  subQuestionNo: { fontSize: 14, fontWeight: '700', color: theme.primary },
  subQuestionText: { fontSize: 14, color: theme.text, lineHeight: 20 },
  subOptions: { gap: 2 },
  subOptionText: { fontSize: 13, color: theme.textSecondary },
  subAnswer: { fontSize: 13, color: theme.primary, fontWeight: '600' },
});
