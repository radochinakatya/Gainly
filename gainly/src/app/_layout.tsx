import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { router, Stack, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { syncSteps } from '../features/steps/steps';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { restoreAutoBackupIfNeeded, saveAutoBackup } from '../features/data/backup';
import { warmProducts } from '../features/nutrition/repo';
import { hydrateOnboarding } from '../features/profile/onboarding';
import { getProfile, isProfileValid } from '../features/profile/repo';
import { useSession } from '../features/workouts/session';
import { installSqlite } from '../shared/db/client';
import { getAppSettings } from '../shared/db/meta';
import { ensureCatalog, ensureSeed } from '../shared/db/seed';
import { getStore } from '../shared/db/store';
import { useQuery } from '../shared/hooks/useQuery';
import { configureNotifications, syncReminders } from '../shared/lib/notifications';
import { colors } from '../shared/theme/tokens';
import { Button } from '../shared/ui/Button';
import { Text } from '../shared/ui/Text';
import { ToastHost } from '../shared/ui/Toast/Toast';
import { LaunchNotes } from '../features/update/LaunchNotes';

SplashScreen.preventAutoHideAsync().catch(() => {});
installSqlite();

const BOOTSTRAP_MS = 12_000;

/** В release нет красного экрана: ошибка отрисовки иначе выглядит как мгновенное закрытие. */
class RootErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View
        style={{
          backgroundColor: colors.bg,
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <Text variant="h2">Не удалось открыть экран</Text>
        <Text color="muted" style={{ textAlign: 'center' }}>
          {this.state.error.message}
        </Text>
      </View>
    );
  }
}

/** Открывает БД, кладёт справочники, поднимает незавершённую тренировку и напоминания. */
function useBootstrap() {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const timeout = setTimeout(() => {
      if (!alive) return;
      console.warn('bootstrap timeout');
      setReady(true);
    }, BOOTSTRAP_MS);
    (async () => {
      try {
        await getStore();
        await ensureSeed();
        await restoreAutoBackupIfNeeded();
        await hydrateOnboarding();
        void saveAutoBackup();
        void ensureCatalog().then(warmProducts);
        await useSession.getState().load();
        configureNotifications();
        void getAppSettings().then(syncReminders);
        void syncSteps();
        if (alive) setBootError(undefined);
      } catch (e) {
        console.warn('bootstrap', e);
        if (alive) setBootError(e instanceof Error ? e.message : 'Не получилось открыть данные');
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
      clearTimeout(timeout);
    };
  }, [attempt]);
  return { ready, bootError, retry: () => { setReady(false); setAttempt((n) => n + 1); } };
}

/** Нажатие на напоминание «Как с сытостью?» открывает шторку для нужного приёма пищи. */
/** Шаги из Samsung Health подтягиваются каждый раз, когда приложение возвращается на экран. */
function useStepsSync() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void syncSteps();
      if (s === 'background' || s === 'inactive') void saveAutoBackup();
    });
    return () => sub.remove();
  }, []);
}

function useNotificationTaps() {
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const d = r.notification.request.content.data as
        { kind?: string; date?: string; meal?: string } | undefined;
      if (d?.kind === 'feeling')
        router.push({ pathname: '/food/feeling', params: { date: d.date, meal: d.meal } });
    });
    return () => sub.remove();
  }, []);
}

/** Пока профиля нет, всё ведёт в онбординг. */
function OnboardingGate() {
  const segments = useSegments();
  const { data: profile, loading } = useQuery(getProfile);
  const inOnboarding = segments[0] === 'onboarding';
  useEffect(() => {
    if (loading || profile === undefined || isProfileValid(profile) || inOnboarding) return;
    const id = requestAnimationFrame(() => router.replace('/onboarding/about'));
    return () => cancelAnimationFrame(id);
  }, [loading, profile, inOnboarding]);
  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });
  const { ready, bootError, retry } = useBootstrap();
  useNotificationTaps();
  useStepsSync();
  const loaded = (fontsLoaded || fontError != null) && ready;
  useEffect(() => {
    if (fontError) console.warn('fonts', fontError);
  }, [fontError]);
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);
  if (!loaded) return null;
  if (bootError) {
    return (
      <View style={{ backgroundColor: colors.bg, flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
        <Text variant="h2">Не удалось открыть данные</Text>
        <Text color="muted" style={{ textAlign: 'center' }}>
          {bootError}
        </Text>
        <Button label="Повторить" onPress={retry} />
      </View>
    );
  }

  const modal = {
    presentation: 'transparentModal',
    animation: 'fade',
    contentStyle: { backgroundColor: 'transparent' },
  } as const;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <RootErrorBoundary>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="quick-add" options={modal} />
            <Stack.Screen name="food/entry/[id]" options={modal} />
            <Stack.Screen name="food/feeling" options={modal} />
            <Stack.Screen name="workouts/done" options={{ gestureEnabled: false }} />
          </Stack>
          <OnboardingGate />
          <LaunchNotes />
          <ToastHost />
        </SafeAreaProvider>
      </RootErrorBoundary>
    </GestureHandlerRootView>
  );
}
