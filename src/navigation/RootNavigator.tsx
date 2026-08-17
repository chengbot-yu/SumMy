import React from 'react';
import { Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';

import HomeScreen from '../screens/HomeScreen';
import MistakesScreen from '../screens/MistakesScreen';
import UploadScreen from '../screens/UploadScreen';
import ExamsScreen from '../screens/ExamsScreen';
import ProfileScreen from '../screens/ProfileScreen';

export type RootTabParamList = {
  Home: undefined;
  Mistakes: undefined;
  Upload: undefined;
  Exams: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

/** 简单 Emoji tab 图标（Phase 1 占位，避免额外图标依赖）。 */
function TabIcon({ label }: { label: string }) {
  const map: Record<string, string> = {
    '首页': '🏠',
    '错题': '📚',
    '上传': '📷',
    '试卷': '📝',
    '我的': '👤',
  };
  return <Text style={{ fontSize: 18 }}>{map[label] ?? '•'}</Text>;
}

export default function Navigation() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: COLORS.tabActive,
            tabBarInactiveTintColor: COLORS.tabInactive,
            tabBarIcon: ({ focused }) => (
              <TabIcon label={route.name === 'Home' ? '首页'
                : route.name === 'Mistakes' ? '错题'
                : route.name === 'Upload' ? '上传'
                : route.name === 'Exams' ? '试卷'
                : '我的'} />
            ),
          })}
        >
          <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: '首页' }} />
          <Tab.Screen name="Mistakes" component={MistakesScreen} options={{ tabBarLabel: '错题' }} />
          <Tab.Screen name="Upload" component={UploadScreen} options={{ tabBarLabel: '上传' }} />
          <Tab.Screen name="Exams" component={ExamsScreen} options={{ tabBarLabel: '试卷' }} />
          <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: '我的' }} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
