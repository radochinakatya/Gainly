import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { SessionBar } from '../../features/workouts/components/SessionBar';
import { BottomNav } from '../../shared/ui/BottomNav';

/** «+» по центру: на «Прогрессе» добавляет замер, везде остальном открывает «Что отметить?». */
export const onAdd = (route: string) => router.push(route === 'progress' ? '/measure' : '/quick-add');

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'shift' }}
      tabBar={(props) => (
        <View pointerEvents="box-none">
          <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(props.insets.bottom, 8) + 72 }}>
            <SessionBar />
          </View>
          <BottomNav {...props} onAdd={onAdd} />
        </View>
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="food" />
      <Tabs.Screen name="workouts" />
      <Tabs.Screen name="progress" />
    </Tabs>
  );
}
