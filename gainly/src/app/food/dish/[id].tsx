import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { StarIcon } from 'phosphor-react-native';
import { ItemsEditor } from '../../../features/nutrition/components/ItemsEditor';
import { isPinned, pinIds, togglePin } from '../../../features/nutrition/pins';
import { pickFood, useDishDraft } from '../../../features/nutrition/picker';
import { addDish, deleteDish, getDish, saveDish } from '../../../features/nutrition/repo';
import { scheduleFeelingPrompt } from '../../../features/nutrition/feeling';
import { MEAL_LABEL, MEAL_LOWER, MEALS, mealByHour } from '../../../features/nutrition/types';
import { today } from '../../../shared/lib/dates';
import { useQuery } from '../../../shared/hooks/useQuery';
import { uid } from '../../../shared/lib/id';
import { plural } from '../../../shared/lib/format';
import { scale, sum } from '../../../shared/lib/macros';
import type { DishItem, Meal } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { MacroNumbers } from '../../../shared/ui/Blocks/blocks';
import { RoundButton, SegmentedLight, Switch } from '../../../shared/ui/controls/controls';
import { TextField } from '../../../shared/ui/fields/TextField';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';
import { useToast } from '../../../shared/ui/Toast/Toast';

/**
 * 3.8 Моё блюдо: новое (`id` = «new»), правка или добавление с уточнением граммов (`add=1`).
 * Блюдо попадает в дневник отдельными строками по продуктам.
 */
