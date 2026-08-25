/**
 * src/features/aiConfig/AIProviderManager.tsx —— Phase 15.0
 * AI Provider 配置中心：Glass UI / 未来主义 / 响应式。
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GlassCard } from '../../components/GlassCard';
import { GlassToast } from '../../components/GlassToast';
import { AnimatedPressable } from '../../components/AnimatedPressable';
import { StatusBadge } from '../../components/StatusBadge';
import { typography } from '../../theme/glass';
import { useTheme } from '../../theme/ThemeContext';
import type { ThemeColors } from '../../theme/theme';
import { fetchModelsFromProvider, diagnoseProviderConnection, testVisionMinimalWithProvider, analyzeReviewWithProvider } from '../../ai/localAiClient';
import {
  deleteLocalProvider,
  getLocalProviderById,
  getLocalProviders,
  saveLocalProvider,
} from '../../ai/providerStorage';
import { getDatabase } from '../../database/db';
import { SettingsRepository } from '../../database/repositories/SettingsRepository';

export interface SafeAIProvider {
  id: string;
  name: string;
  baseUrl: string;
  models: string[];
  enabled: boolean;
  apiKeyMasked: string;
}

const MODEL_CAPABILITY_TAGS: Record<string, string[]> = {
  'kimi-k2.6': ['Vision', 'Reasoning', 'Tools'],
  'kimi-k2.5': ['Vision', 'Reasoning', 'Tools'],
  'qwen3.7-max': ['Vision', 'Reasoning', 'Tools'],
  'seed-2.1-turbo': ['Vision', 'Reasoning', 'Tools'],
  'qwen3.7-flash': ['Vision', 'Reasoning'],
  'seed-2.1-pro': ['Text Only'],
  'deepseek-chat': ['Text Only', 'Tools'],
  'deepseek-reasoner': ['Text Only', 'Reasoning'],
};

function getModelTags(model: string): string[] {
  return MODEL_CAPABILITY_TAGS[model] ?? [];
}

const VISION_UNSUPPORTED_MODELS = new Set(['seed-2.1-pro', 'deepseek-chat', 'deepseek-reasoner']);

function isVisionUnsupported(model: string): boolean {
  return VISION_UNSUPPORTED_MODELS.has(model);
}

export default function AIProviderManager() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [providers, setProviders] = useState<SafeAIProvider[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState('');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [visionProviderId, setVisionProviderId] = useState<string>('');
  const [visionModel, setVisionModel] = useState<string>('');
  const [analysisProviderId, setAnalysisProviderId] = useState<string>('');
  const [analysisModel, setAnalysisModel] = useState<string>('');
  const [examProviderId, setExamProviderId] = useState<string>('');
  const [examModel, setExamModel] = useState<string>('');
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [modelsError, setModelsError] = useState('');
  const [newModel, setNewModel] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [toast, setToast] = useState('');
  const [diagnosing, setDiagnosing] = useState(false);
  const [visionTesting, setVisionTesting] = useState(false);
  const [analysisTesting, setAnalysisTesting] = useState(false);

  const showToast = (message: string) => {
    setToast(message);
  };

  const handleDiagnose = async () => {
    const providerId = selectedProviderId || providers[0]?.id;
    if (!providerId) {
      showToast('请先添加并选择 AI Provider');
      return;
    }
    const provider = await getLocalProviderById(providerId);
    if (!provider) {
      showToast('Provider 不存在');
      return;
    }
    setDiagnosing(true);
    try {
      const result = await diagnoseProviderConnection(provider);
      showToast(result.success
        ? `连接成功\nProvider: ${result.provider}\nModel: ${result.model}`
        : `${result.message}\nProvider: ${result.provider}\nModel: ${result.model}`);
    } catch {
      showToast('诊断失败，请检查网络');
    } finally {
      setDiagnosing(false);
    }
  };

  const handleVisionMinimalTest = async () => {
    const providerId = visionProviderId || selectedProviderId || providers[0]?.id;
    if (!providerId) {
      showToast('请先配置 Vision Provider');
      return;
    }
    const provider = await getLocalProviderById(providerId);
    const model = visionModel || selectedModel || provider?.models[0];
    if (!provider || !model) {
      showToast('Vision Provider 或模型不存在');
      return;
    }
    setVisionTesting(true);
    try {
      const result = await testVisionMinimalWithProvider({ ...provider, models: [model] });
      showToast(result.success
        ? `Vision Minimal OK\nstatus=${result.status} duration=${result.durationMs}ms`
        : `Vision Minimal Fail\n${result.error ?? `status=${result.status}`}\n${result.body?.slice(0, 150) ?? ''}`);
    } catch {
      showToast('Vision 最小请求异常');
    } finally {
      setVisionTesting(false);
    }
  };

  const handleDeepSeekAnalysisTest = async () => {
    const providerId = analysisProviderId || selectedProviderId || providers[0]?.id;
    if (!providerId) {
      showToast('请先配置 Analysis Provider');
      return;
    }
    const provider = await getLocalProviderById(providerId);
    const model = analysisModel || selectedModel || provider?.models[0];
    if (!provider || !model) {
      showToast('Analysis Provider 或模型不存在');
      return;
    }
    const testVisionOutput = {
      questionText: '已知函数 f(x)=x²-2x+3，求函数最小值。',
      options: ['A. 1', 'B. 2', 'C. 3', 'D. 4'],
      studentAnswer: 'A',
      studentWork: '将函数配方得到 (x-1)²+2，所以选择A。',
      correctAnswer: 'B',
      questionType: 'choice',
      confidence: 0.95,
    };
    setAnalysisTesting(true);
    try {
      const result = await analyzeReviewWithProvider({ ...provider, models: [model] }, testVisionOutput, '数学');
      showToast(result.success
        ? `DeepSeek OK content=${result.content?.length ?? 0}`
        : `DeepSeek Fail ${result.error ?? '未知错误'}`);
    } catch {
      showToast('DeepSeek 分析测试异常');
    } finally {
      setAnalysisTesting(false);
    }
  };

  const enterAnim = useRef(new Animated.Value(0)).current;
  const floatAnims = useRef<Animated.Value[]>([]).current;
  const revealAnims = useRef<Animated.Value[]>([]).current;
  const addAnim = useRef(new Animated.Value(0)).current;
  const loopsRef = useRef<Animated.CompositeAnimation[]>([]);

  useEffect(() => {
    Animated.timing(enterAnim, { toValue: 1, duration: 520, useNativeDriver: true }).start();
  }, [enterAnim]);

  useEffect(() => {
    while (floatAnims.length < providers.length) {
      const anim = new Animated.Value(0);
      floatAnims.push(anim);
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(anim, { toValue: 1, duration: 1800, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 1800, useNativeDriver: true }),
        ]),
      );
      loopsRef.current.push(loop);
      loop.start();
    }
    return () => {
      loopsRef.current.forEach((l) => l.stop());
      loopsRef.current = [];
    };
  }, [providers.length, floatAnims]);

  useEffect(() => {
    revealAnims.length = 0;
    providers.forEach((_, i) => {
      const v = new Animated.Value(0);
      revealAnims.push(v);
    });
    if (revealAnims.length > 0) {
      Animated.stagger(
        80,
        revealAnims.map((v) => Animated.timing(v, { toValue: 1, duration: 420, useNativeDriver: true })),
      ).start();
    }
  }, [providers.length, revealAnims]);

  const refresh = async () => {
    setLoading(true);
    try {
      const list = await getLocalProviders();
      setProviders(list.map((p) => ({ ...p, enabled: true })));
      const db = await getDatabase();
      const repo = new SettingsRepository(db);
      const [savedProviderId, savedModel, visionPid, visionModel, analysisPid, analysisModel, examPid, examModel] = await Promise.all([
        repo.get('ai_selected_provider_id'),
        repo.get('ai_selected_model'),
        repo.get('ai_vision_provider_id'),
        repo.get('ai_vision_model'),
        repo.get('ai_analysis_provider_id'),
        repo.get('ai_analysis_model'),
        repo.get('ai_exam_provider_id'),
        repo.get('ai_exam_model'),
      ]);
      if (savedProviderId) setSelectedProviderId(savedProviderId);
      if (savedModel) setSelectedModel(savedModel);
      if (visionPid) setVisionProviderId(visionPid);
      if (visionModel) setVisionModel(visionModel);
      if (analysisPid) setAnalysisProviderId(analysisPid);
      if (analysisModel) setAnalysisModel(analysisModel);
      if (examPid) setExamProviderId(examPid);
      if (examModel) setExamModel(examModel);
      if (!savedProviderId && list.length > 0) {
        setSelectedProviderId(list[0].id);
        setSelectedModel(list[0].models[0] ?? '');
      }
    } catch {
      // 服务器不可用时保持现状
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFetchModels = async () => {
    if (!baseUrl.trim() || !apiKey.trim()) {
      Alert.alert('信息不完整', '请先填写 API Base URL 和 API Key');
      return;
    }
    setFetchingModels(true);
    setModelsError('');
    setFetchedModels([]);
    setNewModel('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const models = await fetchModelsFromProvider(baseUrl.trim(), apiKey);
      const list = models.map((m) => m.id);
      setFetchedModels(list);
      if (list.length > 0) {
        setNewModel(list[0]);
        setModels(list[0]);
      }
      setModelsError('');
    } catch (err) {
      const msg = err instanceof Error && err.name === 'AbortError' ? '获取模型列表超时' : '网络连接异常，无法获取模型列表';
      setModelsError(msg);
      setFetchedModels([]);
      setNewModel('');
    } finally {
      clearTimeout(timer);
      setFetchingModels(false);
    }
  };

  const handleAddProvider = async () => {
    if (!name.trim() || !baseUrl.trim() || !apiKey.trim()) {
      Alert.alert('信息不完整', '请填写名称、API Base URL 和 API Key');
      return;
    }
    const modelList = newModel
      ? [newModel]
      : models
          .split(',')
          .map((m) => m.trim())
          .filter((m) => m.length > 0);
    try {
      await saveLocalProvider({
        id: `provider_${Date.now()}`,
        name: name.trim(),
        baseUrl: baseUrl.trim(),
        apiKey,
        models: modelList,
      });
      setName('');
      setBaseUrl('');
      setApiKey('');
      setModels('');
      setNewModel('');
      setFetchedModels([]);
      setModelsError('');
      setShowAdd(false);
      await refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '保存失败';
      Alert.alert('添加失败', msg);
    }
  };

  const handleDeleteProvider = async (id: string) => {
    Alert.alert('删除 Provider', '确定删除该 Provider？删除后无法恢复。', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            const ok = await deleteLocalProvider(id);
            if (!ok) {
              Alert.alert('删除失败', 'Provider 不存在');
              return;
            }
            const shouldClearVision = visionProviderId === id;
            const shouldClearAnalysis = analysisProviderId === id;
            const shouldClearExam = examProviderId === id;
            if (selectedProviderId === id || shouldClearVision || shouldClearAnalysis || shouldClearExam) {
              if (selectedProviderId === id) {
                setSelectedProviderId('');
                setSelectedModel('');
              }
              if (shouldClearVision) {
                setVisionProviderId('');
                setVisionModel('');
              }
              if (shouldClearAnalysis) {
                setAnalysisProviderId('');
                setAnalysisModel('');
              }
              if (shouldClearExam) {
                setExamProviderId('');
                setExamModel('');
              }
              try {
                const db = await getDatabase();
                const repo = new SettingsRepository(db);
                if (selectedProviderId === id) {
                  await repo.remove('ai_selected_provider_id');
                  await repo.remove('ai_selected_model');
                }
                if (shouldClearVision) {
                  await repo.remove('ai_vision_provider_id');
                  await repo.remove('ai_vision_model');
                }
                if (shouldClearAnalysis) {
                  await repo.remove('ai_analysis_provider_id');
                  await repo.remove('ai_analysis_model');
                }
                if (shouldClearExam) {
                  await repo.remove('ai_exam_provider_id');
                  await repo.remove('ai_exam_model');
                }
              } catch {
                // 清理失败不影响删除结果
              }
            }
            await refresh();
          } catch {
            Alert.alert('删除失败', '网络连接异常');
          }
        },
      },
    ]);
  };

  const handleSaveSelection = async () => {
    // 未单独选择 Vision / Analysis 时，回退到当前激活 Provider/Model
    const effVisionProviderId = visionProviderId || selectedProviderId;
    const effVisionModel = visionModel || selectedModel;
    const effAnalysisProviderId = analysisProviderId || selectedProviderId;
    const effAnalysisModel = analysisModel || selectedModel;
    const effExamProviderId = examProviderId || analysisProviderId || selectedProviderId;
    const effExamModel = examModel || analysisModel || selectedModel;

    if (effVisionProviderId && effVisionModel && isVisionUnsupported(effVisionModel)) {
      showToast('当前模型不支持图片识别，请选择支持 Vision 的模型');
      return;
    }
    try {
      const db = await getDatabase();
      const repo = new SettingsRepository(db);

      if (effVisionProviderId && effVisionModel) {
        await repo.set('ai_vision_provider_id', effVisionProviderId);
        await repo.set('ai_vision_model', effVisionModel);
      }
      if (effAnalysisProviderId && effAnalysisModel) {
        await repo.set('ai_analysis_provider_id', effAnalysisProviderId);
        await repo.set('ai_analysis_model', effAnalysisModel);
      }
      if (effExamProviderId && effExamModel) {
        await repo.set('ai_exam_provider_id', effExamProviderId);
        await repo.set('ai_exam_model', effExamModel);
      }
      if (selectedProviderId && selectedModel) {
        await repo.set('ai_selected_provider_id', selectedProviderId);
        await repo.set('ai_selected_model', selectedModel);
      }

      const visionText = effVisionProviderId ? `${effVisionProviderId}/${effVisionModel}` : '未配置';
      const analysisText = effAnalysisProviderId ? `${effAnalysisProviderId}/${effAnalysisModel}` : '未配置';
      const examText = effExamProviderId ? `${effExamProviderId}/${effExamModel}` : '未配置';
      showToast(`Vision: ${visionText}\nAnalysis: ${analysisText}\nExam: ${examText}`);
    } catch {
      showToast('保存失败：无法写入本地配置');
    }
  };

  const toggleAdd = () => {
    const next = !showAdd;
    setShowAdd(next);
    Animated.timing(addAnim, { toValue: next ? 1 : 0, duration: 260, useNativeDriver: false }).start();
  };

  const enterStyle = {
    opacity: enterAnim,
    transform: [
      {
        translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }),
      },
    ],
  };

  return (
    <View style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[styles.hero, enterStyle]}>
          <Text style={styles.heroKicker}>AI CORE</Text>
          <Text style={styles.heroTitle}>Provider Control Center</Text>
          <Text style={styles.heroMeta}>{loading ? 'SYNCING PROVIDERS…' : `${providers.length} PROVIDERS CONNECTED`}</Text>
        </Animated.View>

        {providers.map((p, idx) => {
          const active = selectedProviderId === p.id;
          const floatY = floatAnims[idx]?.interpolate({
            inputRange: [0, 1],
            outputRange: [0, -4],
          }) ?? 0;
          const reveal = revealAnims[idx];
          return (
            <Animated.View
              key={p.id}
              style={[
                styles.glassCard,
                active && styles.activeCard,
                {
                  opacity: reveal ?? 1,
                  transform: [
                    { translateY: reveal ? reveal.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) : 0 },
                    { translateY: floatY },
                    { scale: reveal ? reveal.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) : 1 },
                  ],
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleWrap}>
                  <View style={[styles.statusDot, active && styles.statusDotActive]} />
                  <Text style={styles.cardTitle}>{p.name}</Text>
                </View>
                <Pressable style={styles.deleteIcon} onPress={() => handleDeleteProvider(p.id)} hitSlop={8}>
                  <Text style={styles.deleteIconText}>✕</Text>
                </Pressable>
              </View>
              <View style={{ marginTop: 8 }}>
                <StatusBadge label={active ? 'ACTIVE' : 'STANDBY'} active={active} />
              </View>
              <Text style={styles.cardModel}>MODEL: {selectedProviderId === p.id && selectedModel ? selectedModel : p.models[0] ?? 'N/A'}</Text>
              <Text style={styles.cardUrl} numberOfLines={1}>{p.baseUrl}</Text>
              <AnimatedPressable
                style={[styles.selectBtn, active && styles.selectBtnActive]}
                onPress={() => {
                  setSelectedProviderId(p.id);
                  setSelectedModel(p.models[0] ?? '');
                  if (!visionProviderId) {
                    setVisionProviderId(p.id);
                    setVisionModel(p.models[0] ?? '');
                  }
                  if (!analysisProviderId) {
                    setAnalysisProviderId(p.id);
                    setAnalysisModel(p.models[0] ?? '');
                  }
                }}
              >
                <Text style={styles.selectBtnText}>{active ? 'ACTIVE' : 'SELECT'}</Text>
              </AnimatedPressable>
            </Animated.View>
          );
        })}

        <View style={styles.sectionLabel}>
          <Text style={styles.sectionKicker}>AI ROUTE SELECTOR</Text>
          <Text style={styles.sectionTitle}>Vision / Analysis Pipelines</Text>
        </View>

        <View style={styles.glassCard}>
          <Text style={styles.pipelineTitle}>VISION PIPELINE</Text>
          {providers.map((p) => {
            const active = visionProviderId === p.id;
            return (
              <Pressable
                key={`v-${p.id}`}
                style={[styles.pipelineRow, active && styles.pipelineRowActive]}
                onPress={() => {
                  setVisionProviderId(p.id);
                  setVisionModel(p.models[0] ?? '');
                }}
              >
                <Text style={styles.pipelineName}>{p.name}</Text>
                <Text style={styles.pipelineStatus}>{active ? 'ACTIVE' : 'IDLE'}</Text>
              </Pressable>
            );
          })}
          {visionProviderId ? (
            <View style={styles.modelList}>
              {(providers.find((p) => p.id === visionProviderId)?.models ?? []).map((m) => (
                <Pressable
                  key={`vm-${m}`}
                  style={[styles.modelOption, visionModel === m && styles.modelOptionActive]}
                  onPress={() => setVisionModel(m)}
                >
                  <Text style={visionModel === m ? styles.modelTextActive : styles.modelText}>
                    {visionModel === m ? '[x]' : '[ ]'} {m} {getModelTags(m).length ? `[${getModelTags(m).join('] [')}]` : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.glassCard}>
          <Text style={styles.pipelineTitle}>ANALYSIS PIPELINE</Text>
          {providers.map((p) => {
            const active = analysisProviderId === p.id;
            return (
              <Pressable
                key={`a-${p.id}`}
                style={[styles.pipelineRow, active && styles.pipelineRowActive]}
                onPress={() => {
                  setAnalysisProviderId(p.id);
                  setAnalysisModel(p.models[0] ?? '');
                }}
              >
                <Text style={styles.pipelineName}>{p.name}</Text>
                <Text style={styles.pipelineStatus}>{active ? 'ACTIVE' : 'IDLE'}</Text>
              </Pressable>
            );
          })}
          {analysisProviderId ? (
            <View style={styles.modelList}>
              {(providers.find((p) => p.id === analysisProviderId)?.models ?? []).map((m) => (
                <Pressable
                  key={`am-${m}`}
                  style={[styles.modelOption, analysisModel === m && styles.modelOptionActive]}
                  onPress={() => setAnalysisModel(m)}
                >
                  <Text style={analysisModel === m ? styles.modelTextActive : styles.modelText}>
                    {analysisModel === m ? '[x]' : '[ ]'} {m} {getModelTags(m).length ? `[${getModelTags(m).join('] [')}]` : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.glassCard}>
          <Text style={styles.pipelineTitle}>EXAM GENERATION PIPELINE</Text>
          <Text style={styles.pipelineHint}>需要支持文本生成和 JSON 输出</Text>
          {providers.map((p) => {
            const active = examProviderId === p.id;
            return (
              <Pressable
                key={`e-${p.id}`}
                style={[styles.pipelineRow, active && styles.pipelineRowActive]}
                onPress={() => {
                  setExamProviderId(p.id);
                  setExamModel(p.models[0] ?? '');
                }}
              >
                <Text style={styles.pipelineName}>{p.name}</Text>
                <Text style={styles.pipelineStatus}>{active ? 'ACTIVE' : 'IDLE'}</Text>
              </Pressable>
            );
          })}
          {examProviderId ? (
            <View style={styles.modelList}>
              {(providers.find((p) => p.id === examProviderId)?.models ?? []).map((m) => (
                <Pressable
                  key={`em-${m}`}
                  style={[styles.modelOption, examModel === m && styles.modelOptionActive]}
                  onPress={() => setExamModel(m)}
                >
                  <Text style={examModel === m ? styles.modelTextActive : styles.modelText}>
                    {examModel === m ? '[x]' : '[ ]'} {m} {getModelTags(m).length ? `[${getModelTags(m).join('] [')}]` : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <AnimatedPressable style={styles.addToggle} onPress={toggleAdd}>
          <Text style={styles.addToggleText}>{showAdd ? '− COLLAPSE PROVIDER SETUP' : '+ ADD AI PROVIDER'}</Text>
        </AnimatedPressable>

        {showAdd ? (
          <Animated.View style={[styles.glassCard, { opacity: addAnim }]}>
            <Text style={styles.pipelineTitle}>INITIALIZE PROVIDER</Text>

            <Text style={styles.label}>PROVIDER NAME</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="DeepSeek / Qwen / Relay" placeholderTextColor={theme.textMuted} />

            <Text style={styles.label}>API BASE URL</Text>
            <TextInput
              style={styles.input}
              value={baseUrl}
              onChangeText={(v) => {
                setBaseUrl(v);
                setFetchedModels([]);
                setNewModel('');
                setModelsError('');
              }}
              placeholder="https://api.example.com/v1"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.label}>API KEY</Text>
            <TextInput
              style={styles.input}
              value={apiKey}
              onChangeText={(v) => {
                setApiKey(v);
                setFetchedModels([]);
                setNewModel('');
                setModelsError('');
              }}
              placeholder="sk-••••••••••••••••"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.label}>MODEL</Text>
            <Pressable style={styles.fetchBtn} onPress={handleFetchModels} disabled={fetchingModels}>
              <Text style={styles.fetchText}>{fetchingModels ? 'SYNCING…' : 'FETCH MODELS'}</Text>
            </Pressable>
            {modelsError ? <Text style={styles.errorText}>无法获取模型列表：{modelsError}</Text> : null}

            {fetchedModels.length > 0 ? (
              <View style={styles.modelList}>
                {fetchedModels.map((m) => {
                  const active = newModel === m;
                  return (
                    <Pressable
                      key={m}
                      style={[styles.modelOption, active && styles.modelOptionActive]}
                      onPress={() => {
                        setNewModel(m);
                        setModels(m);
                      }}
                    >
                      <Text style={active ? styles.modelTextActive : styles.modelText}>{active ? '[x]' : '[ ]'} {m}</Text>
                      {getModelTags(m).length > 0 ? (
                        <Text style={styles.modelTag}>[{getModelTags(m).join('] [')}]</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <TextInput
                style={styles.input}
                value={models}
                onChangeText={(v) => {
                  setModels(v);
                  setNewModel('');
                }}
                placeholder="model-name"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
            )}

            <AnimatedPressable style={styles.primaryBtn} onPress={handleAddProvider}>
              <Text style={styles.primaryBtnText}>INITIALIZE PROVIDER</Text>
            </AnimatedPressable>
          </Animated.View>
        ) : null}

        <View style={styles.actionGroup}>
          <AnimatedPressable style={styles.saveBtn} onPress={handleDiagnose} disabled={diagnosing}>
            <Text style={styles.saveText}>{diagnosing ? '诊断中...' : '测试连接'}</Text>
          </AnimatedPressable>

          <AnimatedPressable style={styles.saveBtn} onPress={handleVisionMinimalTest} disabled={visionTesting}>
            <Text style={styles.saveText}>{visionTesting ? 'Vision测试中...' : 'VISION MIN TEST'}</Text>
          </AnimatedPressable>

          <AnimatedPressable style={styles.saveBtn} onPress={handleDeepSeekAnalysisTest} disabled={analysisTesting}>
            <Text style={styles.saveText}>{analysisTesting ? 'DeepSeek测试中...' : 'DEEPSEEK ANALYSIS TEST'}</Text>
          </AnimatedPressable>

          <AnimatedPressable style={styles.saveBtn} onPress={handleSaveSelection}>
            <Text style={styles.saveText}>SAVE ROUTING CONFIG</Text>
          </AnimatedPressable>
        </View>
      </ScrollView>
      <GlassToast visible={toast.length > 0} message={toast} onHide={() => setToast('')} />
    </View>
  );
}

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 72, maxWidth: 560, width: '100%', alignSelf: 'center' },
  background: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  orbit: { position: 'absolute', top: 30, right: -30, opacity: 0.18 },
  orbitText: { color: theme.text, fontSize: 18, fontVariant: ['tabular-nums'] },
  particle: { position: 'absolute', backgroundColor: theme.textSecondary, opacity: 0.4 },
  hero: { marginBottom: 24 },
  heroKicker: { color: theme.textSecondary, fontSize: 13, letterSpacing: 3, fontWeight: '700' },
  heroTitle: { color: theme.text, fontSize: 26, fontWeight: '800', marginTop: 4 },
  heroMeta: { color: theme.textMuted, fontSize: 12, marginTop: 8, letterSpacing: 1 },
  glassCard: {
    backgroundColor: 'transparent',
    borderRadius: 24,
    borderWidth: 0.5,
    borderColor: theme.glassBorderSoft,
    padding: 16,
    marginBottom: 12,
  },
  activeCard: { borderColor: theme.text, shadowColor: theme.text },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.textMuted },
  statusDotActive: { backgroundColor: theme.text },
  cardTitle: { color: theme.text, fontSize: 17, fontWeight: '700' },
  deleteIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: theme.glassLight, alignItems: 'center', justifyContent: 'center' },
  deleteIconText: { color: theme.danger, fontSize: 14, fontWeight: '700' },
  cardMeta: { color: theme.textMuted, fontSize: 11, letterSpacing: 1, marginTop: 8 },
  cardModel: { color: theme.text, fontSize: 14, fontWeight: '600', marginTop: 4 },
  cardUrl: { color: theme.textMuted, fontSize: 11, marginTop: 4 },
  selectBtn: {
    marginTop: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.glassBorderSoft,
    paddingVertical: 10,
    alignItems: 'center',
  },
  selectBtnActive: { borderColor: theme.text, backgroundColor: theme.glassLight },
  selectBtnText: { color: theme.text, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  sectionLabel: { marginBottom: 14 },
  sectionKicker: { color: theme.textSecondary, fontSize: 11, letterSpacing: 2 },
  sectionTitle: { color: theme.text, fontSize: 16, fontWeight: '700', marginTop: 2 },
  pipelineTitle: { color: theme.text, fontSize: 12, letterSpacing: 1.5, fontWeight: '700', marginBottom: 10 },
  pipelineHint: { color: theme.textMuted, fontSize: 11, marginBottom: 8 },
  pipelineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    marginBottom: 6,
  },
  pipelineRowActive: { backgroundColor: theme.glassLight },
  pipelineName: { color: theme.text, fontSize: 14 },
  pipelineStatus: { color: theme.textMuted, fontSize: 11, letterSpacing: 1 },
  modelList: { marginTop: 6, borderRadius: 18, borderWidth: 1, borderColor: theme.glassBorderSoft, padding: 6 },
  modelOption: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14 },
  modelOptionActive: { backgroundColor: theme.glassLight },
  modelText: { color: theme.textSecondary, fontSize: 13 },
  modelTextActive: { color: theme.text, fontSize: 13, fontWeight: '600' },
  modelTag: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  addToggle: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.border,
    borderStyle: 'dashed',
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  addToggleText: { color: theme.textSecondary, fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  label: { color: theme.textMuted, fontSize: 11, letterSpacing: 1, marginBottom: 4, marginTop: 8 },
  input: {
    backgroundColor: theme.glassStrong,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    borderRadius: 18,
    color: theme.text,
    padding: 14,
    fontSize: 14,
    marginBottom: 8,
  },
  fetchBtn: {
    backgroundColor: theme.glassLight,
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  fetchText: { color: theme.text, fontWeight: '700', fontSize: 12, letterSpacing: 1 },
  errorText: { color: theme.danger, fontSize: 12, marginBottom: 8 },
  primaryBtn: {
    backgroundColor: theme.glassStrong,
    borderRadius: 24,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: theme.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  primaryBtnText: { color: theme.text, fontWeight: '800', fontSize: 13, letterSpacing: 1 },
  actionGroup: {
    marginTop: 24,
    gap: 16,
  },
  saveBtn: {
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: theme.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  saveText: { color: theme.text, fontWeight: '800', fontSize: 13, letterSpacing: 1 },
});
