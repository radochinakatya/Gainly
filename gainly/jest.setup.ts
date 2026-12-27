// Одинаковые ключи React раньше проходили незамеченными: теперь такой экран валит тест.
const keyErrors: string[] = [];
const originalError = console.error.bind(console);
beforeEach(() => {
  keyErrors.length = 0;
  console.error = (...args: unknown[]) => {
    const text = args.map(String).join(' ');
    if (/same key/i.test(text)) keyErrors.push(text);
    originalError(...args);
  };
});
afterEach(() => {
  console.error = originalError;
  expect(keyErrors).toEqual([]);
});

// Анимации в тестах не нужны: подменяем reanimated минимальной заглушкой.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const animated = (C: unknown) => C;
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: animated },
    View,
    createAnimatedComponent: animated,
    useReducedMotion: () => false,
    useSharedValue: (v: unknown) => {
      const sv = { value: v, get: () => sv.value, set: (n: unknown) => (sv.value = n) };
      return sv;
    },
    useAnimatedProps: (fn: () => object) => fn(),
    useAnimatedStyle: (fn: () => object) => fn(),
    runOnJS: (fn: unknown) => fn,
    withTiming: (v: unknown) => v,
    withSpring: (v: unknown) => v,
    Easing: { out: () => undefined, cubic: undefined },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// Нативные модули Expo в тестах не нужны: подменяем заглушками.
jest.mock('expo-crypto', () => ({ randomUUID: () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, () => ((Math.random() * 16) | 0).toString(16)) }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' }, ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn(), activateKeepAwakeAsync: jest.fn(), deactivateKeepAwake: jest.fn() }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.3.0', nativeBuildVersion: '4' }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly', TIME_INTERVAL: 'timeInterval' },
}));

// Навигация: экраны вызывают router.*, тесты проверяют вызовы и задают параметры через mockParams.
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), dismiss: jest.fn(), canGoBack: jest.fn(() => true) };
  const state = { params: {} as Record<string, string> };
  return {
    router,
    __state: state,
    useLocalSearchParams: () => state.params,
    useSegments: () => [],
    usePathname: () => '/',
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});

jest.mock('react-native-gesture-handler', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['runOnJS', 'activeOffsetX', 'activateAfterLongPress', 'onEnd', 'onStart', 'onUpdate', 'onFinalize']) chain[k] = () => chain;
  return { Gesture: { Pan: () => chain }, GestureDetector: ({ children }: { children: unknown }) => children, GestureHandlerRootView: ({ children }: { children: unknown }) => children };
});

// Смахивание: в тестах «открытие панели» вызывается событием swipeableOpen на обёртке.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children, onSwipeableOpen }: { children: unknown; onSwipeableOpen?: () => void }) => React.createElement(View, { testID: 'swipeable', onSwipeableOpen }, children) };
});

// Камера: доступ выдаётся по нажатию «Разрешить», после чего показывается превью.
jest.mock('expo-camera', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const state = { perm: { granted: false, canAskAgain: true } };
  return {
    __state: state,
    CameraView: (p: Record<string, unknown>) => React.createElement(View, { testID: 'camera-preview', ...p }),
    useCameraPermissions: () => {
      const [perm, set] = React.useState(state.perm);
      return [perm, async () => { const next = { granted: true, canAskAgain: true }; state.perm = next; set(next); return next; }];
    },
  };
});
