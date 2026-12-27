import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { dayShareText } from '../../features/share/shareText';
import { ArrowCounterClockwiseIcon, ClipboardTextIcon, MagnifyingGlassIcon, SparkleIcon } from 'phosphor-react-native';
import { WATER_ID } from '../../features/habits/lib/habits';
import { addValue } from '../../features/habits/repo';
import { DayStrip } from '../../features/nutrition/components/DayStrip';
import { DaySummary } from '../../features/nutrition/components/DaySummary';
import { MealSection } from '../../features/nutrition/components/MealSection';
import { hideDishSuggestion, loadDiary } from '../../features/nutrition/diary';
import { draftFromSuggestion, useDishDraft } from '../../features/nutrition/picker';
import { addEntry, copyDay, copyMeal, deleteEntry, updateEntry } from '../../features/nutrition/repo';
import { MEAL_GEN, MEAL_LABEL, MEAL_LOWER, MEALS, type FoodItem } from '../../features/nutrition/types';
import { useQuery } from '../../shared/hooks/useQuery';
import { addDays, today } from '../../shared/lib/dates';
import { formatNumber, plural } from '../../shared/lib/format';
import type { DishItem, FoodEntry, Meal } from '../../shared/db/types';
import { colors, radius, space } from '../../shared/theme/tokens';
import { RoundButton } from '../../shared/ui/controls/controls';
import { QueryError, ScreenSkeleton } from '../../shared/ui/Blocks/blocks';
import { Screen } from '../../shared/ui/Screen';
import { Text } from '../../shared/ui/Text';
import { useToast } from '../../shared/ui/Toast/Toast';