export default function DishScreen() {
  const p = useLocalSearchParams<{ id?: string; meal?: Meal; date?: string; add?: string }>();
  const isNew = !p.id || p.id === 'new';
  const adding = p.add === '1';
  const date = p.date ?? today();
  // Заготовка из дневника («В блюдо» / «Сохранить как блюдо?») читается один раз при открытии экрана.
  const [draft] = useState(() => (isNew ? useDishDraft.getState().draft : null));
  useEffect(() => {
    if (isNew) useDishDraft.getState().set(null);
  }, [isNew]);
  const { data: dish } = useQuery(async () => (isNew ? undefined : getDish(p.id!)), [p.id]);
  const { data: pins } = useQuery(pinIds);

  // Загруженное блюдо показываем сразу, а правки пользователя хранятся поверх.
  const [nameOv, setName] = useState<string | undefined>();
  const [mealOv, setMeal] = useState<Meal | undefined>();
  const [askOv, setAsk] = useState<boolean | undefined>();
  const [itemsOv, setItems] = useState<DishItem[] | undefined>();
  const [touched, setTouched] = useState(false);
  const toast = useToast((s) => s.show);
  const fallbackMeal = p.meal && MEALS.includes(p.meal) ? p.meal : mealByHour(new Date().getHours());
  const name = nameOv ?? draft?.name ?? dish?.name ?? '';
  const meal: Meal = mealOv ?? draft?.meal ?? (adding && p.meal ? fallbackMeal : dish?.meal) ?? fallbackMeal;
  const ask = askOv ?? dish?.askGrams ?? false;
  const items: DishItem[] = itemsOv ?? draft?.items ?? dish?.items ?? [];
  const note = draft?.note;
  const editItems = (fn: (l: DishItem[]) => DishItem[]) => setItems(fn(items));

  const total = sum(items.map((i) => scale(i.per100, i.grams)));
  const n = items.length;
  const nameError = touched && !name.trim() ? 'Назови блюдо' : undefined;

  const add = () => pickFood((it) => editItems((l) => [...l, { kind: it.kind, refId: it.refId, name: it.name, unit: it.unit, per100: it.per100, grams: it.kind === 'recipe' ? it.defaultGrams : 100 }]));

  const save = async () => {
    setTouched(true);
    if (!name.trim() || !n) return;
    await saveDish({ id: dish?.id ?? uid(), name: name.trim(), meal, askGrams: ask, items });
    toast({ message: 'Блюдо сохранено', sub: 'Теперь оно в «Моё»', tone: 'success' });
    router.back();
  };

  const addToDiary = async () => {
    if (!dish) return;
    await addDish({ ...dish, items }, date, meal);
    void scheduleFeelingPrompt(date, meal);
    toast({ message: `Блюдо «${dish.name}» добавлено`, tone: 'success', sub: `В ${MEAL_LOWER[meal]}`, action: { label: 'К дневнику', run: () => router.dismissTo('/food') } });
    router.back();
  };

  const remove = () =>
    Alert.alert('Удалить блюдо?', 'Прошлые записи в дневнике останутся как были.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          await deleteDish(dish!.id);
          router.back();
        },
      },
    ]);

  return (
    <Page
      header={
        <Header
          title={adding ? 'Добавить блюдо' : isNew ? 'Новое блюдо' : 'Моё блюдо'}
          right={dish ? <RoundButton icon={StarIcon} label={isPinned(pins ?? [], 'dish', dish.id) ? 'Открепить блюдо' : 'Закрепить блюдо'} color={isPinned(pins ?? [], 'dish', dish.id) ? '#E0A100' : colors.ink} onPress={() => togglePin('dish', dish.id)} /> : undefined}
        />
      }
      bottom={adding ? <Button label={`Добавить в ${MEAL_LOWER[meal]}, ${Math.round(total.kcal)} ккал`} size="lg" fullWidth onPress={addToDiary} /> : <Button label="Сохранить блюдо" size="lg" fullWidth onPress={save} />}
    >
      {note ? (
        <View style={styles.note} accessibilityLabel="Откуда блюдо">
          <Text variant="bodyS" color="accentInk">
            {note}
          </Text>
        </View>
      ) : null}

      {adding ? (
        <Text variant="h2" style={{ paddingHorizontal: space.xxs }}>
          {name}
        </Text>
      ) : (
        <TextField label="Название" value={name} onChangeText={setName} placeholder="Например, мой завтрак" error={nameError} />
      )}

      <ItemsEditor
        title="Состав"
        total={`${n} ${plural(n, ['продукт', 'продукта', 'продуктов'])}`}
        items={items.map((i, k) => ({ key: `${i.refId}-${k}`, name: i.name, grams: i.grams, unit: i.unit, per100: i.per100 }))}
        onChange={(g) => editItems((l) => l.map((x, i) => ({ ...x, grams: g[i] })))}
        onRemove={(i) => editItems((l) => l.filter((_, j) => j !== i))}
        addLabel="+ Продукт"
        onAdd={add}
        onSearch={add}
        empty="Добавь продукты в блюдо"
      />

      {adding ? null : (
        <>
          <View style={{ gap: space.xs }}>
            <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold', paddingHorizontal: space.xxs }}>
              Обычно ем на
            </Text>
            <SegmentedLight label="Приём пищи" value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} />
            <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
              Блюдо будет первым в подсказках этого приёма пищи
            </Text>
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                Уточнять граммы при добавлении
              </Text>
              <Text variant="caption" color="muted">
                {ask ? 'Перед добавлением откроется состав с граммами' : 'Выключено: добавляется сразу, как сохранено'}
              </Text>
            </View>
            <Switch value={ask} onChange={setAsk} label="Уточнять граммы при добавлении" />
          </View>
        </>
      )}

      <View style={styles.total} accessibilityLabel="Итог блюда">
        <MacroNumbers n={total} size="md" />
      </View>

      {adding ? null : (
        <Text variant="caption" color="muted" style={{ paddingHorizontal: space.xxs }}>
          Блюдо добавляется одним касанием, продукты попадают в дневник отдельными строками, и любую можно поправить. Блюдо можно изменить или удалить в любой момент: прошлые записи останутся как были.
        </Text>
      )}
      {dish && !adding ? <Button label="Удалить блюдо" variant="danger" onPress={remove} style={{ alignSelf: 'center' }} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  note: { backgroundColor: colors.accentSoft, borderRadius: radius.lg, paddingVertical: space.sm, paddingHorizontal: space.md },
  switchRow: { backgroundColor: colors.surface, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, paddingHorizontal: space.md },
  total: { backgroundColor: colors.food, borderRadius: radius.xl, paddingVertical: space.sm, paddingHorizontal: space.md },
});
