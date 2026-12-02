import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { ItemsEditor } from '../../../features/nutrition/components/ItemsEditor';
import { pickFood } from '../../../features/nutrition/picker';
import { addEntry, deleteRecipe, getRecipe, recipeItem, saveRecipe } from '../../../features/nutrition/repo';
import { mealByHour, MEAL_LOWER } from '../../../features/nutrition/types';
import { uid } from '../../../shared/lib/id';
import { formatNumber } from '../../../shared/lib/format';
import { rawTotal, rawWeight, recipePer100, scale } from '../../../shared/lib/macros';
import { today } from '../../../shared/lib/dates';
import type { Recipe, RecipeIngredient } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { MacroNumbers, Note } from '../../../shared/ui/Blocks/blocks';
import { NumberInline } from '../../../shared/ui/fields/NumberInline';
import { Segmented, StepButton } from '../../../shared/ui/controls/controls';
import { TextField } from '../../../shared/ui/fields/TextField';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';
import { useToast } from '../../../shared/ui/Toast/Toast';

/** 3.7 Рецепт: создать и изменить. */
export default function RecipeEdit() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const isEdit = !!edit;
  const [name, setName] = useState('');
  const [items, setItems] = useState<RecipeIngredient[]>([]);
  const [weighed, setWeighed] = useState(true);
  const [cookedInput, setCookedInput] = useState<number | null>(null);
  const [portions, setPortions] = useState(3);
  const [prev, setPrev] = useState<Recipe | undefined>();
  const [touched, setTouched] = useState(false);
  const toast = useToast((s) => s.show);

  useEffect(() => {
    if (!edit) return;
    getRecipe(edit).then((r) => {
      if (!r) return;
      setPrev(r);
      setName(r.name);
      setItems(r.ingredients);
      setWeighed(r.weighed);
      setCookedInput(r.cookedWeight);
      setPortions(Math.max(1, Math.round(r.cookedWeight / r.portionGrams)));
    });
  }, [edit]);

  const raw = rawWeight(items);
  const cooked = weighed ? cookedInput ?? Math.max(10, Math.round((raw * 0.9) / 10) * 10) : raw;
  const portionG = Math.max(1, Math.round(cooked / portions));
  const per100 = recipePer100(items, cooked);
  const rawKcal = Math.round(rawTotal(items).kcal);
  const nameError = touched && !name.trim() ? 'Напиши название' : undefined;
  const itemsError = touched && items.length === 0 ? 'Добавь хотя бы один ингредиент' : undefined;

  const add = () =>
    pickFood((it) => setItems((list) => [...list, { productId: it.refId, name: it.name, per100: it.per100, grams: it.kind === 'recipe' ? it.defaultGrams : 100 }]));

  const build = (): Recipe => ({
    id: prev?.id ?? uid(),
    name: name.trim(),
    ingredients: items,
    cookedWeight: cooked,
    portionGrams: portionG,
    weighed,
    cooked: prev?.cooked ?? 0,
  });

  const save = async (then: 'view' | 'meal') => {
    setTouched(true);
    if (!name.trim() || items.length === 0) return;
    const recipe = build();
    await saveRecipe(recipe);
    if (then === 'meal') {
      const meal = mealByHour(new Date().getHours());
      await addEntry(recipeItem(recipe), recipe.portionGrams, today(), meal);
      toast({ message: `Порция добавлена в ${MEAL_LOWER[meal]}`, tone: 'success', sub: recipe.name });
      router.dismissTo('/food');
    } else if (isEdit) router.back();
    else router.replace({ pathname: '/food/recipe/[id]', params: { id: recipe.id } });
  };

  const remove = () =>
    Alert.alert('Удалить рецепт?', 'Прошлые записи в дневнике останутся как были.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          await deleteRecipe(prev!.id);
          router.dismissTo('/food');
        },
      },
    ]);

  return (
    <Page
      header={<Header title={isEdit ? 'Изменить рецепт' : 'Новый рецепт'} />}
      bottom={
        <>
          <Button label="Сохранить и добавить порцию" variant="secondary" fullWidth onPress={() => save('meal')} />
          <Button label={isEdit ? 'Сохранить изменения' : 'Сохранить рецепт'} size="lg" fullWidth onPress={() => save('view')} />
        </>
      }
    >
      <TextField label="Название" value={name} onChangeText={setName} placeholder="Например, сырники" error={nameError} />
      {isEdit ? (
        <Note tone="bodySoft" ink="bodyInk">
          <Text variant="caption" color="bodyInk">
            <Text variant="captionStrong">Прошлые записи не изменятся.</Text> В дневнике сохранено КБЖУ на момент еды, новый состав будет считаться с этого момента.
          </Text>
        </Note>
      ) : null}

      <ItemsEditor
        title="Ингредиенты, сырой вес"
        total={`${formatNumber(rawKcal)} ккал`}
        items={items.map((i, k) => ({ key: `${i.productId}-${k}`, name: i.name, grams: i.grams, unit: 'g', per100: i.per100 }))}
        onChange={(g) => setItems((list) => list.map((x, i) => ({ ...x, grams: g[i] })))}
        onRemove={(i) => setItems((list) => list.filter((_, j) => j !== i))}
        stepFor={(g) => (g >= 100 ? 10 : 5)}
        addLabel="+ Ингредиент"
        onAdd={add}
        onSearch={add}
        empty="Пока нет ингредиентов"
      />
      {itemsError ? (
        <Text variant="caption" color="danger">
          {itemsError}
        </Text>
      ) : null}

      <View style={styles.weigh}>
        <Text variant="bodySStrong">Вес готового блюда</Text>
        <Segmented
          label="Как считать вес"
          value={weighed ? 'yes' : 'no'}
          onChange={(v) => setWeighed(v === 'yes')}
          tone="bg"
          options={[
            { value: 'yes', label: 'Взвешу готовое' },
            { value: 'no', label: 'Без взвешивания' },
          ]}
        />
        {weighed ? (
          <View style={styles.cook}>
            <Text variant="caption" color="muted" style={{ flex: 1 }}>
              При готовке уходит вода, поэтому КБЖУ на 100 г считаем от готового веса
            </Text>
            <StepButton kind="minus" label="Меньше на 10 г" onPress={() => setCookedInput(Math.max(50, cooked - 10))} />
            <NumberInline label="Вес готового блюда, г" unit="г" width={92} min={50} maxLength={5} value={cooked} onValue={setCookedInput} />
            <StepButton kind="plus" label="Больше на 10 г" onPress={() => setCookedInput(cooked + 10)} />
          </View>
        ) : (
          <Text variant="caption" color="muted">
            Считаем по сумме сырых продуктов: {Math.round(raw)} г. Подходит для салатов и блюд без варки.
          </Text>
        )}
        <View style={styles.portions}>
          <View style={{ flex: 1 }}>
            <Text variant="bodySStrong">Порций</Text>
            <Text variant="caption" color="muted">
              одна порция ≈ {portionG} г
            </Text>
          </View>
          <StepButton kind="minus" label="Меньше порций" onPress={() => setPortions((p) => Math.max(1, p - 1))} />
          <NumberInline label="Порций" width={56} min={1} integer maxLength={2} value={portions} onValue={(n) => setPortions(Math.min(12, Math.max(1, Math.round(n))))} />
          <StepButton kind="plus" label="Больше порций" onPress={() => setPortions((p) => Math.min(12, p + 1))} />
        </View>
      </View>

      <View style={styles.totals} accessibilityLiveRegion="polite" accessibilityLabel="Итог">
        <Row label="На 100 г" n={per100} />
        <Row label={`Порция ${portionG} г`} n={scale(per100, portionG)} top />
      </View>

      {isEdit ? <Button label="Удалить рецепт" variant="danger" onPress={remove} style={{ alignSelf: 'center' }} /> : null}
    </Page>
  );
}

function Row({ label, n, top }: { label: string; n: ReturnType<typeof scale>; top?: boolean }) {
  return (
    <View style={[styles.totalRow, top && { borderTopWidth: 1, borderTopColor: 'rgba(26,26,26,0.12)' }]}>
      <Text variant="captionStrong" color="foodInk" style={{ width: 84 }}>
        {label}
      </Text>
      <MacroNumbers n={n} size="sm" style={{ flex: 1 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  weigh: { backgroundColor: colors.surface, borderRadius: radius.lg, gap: 10, paddingVertical: space.sm, paddingHorizontal: space.md },
  cook: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  portions: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: 10 },
  totals: { backgroundColor: colors.food, borderRadius: radius.xl, paddingHorizontal: space.md, paddingVertical: space.sm },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, paddingVertical: space.xs },
});
