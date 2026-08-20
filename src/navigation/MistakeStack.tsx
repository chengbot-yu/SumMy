/**
 * navigation/MistakeStack.tsx —— 错题 Tab 内嵌套的 Stack 导航。
 *
 * 结构：
 *   SubjectList (MistakesScreen)
 *     → SubjectMistakesScreen（某科错题列表）
 *     → MistakeDetailScreen（错题详情）
 *     → ImageViewerScreen（全屏图片查看）
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { COLORS } from '../theme/colors';
import type { SubjectId } from '../core/subjects';
import MistakesScreen from '../screens/MistakesScreen';
import SubjectMistakesScreen from '../screens/SubjectMistakesScreen';
import MistakeDetailScreen from '../screens/MistakeDetailScreen';
import ImageViewerScreen from '../screens/ImageViewerScreen';
import EditMistakeTitleScreen from '../screens/EditMistakeTitleScreen';

export type MistakeStackParamList = {
  SubjectList: undefined;
  SubjectMistakes: { subjectId: SubjectId };
  MistakeDetail: { questionId: string };
  ImageViewer: { uri: string; title?: string };
  EditTitle: { questionId: string; currentTitle: string };
};

const Stack = createNativeStackNavigator<MistakeStackParamList>();

export default function MistakeStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.surface },
        headerTintColor: COLORS.text,
        headerTitleStyle: { fontWeight: '600' },
      }}
    >
      <Stack.Screen
        name="SubjectList"
        component={MistakesScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="SubjectMistakes"
        component={SubjectMistakesScreen}
        options={{ title: '错题列表' }}
      />
      <Stack.Screen
        name="MistakeDetail"
        component={MistakeDetailScreen}
        options={{ title: '错题详情' }}
      />
      <Stack.Screen
        name="ImageViewer"
        component={ImageViewerScreen}
        options={{ title: '图片查看', headerStyle: { backgroundColor: '#000' }, headerTintColor: '#FFF' }}
      />
      <Stack.Screen
        name="EditTitle"
        component={EditMistakeTitleScreen}
        options={{ title: '编辑标题' }}
      />
    </Stack.Navigator>
  );
}