/** 3.1 Питание: дневник дня. */
export default function Food() {
  const [date, setDate] = useState(today());
  const { data: diary, error, reload } = useQuery(() => loadDiary(date), [date]);
  const [open, setOpen] = useState<Record<Meal, boolean>>({ breakfast: true, lunch: true, snack: true, dinner: true });
  const [more, setMore] = useState(false);
  const toast = useToast((s) => s.show);
  if (error && !diary) return <QueryError message={error} onRetry={reload} />;
  if (!diary) return <ScreenSkeleton blocks={[48, 64, 260, 40, 120, 120]} />;

  const isToday = date === today();
  const yesterday = addDays(date, -1);
  const left = Math.round(diary.norm.kcal - diary.eaten.kcal);
  const missingProtein = Math.round(diary.norm.protein - diary.eaten.protein);
  const hintText = missingProtein > 0 && left > 0 ? `Добери ${missingProtein} г белка${diary.hint ? `: ${diary.hint.text.split(': ')[1]}` : ` за ${MEAL_LOWER[diary.suggestMeal]}, на это осталось ${formatNumber(left)} ккал`}` : undefined;
  const sameAsYesterday = isToday && diary.yesterdayMeals.includes(diary.suggestMeal) && !diary.meals.find((m) => m.meal === diary.suggestMeal)?.entries.length;

  const itemsOf = (meal: Meal): DishItem[] =>
    diary.meals
      .find((m) => m.meal === meal)!
      .entries.map((e) => ({ kind: e.kind, refId: e.refId, name: e.name, unit: e.unit, per100: e.per100, grams: e.grams }));

  /** Удаление смахиванием: записи возвращаются кнопкой «Вернуть». */
  const removeEntry = async (e: FoodEntry) => {
    await deleteEntry(e.id);
    toast({ message: `Удалено из ${MEAL_GEN[e.meal]}: ${e.name}`, action: { label: 'Вернуть', run: () => void updateEntry(e) } });
  };
  const removeMeal = async (b: { meal: Meal; entries: FoodEntry[] }) => {
    const list = b.entries;
    for (const e of list) await deleteEntry(e.id);
    toast({
      message: `${MEAL_LABEL[b.meal]} удалён`,
      sub: `${list.length} ${plural(list.length, ['запись', 'записи', 'записей'])}`,
      action: { label: 'Вернуть', run: () => void Promise.all(list.map(updateEntry)) },
    });
  };

  const addSuggestion = async (item: FoodItem, meal: Meal) => {
    await addEntry(item, item.defaultGrams, date, meal);
    toast({ message: `${item.name} добавлено в ${MEAL_LOWER[meal]}`, tone: 'ink' });
  };

  const chips: { label: string; icon?: typeof SparkleIcon; onPress: () => void }[] = [
    ...(sameAsYesterday
      ? [
          {
            label: `${MEAL_LABEL[diary.suggestMeal]} как вчера`,
            icon: ArrowCounterClockwiseIcon,
            onPress: async () => {
              const n = await copyMeal(yesterday, date, diary.suggestMeal);
              toast({ message: `Добавлено ${n} ${plural(n, ['запись', 'записи', 'записей'])} из вчерашнего дня` });
            },
          },
        ]
      : []),
    ...(more
      ? [
          { label: 'Мои блюда', onPress: () => router.push({ pathname: '/food/search', params: { tab: 'mine', date } }) },
          { label: 'Новый рецепт', onPress: () => router.push('/food/recipe/new') },
          { label: 'Свой продукт', onPress: () => router.push('/food/product/new') },
        ]
      : [{ label: 'Ещё', onPress: () => setMore(true) }]),
  ];

  return (
    <Screen contentContainerStyle={{ gap: space.md }}>
      <View style={styles.header}>
        <Text variant="h1" accessibilityRole="header">
          Питание
        </Text>
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          <RoundButton icon={MagnifyingGlassIcon} label="Поиск продуктов" iconSize={22} onPress={() => router.push({ pathname: '/food/search', params: { date, meal: diary.suggestMeal } })} />
          <RoundButton icon={ClipboardTextIcon} label="Мои рецепты" iconSize={22} onPress={() => router.push({ pathname: '/food/search', params: { tab: 'recipes', date } })} />
        </View>
      </View>

      <DayStrip selected={date} onSelect={setDate} marked={diary.markedDays} />
      <DaySummary diary={diary} hintText={hintText} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }} style={{ flexGrow: 0 }}>
        {chips.map((c) => (
          <Pressable key={c.label} accessibilityRole="button" onPress={c.onPress} style={styles.chip}>
            {c.icon ? <c.icon size={16} color={colors.ink} /> : null}
            <Text variant="bodySStrong">{c.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {isToday && diary.dishSuggestion ? (
        <View style={styles.dish} accessibilityLabel="Подсказка: сохранить блюдо">
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
            <View style={styles.dishIcon}>
              <SparkleIcon size={22} color={colors.ink} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                Сохранить как блюдо?
              </Text>
              <Text variant="bodyS" color="accentInk">
                {diary.dishSuggestion.items.map((i) => `${i.name.toLowerCase()} ${Math.round(i.grams)} г`).join(' и ')}: твой {MEAL_LOWER[diary.dishSuggestion.meal]} уже {diary.dishSuggestion.days} раза за неделю. Дальше добавишь одним касанием.
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: space.xs }}>
            <Pressable accessibilityRole="button" onPress={hideDishSuggestion} style={[styles.dishBtn, { backgroundColor: colors.surface }]}>
              <Text variant="bodySStrong">Не сейчас</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                useDishDraft.getState().set(draftFromSuggestion(diary.dishSuggestion!));
                router.push('/food/dish/new');
              }}
              style={[styles.dishBtn, { backgroundColor: colors.ink }]}
            >
              <Text variant="bodySStrong" color="surface">
                Сохранить
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={{ gap: space.xs }}>
        {MEALS.map((meal) => {
          const block = diary.meals.find((m) => m.meal === meal)!;
          const showSuggest = isToday && meal === diary.suggestMeal && block.entries.length === 0;
          return (
            <MealSection
              key={meal}
              block={block}
              date={date}
              open={open[meal]}
              onToggle={() => setOpen((o) => ({ ...o, [meal]: !o[meal] }))}
              suggestions={showSuggest ? { title: diary.suggestionsForProtein ? 'Подойдёт под остаток:' : 'Недавние продукты:', items: diary.suggestions } : undefined}
              onAddSuggestion={(it) => addSuggestion(it, meal)}
              onDeleteEntry={removeEntry}
              onDeleteMeal={removeMeal}
              onToDish={() => {
                useDishDraft.getState().set({ name: '', meal, items: itemsOf(meal) });
                router.push('/food/dish/new');
              }}
            />
          );
        })}
      </View>

      <View style={styles.water}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text variant="bodySStrong" color="waterInk">
              Вода
            </Text>
            <Text variant="h2">
              {formatNumber(diary.water / 1000, diary.water % 100 ? 2 : 1).replace(/,00$/, '')} л{' '}
              <Text variant="bodyS" color="waterInk" style={{ fontFamily: 'Manrope_500Medium' }}>
                из {formatNumber(diary.waterGoal / 1000, diary.waterGoal % 1000 ? 1 : 0)} л
              </Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: space.xs }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Убрать 250 мл воды" disabled={diary.water <= 0} onPress={() => addValue(WATER_ID, -250, date)} style={[styles.waterBtn, { opacity: diary.water <= 0 ? 0.4 : 1, paddingHorizontal: space.sm }]}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                −
              </Text>
            </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Добавить 250 мл воды" onPress={() => addValue(WATER_ID, 250, date, 4000)} style={styles.waterBtn}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              + 250 мл
            </Text>
          </Pressable>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: space.xxs }}>
          {Array.from({ length: 8 }, (_, i) => (
            <View key={i} style={{ backgroundColor: i < Math.floor(diary.water / 250) ? colors.water : colors.surface, borderRadius: radius.full, flex: 1, height: 8 }} />
          ))}
        </View>
      </View>

      {diary.yesterdayMeals.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            const n = await copyDay(yesterday, date);
            toast({ message: `Скопировано ${n} ${plural(n, ['запись', 'записи', 'записей'])} со вчерашнего дня` });
          }}
          style={styles.copy}
        >
          <Text variant="bodySStrong" color="muted">
            Скопировать день
          </Text>
        </Pressable>
      ) : null}

      {diary.eaten.kcal > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => void Share.share({ message: dayShareText(date, diary.eaten, diary.norm) })} style={styles.copy}>
          <Text variant="bodySStrong" color="muted">
            Поделиться итогом дня
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { backgroundColor: colors.surface, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', gap: space.xxs, height: 40, paddingHorizontal: space.sm },
  dish: { backgroundColor: colors.accentSoft, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  dishIcon: { backgroundColor: colors.surface, borderRadius: 14, alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  dishBtn: { borderRadius: 14, flex: 1, alignItems: 'center', justifyContent: 'center', height: 44 },
  water: { backgroundColor: colors.waterSoft, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  waterBtn: { backgroundColor: colors.surface, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', height: 40, paddingHorizontal: space.md },
  copy: { alignSelf: 'center', justifyContent: 'center', minHeight: 44, padding: space.xs },
});
