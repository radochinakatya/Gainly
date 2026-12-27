import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MacroEditor } from '../../../features/nutrition/components/MacroEditor';
import { per100From, sameMacros } from '../../../features/nutrition/lib/macroEdit';
import { GramsInput, PortionChips } from '../../../features/nutrition/components/PortionChips';
import { getEntry, getProduct, getRecipe, updateEntry } from '../../../features/nutrition/repo';
import { MEAL_LABEL, MEAL_LOWER, MEALS } from '../../../features/nutrition/types';
import { useQuery } from '../../../shared/hooks/useQuery';
import { addDays, relativeDay, today , timeOf } from '../../../shared/lib/dates';
import { formatNum } from '../../../shared/lib/format';
import { scale } from '../../../shared/lib/macros';
import type { Meal, Nutrients } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { SheetRoute } from '../../../shared/ui/BottomSheet/SheetRoute';
import { Button } from '../../../shared/ui/Button';
import { MacroNumbers } from '../../../shared/ui/Blocks/blocks';
import { Chip, SegmentedLight } from '../../../shared/ui/controls/controls';
import { Text } from '../../../shared/ui/Text';

/** 3.6 Изменить запись: граммы, приём пищи, день, удаление с возможностью вернуть. */
export default function EntryEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: entry } = useQuery(() => getEntry(id), [id]);
  const { data: source, loading: sourceLoading } = useQuery(async () => {
    if (!entry) return undefined;
    return (entry.kind === 'recipe' ? getRecipe(entry.refId) : getProduct(entry.refId)) ?? null;
  }, [entry?.id, entry?.kind, entry?.refId]);
  const [gramsOv, setGrams] = useState<number | undefined>();
  const [mealOv, setMeal] = useState<Meal | undefined>();
  const [dateOv, setDate] = useState<string | undefined>();
  const grams = gramsOv ?? entry?.grams ?? 0;
  const meal = mealOv ?? entry?.meal ?? 'breakfast';
  const date = dateOv ?? entry?.date ?? today();
  const [days, setDays] = useState(false);
  const [per100Ov, setPer100] = useState<Nutrients | undefined>();
  const [editMacros, setEditMacros] = useState(false);

  if (!entry || !grams) return <SheetRoute handle>{null}</SheetRoute>;
  const unit = entry.unit === 'ml' ? 'мл' : 'г';
  const per100 = per100Ov ?? entry.per100;
  const n = scale(per100, grams);

  const changes = [
    grams !== entry.grams ? `${formatNum(entry.grams)} → ${formatNum(grams)} ${unit}` : '',
    meal !== entry.meal ? `${MEAL_LOWER[entry.meal]} → ${MEAL_LOWER[meal]}` : '',
    date !== entry.date ? `перенос на ${relativeDay(date).toLowerCase()}` : '',
    !sameMacros(per100, entry.per100) ? 'КБЖУ' : '',
  ].filter(Boolean);

  const save = async () => {
    await updateEntry({ ...entry, grams, meal, date, per100 });
    router.back();
  };
  const lastDays = Array.from({ length: 7 }, (_, i) => addDays(today(), -i));

  return (
    <SheetRoute handle gap={space.md}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text variant="h2" numberOfLines={2}>
            {entry.name}
          </Text>
          <Text variant="caption" color="muted">
            на 100 {unit}: {Math.round(entry.per100.kcal)} ккал, Б {formatNum(entry.per100.protein)} Ж {formatNum(entry.per100.fat)} У {formatNum(entry.per100.carbs)}
          </Text>
          {!sourceLoading && source == null && entry ? (
            <Text variant="caption" color="muted">
              Этого продукта больше нет в базе, запись сохранена как была
            </Text>
          ) : null}
        </View>
        <Button label="Заменить" variant="secondary" size="sm" onPress={() => router.replace({ pathname: '/food/search', params: { meal, date, replace: entry.id } })} />
      </View>

      <View style={styles.box}>
        <GramsInput grams={grams} onChange={setGrams} unit={unit} size="md" />
        <PortionChips grams={grams} onChange={setGrams} unit={unit} height={36} />
        <View style={styles.yellow}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.xxs }}>
            <Text variant="captionStrong" color="foodInk">
              {sameMacros(per100, entry.per100) ? 'КБЖУ порции' : 'КБЖУ изменены вручную'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: editMacros }} onPress={() => setEditMacros((v) => !v)} hitSlop={8}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {editMacros ? 'Готово' : 'Изменить'}
              </Text>
            </Pressable>
          </View>
          {editMacros ? <MacroEditor value={n} onChange={(next) => setPer100(per100From(next, grams))} /> : <MacroNumbers n={n} size="sm" />}
        </View>
      </View>

      <View style={{ gap: space.xs }}>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', paddingHorizontal: space.xxs }}>
          Приём пищи
        </Text>
        <SegmentedLight label="Приём пищи" value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} />
      </View>

      <Pressable accessibilityRole="button" onPress={() => setDays((v) => !v)} style={styles.day}>
        <View>
          <Text variant="caption" color="muted">
            День
          </Text>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {relativeDay(date)}
          </Text>
        </View>
        <Text variant="bodySStrong" color="muted">
          Перенести
        </Text>
      </Pressable>
      {days ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
          {lastDays.map((d) => (
            <Chip
              key={d}
              label={d === today() ? 'Сегодня' : d === addDays(today(), -1) ? 'Вчера' : relativeDay(d).split(',')[0].slice(0, 3)}
              selected={d === date}
              onPress={() => {
                setDate(d);
                setDays(false);
              }}
              height={36}
            />
          ))}
        </View>
      ) : null}

      <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
        {changes.length ? `Изменится: ${changes.join(', ')}. Итоги дня пересчитаются сразу.` : `Добавлено в ${timeOf(entry.createdAt)}. Поменяй граммы, приём пищи или день.`}
      </Text>

      <Button label="Сохранить" size="lg" fullWidth onPress={save} style={{ borderRadius: 20, height: 56 }} />
    </SheetRoute>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  box: { backgroundColor: colors.surface, borderRadius: radius.lg, gap: space.sm, padding: space.sm },
  yellow: { backgroundColor: colors.foodSoft, borderRadius: 14, padding: space.xs },
  day: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm, paddingHorizontal: space.md },
});
