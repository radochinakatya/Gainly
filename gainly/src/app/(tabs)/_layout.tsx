import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { BottomNav } from '../../shared/ui/BottomNav';

/** «+» по центру: на «Прогрессе» добавляет замер, везде остальном открывает «Что отметить?». */
export const onAdd = (route: string) => router.push(route === 'progress' ? '/measure' : '/quick-add');

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'shift' }} tabBar={(props) => <BottomNav {...props} onAdd={onAdd} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="food" />
      <Tabs.Screen name="workouts" />
      <Tabs.Screen name="progress" />
    </Tabs>
  );
}
