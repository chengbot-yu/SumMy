import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GlassTabBar } from '../components/GlassTabBar';

import HomeScreen from '../screens/HomeScreen';
import SearchScreen from '../screens/SearchScreen';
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

export type RootStackParamList = {
  MainTabs: undefined;
  Search: { keyword: string };
};

const Tab = createBottomTabNavigator<RootTabParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();

function MainTabs() {
  return (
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
  );
}

export default function Navigation() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <RootStack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
          <RootStack.Screen name="MainTabs" component={MainTabs} />
          <RootStack.Screen
            name="Search"
            component={SearchScreen}
            options={{ headerShown: true, title: '搜索' }}
          />
        </RootStack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
