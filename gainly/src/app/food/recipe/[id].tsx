import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PencilSimpleIcon, StarIcon } from 'phosphor-react-native';
import { scheduleFeelingPrompt } from '../../../features/nutrition/feeling';
import { isPinned, pinIds, togglePin } from '../../../features/nutrition/pins';
import { addEntry, getRecipe, recipeItem } from '../../../features/nutrition/repo';
import { MEAL_LOWER, MEALS, mealByHour } from '../../../features/nutrition/types';
import { useQuery } from '../../../shared/hooks/useQuery';
import { today } from '../../../shared/lib/dates';
import { formatNum, plural } from '../../../shared/lib/format';
import { rawTotal, recipePer100, scale } from '../../../shared/lib/macros';
import type { Meal } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { ListCard, MacroNumbers } from '../../../shared/ui/Blocks/blocks';
import { NumberInline } from '../../../shared/ui/fields/NumberInline';
import { RoundButton, Segmented, StepButton } from '../../../shared/ui/controls/controls';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';
import { useToast } from '../../../shared/ui/Toast/Toast';

export const portionsWord = (n: number) => (Number.isInteger(n) ? plural(n, ['порция', 'порции', 'порций']) : 'порции');

/** 3.5 Рецепт: КБЖУ на 100 г и на порцию, вес готового блюда, состав. */
export default function RecipeScreen() {
  const p = useLocalSearchParams<{ id: string; meal?: Meal; date?: string }>();
  const date = p.date ?? today();
  const meal: Meal = p.meal && MEALS.includes(p.meal) ? p.meal : mealByHour(new Date().getHours());
  const { data: recipe } = useQuery(() => getRecipe(p.id), [p.id]);
  const { data: pins } = useQuery(pinIds);
  const [cookedOv, setCooked] = useState<number | undefined>();
  const cooked = cookedOv ?? recipe?.cookedWeight ?? 0;
  const [mode, setMode] = useState<'100' | 'port'>('100');
  const [busy, setBusy] = useState(false);
  const toast = useToast((s) => s.show);
  if (!recipe || !cooked) return <Page header={<Header />}>{null}</Page>;

  const per100 = recipePer100(recipe.ingredients, cooked);
  const shown = mode === '100' ? per100 : scale(per100, recipe.portionGrams);
  const portion = scale(per100, recipe.portionGrams);
  const count = Math.round((cooked / recipe.portionGrams) * 10) / 10;
  const raw = rawTotal(recipe.ingredients);

  const add = async () => {
    setBusy(true);
    try {
      await addEntry({ ...recipeItem(recipe), per100 }, recipe.portionGrams, date, meal);
      void scheduleFeelingPrompt(date, meal);
      toast({ message: 'Добавлено', sub: 'Через 20 минут спрошу про сытость', tone: 'success', action: { label: 'К дневнику', run: () => router.dismissTo('/food') } });
      router.back();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={
        <Header
          right={
            <View style={{ flexDirection: 'row', gap: space.xs }}>
              <RoundButton icon={StarIcon} label={isPinned(pins ?? [], 'recipe', recipe.id) ? 'Открепить рецепт' : 'Закрепить рецепт'} color={isPinned(pins ?? [], 'recipe', recipe.id) ? '#E0A100' : colors.ink} onPress={() => togglePin('recipe', recipe.id)} />
              <RoundButton icon={PencilSimpleIcon} label="Изменить рецепт" onPress={() => router.push({ pathname: '/food/recipe/new', params: { edit: recipe.id } })} />
            </View>
          }
        />
      }
      bottom={<Button label={`Добавить порцию в ${MEAL_LOWER[meal]}, ${Math.round(portion.kcal)} ккал`} size="lg" fullWidth loading={busy} onPress={add} />}
    >
      <View style={{ gap: space.xxs, paddingHorizontal: space.xxs }}>
        <Text variant="h2" style={{ fontSize: 24, lineHeight: 32 }} accessibilityRole="header">
          {recipe.name}
        </Text>
        <Text variant="bodyS" color="muted">
          Мой рецепт, готовила {recipe.cooked} {plural(recipe.cooked, ['раз', 'раза', 'раз'])}
        </Text>
      </View>

      <View style={styles.kbju} accessibilityLabel="КБЖУ">
        <Segmented label="Показать" tone="foodSoft" value={mode} onChange={setMode} options={[{ value: '100', label: 'На 100 г' }, { value: 'port', label: `Порция ${Math.round(recipe.portionGrams)} г` }]} />
        <MacroNumbers n={shown} size="lg" />
      </View>

      <View style={styles.weight}>
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Вес готового блюда
          </Text>
          <Text variant="caption" color="muted">
            Взвесь после готовки, получится {formatNum(count)} {portionsWord(count)} по {Math.round(recipe.portionGrams)} г
          </Text>
        </View>
        <StepButton kind="minus" label="Меньше на 10 г" onPress={() => setCooked(Math.max(50, cooked - 10))} />
        <NumberInline label="Вес готового блюда, г" unit="г" width={92} min={50} maxLength={5} value={cooked} onValue={setCooked} />
        <StepButton kind="plus" label="Больше на 10 г" onPress={() => setCooked(cooked + 10)} />
      </View>

      <ListCard style={{ paddingHorizontal: space.md }}>
        <View style={styles.ingHead}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            Ингредиенты, сырой вес
          </Text>
          <Text variant="bodyS" color="muted">
            {Math.round(raw.kcal)} ккал
          </Text>
        </View>
        {recipe.ingredients.map((ing) => (
          <View key={ing.productId + ing.name} style={styles.ing}>
            <Text variant="bodyS" style={{ flex: 1 }}>
              {ing.name}
            </Text>
            <Text variant="bodyS" color="muted">
              {Math.round(ing.grams)} г, {Math.round(scale(ing.per100, ing.grams).kcal)} ккал
            </Text>
          </View>
        ))}
        <View style={[styles.ing, { paddingVertical: 0 }]}>
          <Button label="+ Ингредиент" variant="ghost" onPress={() => router.push({ pathname: '/food/recipe/new', params: { edit: recipe.id } })} />
        </View>
      </ListCard>
    </Page>
  );
}

const styles = StyleSheet.create({
  kbju: { backgroundColor: colors.food, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  weight: { backgroundColor: colors.surface, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, paddingHorizontal: space.md },
  ingHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  ing: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', justifyContent: 'space-between', gap: space.sm, paddingVertical: space.xs },
});
