import { router } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BarbellIcon, CheckIcon, DropIcon, ForkKnifeIcon, ClipboardTextIcon, ScalesIcon } from 'phosphor-react-native';
import { WATER_ID } from '../features/habits/lib/habits';
import { addValue } from '../features/habits/repo';
import { MEAL_LABEL } from '../features/nutrition/types';
import { loadToday } from '../features/today/data';
import { beginWorkout } from '../features/workouts/begin';
import { useQuery } from '../shared/hooks/useQuery';
import { formatDate, today } from '../shared/lib/dates';
import { formatNumber } from '../shared/lib/format';
import { colors, radius, space, type ColorName } from '../shared/theme/tokens';
import { closeThen, SheetRoute } from '../shared/ui/BottomSheet/SheetRoute';
import { Text } from '../shared/ui/Text';
import { listMeasurements, latestOf } from '../features/progress/repo';
import { listRecipes } from '../features/nutrition/repo';

type IconC = ComponentType<{ size?: number; color?: string }>;

function Tile({ bg, ink, icon: I, title, sub, onPress }: { bg: ColorName; ink: ColorName; icon: IconC; title: string; sub: ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} onPress={onPress} style={({ pressed }) => [styles.tile, { backgroundColor: colors[bg] }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <I size={24} color={colors.ink} />
      <View>
        <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          {title}
        </Text>
        <Text variant="caption" color={ink} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

/** 2.2 Быстро добавить: шторка «Что отметить?» по кнопке «+». */
export default function QuickAdd() {
  const key = today();
  const { data } = useQuery(async () => ({ t: await loadToday(key), m: latestOf(await listMeasurements(), 'weightKg'), r: await listRecipes() }), [key]);
  const t = data?.t;
  const left = t ? Math.round(t.norm.kcal - t.eaten.kcal) : 0;

  return (
    <SheetRoute title="Что отметить?" handle>
      <View style={styles.grid}>
        <Tile
          bg="food"
          ink="foodInk"
          icon={ForkKnifeIcon}
          title="Еда"
          sub={t ? `${MEAL_LABEL[t.meal]}, ${left >= 0 ? `остаток ${formatNumber(left)} ккал` : `перебор ${formatNumber(-left)} ккал`}` : 'Дневник питания'}
          onPress={() => closeThen({ pathname: '/food/search', params: { meal: t?.meal } })}
        />
        <Tile
          bg="waterSoft"
          ink="waterInk"
          icon={DropIcon}
          title="Стакан воды"
          sub={t ? `Выпито ${formatNumber(t.water / 1000, 1)} из ${formatNumber(t.waterGoal / 1000)} л` : '+250 мл'}
          onPress={() => addValue(WATER_ID, 250, key, 4000)}
        />
        <Tile
          bg="trainingSoft"
          ink="trainingInk"
          icon={BarbellIcon}
          title="Тренировка"
          sub={t?.workout?.title ?? 'Свободная тренировка'}
          onPress={() => {
            router.back();
            void beginWorkout(t?.workout?.planDayId ?? 'free');
          }}
        />
        <Tile bg="bodySoft" ink="bodyInk" icon={ScalesIcon} title="Вес и замеры" sub={data?.m ? `Последний ${formatDate(data.m.date)}` : 'Ещё не было'} onPress={() => closeThen('/measure')} />
        <Tile bg="activitySoft" ink="activityInk" icon={CheckIcon} title="Привычки" sub={t ? `Отмечено ${t.habitsDone} из ${t.habitsTotal}` : 'Отметки дня'} onPress={() => closeThen('/habits')} />
        <Tile
          bg="foodSoft"
          ink="foodInk"
          icon={ClipboardTextIcon}
          title="Рецепт"
          sub={data?.r.length ? data.r.slice(0, 2).map((r) => r.name).join(', ') : 'Новый рецепт'}
          onPress={() => closeThen(data?.r.length ? { pathname: '/food/search', params: { tab: 'recipes' } } : '/food/recipe/new')}
        />
      </View>
    </SheetRoute>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  tile: { borderRadius: radius.xl, flexGrow: 1, gap: space.md + 4, width: '48.6%', padding: space.md },
});
