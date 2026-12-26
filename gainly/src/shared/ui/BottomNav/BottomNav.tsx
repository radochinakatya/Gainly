import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { useAnimatedStyle, useReducedMotion, withSpring } from 'react-native-reanimated';
import { BarbellIcon, ChartBarIcon, ForkKnifeIcon, HouseIcon, PlusIcon, type Icon } from 'phosphor-react-native';
import { colors, radius, space } from '../../theme/tokens';
import { Text } from '../Text';

const ICONS: Record<string, { icon: Icon; label: string }> = {
  index: { icon: HouseIcon, label: 'Сегодня' },
  food: { icon: ForkKnifeIcon, label: 'Питание' },
  workouts: { icon: BarbellIcon, label: 'Зал' },
  progress: { icon: ChartBarIcon, label: 'Прогресс' },
};

function NavItem({ routeKey, active, onPress }: { routeKey: string; active: boolean; onPress: () => void }) {
  const { icon: IconC, label } = ICONS[routeKey];
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({ transform: [{ scale: reduced ? 1 : withSpring(active ? 1.12 : 1) }] }));
  const color = active ? colors.accent : colors.navInk;
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }} style={styles.item}>
      <Animated.View style={style}>
        <IconC size={22} color={color} weight={active ? 'fill' : 'regular'} />
      </Animated.View>
      <Text variant={active ? 'captionStrong' : 'caption'} style={{ fontFamily: active ? 'Manrope_600SemiBold' : 'Manrope_500Medium', color }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Тёмная нижняя навигация: две вкладки, розовая кнопка «+» по центру, ещё две вкладки. */
export function BottomNav({ state, navigateToTab, insets, onAdd }: BottomTabBarProps & { onAdd: (activeRoute: string) => void }) {
  const items = state.routes.map((route, i) => (
    <NavItem key={route.key} routeKey={route.name} active={state.index === i} onPress={() => state.index !== i && navigateToTab(route.key)} />
  ));
  const activeName = state.routes[state.index]?.name ?? 'index';
  return (
    <View pointerEvents="box-none" collapsable={false} style={[styles.wrap, { bottom: Math.max(insets.bottom, space.sm) }]}>
      <View style={styles.bar} accessibilityRole="tablist" accessibilityLabel="Основное меню">
        {items.slice(0, 2)}
        <View style={styles.item} />
        {items.slice(2)}
      </View>
      <Pressable onPress={() => onAdd(activeName)} accessibilityRole="button" accessibilityLabel="Добавить" style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.94 }] }]}>
        <PlusIcon size={28} color={colors.ink} weight="bold" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { elevation: 12, position: 'absolute', left: space.md, right: space.md, zIndex: 4, alignItems: 'center', paddingTop: 32 },
  bar: { backgroundColor: colors.nav, borderRadius: radius.xl, flexDirection: 'row', alignSelf: 'stretch', height: 64 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 44 },
  fab: { backgroundColor: colors.accent, borderRadius: radius.full, borderWidth: 4, borderColor: colors.bg, position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center', width: 64, height: 64 },
});
