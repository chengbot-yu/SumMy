import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlassTabBar } from '../components/GlassTabBar';

import HomeScreen from '../screens/HomeScreen';
import MistakeStack from './MistakeStack';
import UploadScreen from '../screens/UploadScreen';
import ExamsStack from './ExamsStack';
import ProfileScreen from '../screens/ProfileScreen';

export type RootTabParamList = {
  Home: undefined;
  Mistakes: undefined;
  Upload: undefined;
  Exams: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

export default function Navigation() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Tab.Navigator
          tabBar={(props: BottomTabBarProps) => <GlassTabBar {...props} />}
          screenOptions={{
            headerShown: false,
            animation: 'fade',
          }}
        >
          <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: '首页' }} />
          <Tab.Screen name="Mistakes" component={MistakeStack} options={{ tabBarLabel: '错题' }} />
          <Tab.Screen name="Upload" component={UploadScreen} options={{ tabBarLabel: '上传' }} />
          <Tab.Screen name="Exams" component={ExamsStack} options={{ tabBarLabel: '试卷' }} />
          <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: '我的' }} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
