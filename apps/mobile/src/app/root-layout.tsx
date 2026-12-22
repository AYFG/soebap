import './styles/global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/shared/config';
import { queryClient } from '@/shared/db';
import { setupNotifications } from '@/shared/notifications';
import { Screen, Txt, UndoBar } from '@/shared/ui';

import { useAutoFinish } from './model/use-auto-finish';
import { useDailyTasks } from './model/use-daily-tasks';
import { useDatabase } from './model/use-database';
import { useServerUpload } from './model/use-server-upload';
import { useWorkoutNotifications } from './model/use-workout-notifications';

void SplashScreen.preventAutoHideAsync();
setupNotifications().catch((error) => console.warn('알림을 준비하지 못했습니다', error));

export function RootLayout() {
  const { ready, error } = useDatabase();
  useEffect(() => {
    if (ready || error) void SplashScreen.hideAsync();
  }, [ready, error]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <QueryClientProvider client={queryClient}>
          {error ? (
            <Screen>
              <Txt className="p-6">기록을 열지 못했습니다. {error.message}</Txt>
            </Screen>
          ) : ready ? (
            <Navigation />
          ) : null}
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Navigation() {
  const reducedMotion = useReducedMotion();
  useWorkoutNotifications();
  useAutoFinish();
  useDailyTasks();
  useServerUpload();
  return (
    <View style={{ flex: 1 }}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: reducedMotion ? 'none' : 'fade',
        }}
      />
      <UndoBar />
    </View>
  );
}
