/**
 * navigation/ExamsStack.tsx —— 试卷 Tab 内嵌套的 Stack 导航。
 *
 * 结构：
 *   ExamList (ExamsScreen)
 *     → ExamCreate（新建试卷 / 参数选择）
 *     → ExamDetail（试卷详情 / PDF / 分享）
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { COLORS } from '../theme/colors';
import ExamsScreen from '../screens/ExamsScreen';
import ExamCreateScreen from '../screens/ExamCreateScreen';
import ExamDetailScreen from '../screens/ExamDetailScreen';

export type ExamsStackParamList = {
  ExamList: undefined;
  ExamCreate: undefined;
  ExamDetail: { paperId: string };
};

const Stack = createNativeStackNavigator<ExamsStackParamList>();

export default function ExamsStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.surface },
        headerTintColor: COLORS.text,
        headerTitleStyle: { fontWeight: '600' },
      }}
    >
      <Stack.Screen name="ExamList" component={ExamsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ExamCreate" component={ExamCreateScreen} options={{ title: '新建试卷' }} />
      <Stack.Screen name="ExamDetail" component={ExamDetailScreen} options={{ title: '试卷详情' }} />
    </Stack.Navigator>
  );
}
