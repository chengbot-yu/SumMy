/**
 * navigation/MistakeStack.tsx —— 错题 Tab 内嵌套的 Stack 导航。
 *
 * 结构：
 *   SubjectList (MistakesScreen) → SubjectMistakesScreen → MistakeDetailScreen
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { COLORS } from '../theme/colors';
import type { SubjectId } from '../core/subjects';
import MistakesScreen from '../screens/MistakesScreen';
import SubjectMistakesScreen from '../screens/SubjectMistakesScreen';
import MistakeDetailScreen from '../screens/MistakeDetailScreen';

export type MistakeStackParamList = {
  SubjectList: undefined;
  SubjectMistakes: { subjectId: SubjectId };
  MistakeDetail: { questionId: string };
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
    </Stack.Navigator>
  );
}
