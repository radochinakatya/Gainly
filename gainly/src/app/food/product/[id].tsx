import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MacroEditor } from '../../../features/nutrition/components/MacroEditor';
import { per100From } from '../../../features/nutrition/lib/macroEdit';
import { PencilSimpleIcon, StarIcon } from 'phosphor-react-native';
import { loadDiary } from '../../../features/nutrition/diary';
import { scheduleFeelingPrompt } from '../../../features/nutrition/feeling';
import { GramsInput, PortionChips } from '../../../features/nutrition/components/PortionChips';
import { findDuplicateProducts, mergeProducts } from '../../../features/nutrition/mergeProducts';
import { addEntry, entriesBetween, favoriteIds, getEntry, getProduct, productItem, toggleFavorite, updateEntry } from '../../../features/nutrition/repo';
import { MEAL_LABEL, MEAL_LOWER, MEALS, mealByHour } from '../../../features/nutrition/types';
import { useQuery } from '../../../shared/hooks/useQuery';
import { addDays, today } from '../../../shared/lib/dates';
import { formatNum, formatNumber } from '../../../shared/lib/format';
import { scale } from '../../../shared/lib/macros';
import type { Meal, Nutrients } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { MacroNumbers } from '../../../shared/ui/Blocks/blocks';
import { RoundButton, Segmented } from '../../../shared/ui/controls/controls';
import { Header, Page } from '../../../shared/ui/Page/Page';
import { Text } from '../../../shared/ui/Text';
import { useToast } from '../../../shared/ui/Toast/Toast';

/** 3.3 Продукт: сколько съела. */
export default function ProductScreen() {
  const p = useLocalSearchParams<{ id: string; meal?: Meal; date?: string; grams?: string; replace?: string }>();
  const date = p.date ?? today();
  const { data: product } = useQuery(() => getProduct(p.id), [p.id]);
  const { data: dupes } = useQuery(() => (product ? findDuplicateProducts(product) : Promise.resolve([])), [product?.id]);
  const { data: favs } = useQuery(favoriteIds);
  const { data: diary } = useQuery(() => loadDiary(date), [date]);
  const [grams, setGrams] = useState(p.grams ? Number(p.grams) : 100);
  const [meal, setMeal] = useState<Meal>(p.meal && MEALS.includes(p.meal) ? p.meal : mealByHour(new Date().getHours()));
  const [saved, setSaved] = useState(false);
  /** Свои КБЖУ на 100 г для этой записи (продукт в базе не меняется). */
  const [custom100, setCustom100] = useState<Nutrients | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast((s) => s.show);

  // граммы по умолчанию: сколько в последний раз ел этот продукт
  useEffect(() => {
    if (p.grams || !p.id) return;
    entriesBetween(addDays(today(), -60), today()).then((list) => {
      const last = list.filter((e) => e.refId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (last) setGrams(last.grams);
    });
  }, [p.id, p.grams]);

  if (!product) return <Page header={<Header />}>{null}</Page>;
  const unit = product.unit === 'ml' ? 'мл' : 'г';
  const per100 = custom100 ?? product.per100;
  const n = scale(per100, grams);
  const isFav = !!favs?.includes(product.id);
  const kLeft = diary ? Math.round(diary.norm.kcal - diary.eaten.kcal - n.kcal) : 0;
  const pLeft = diary ? Math.round(diary.norm.protein - diary.eaten.protein - n.protein) : 0;
  const replacing = !!p.replace;

  const save = async () => {
    setBusy(true);
    try {
      const item = { ...productItem(product), per100 };
      if (replacing) {
        const old = await getEntry(p.replace!);
        if (old) await updateEntry({ ...old, kind: 'product', refId: item.refId, name: item.name, unit: item.unit, per100: item.per100, grams });
        toast({ message: 'Запись заменена', tone: 'ink' });
        router.dismissTo('/food');
        return;
      }
      await addEntry(item, grams, date, meal);
      void scheduleFeelingPrompt(date, meal);
      setSaved(true);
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
              {product.source === 'custom' ? <RoundButton icon={PencilSimpleIcon} label="Изменить продукт" onPress={() => router.push({ pathname: '/food/product/new', params: { edit: product.id } })} /> : null}
              <RoundButton icon={StarIcon} label={isFav ? 'Убрать из избранного' : 'В избранное'} bg={colors.surface} color={isFav ? '#E0A100' : colors.ink} onPress={() => toggleFavorite(product.id)} />
            </View>
          }
        />
      }
      bottom={
        saved ? (
          <View style={styles.done} accessibilityRole="alert">
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                Добавлено
              </Text>
              <Text variant="caption" color="activityInk">
                Через 20 минут спрошу про сытость
              </Text>
            </View>
            <Button label="К дневнику" size="sm" onPress={() => router.dismissTo('/food')} />
          </View>
        ) : (
          <Button label={replacing ? `Заменить, ${Math.round(n.kcal)} ккал` : `Добавить в ${MEAL_LOWER[meal]}, ${Math.round(n.kcal)} ккал`} size="lg" fullWidth loading={busy} onPress={save} />
        )
      }
    >
      <View style={{ gap: space.xxs, paddingHorizontal: space.xxs }}>
        <Text variant="h2" style={{ fontSize: 24, lineHeight: 32 }} accessibilityRole="header">
          {product.name}
        </Text>
        <Text variant="bodyS" color="muted">
          {product.brand ? `«${product.brand}», ` : ''}на 100 {unit}: {Math.round(product.per100.kcal)} ккал, Б {formatNum(product.per100.protein)}, Ж {formatNum(product.per100.fat)}, У {formatNum(product.per100.carbs)}, клетчатка {formatNum(product.per100.fiber)}
        </Text>
        {dupes?.[0] ? (
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              try {
                await mergeProducts(product.id, dupes[0].id);
                toast({ message: 'Дубль объединён', sub: dupes[0].name, tone: 'success' });
              } catch (e) {
                toast({ message: e instanceof Error ? e.message : 'Не получилось объединить продукты' });
              }
            }}
          >
            <Text variant="caption" color="muted">
              Есть похожий продукт. Объединить с «{dupes[0].name}»
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card} accessibilityLabel="Количество">
        <GramsInput grams={grams} onChange={setGrams} unit={unit} />
        <PortionChips grams={grams} onChange={setGrams} unit={unit} />
      </View>

      <View style={styles.kbju} accessibilityLabel="КБЖУ порции">
        <View style={styles.kbjuHead}>
          <Text variant="captionStrong" color="foodInk">
            {custom100 ? 'КБЖУ изменены вручную' : 'КБЖУ порции'}
          </Text>
          <View style={{ flexDirection: 'row', gap: space.xs }}>
            {custom100 ? (
              <Pressable accessibilityRole="button" onPress={() => { setCustom100(null); setEditing(false); }} hitSlop={8}>
                <Text variant="bodySStrong" color="foodInk">
                  Сбросить
                </Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: editing }} onPress={() => setEditing((v) => !v)} hitSlop={8}>
              <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                {editing ? 'Готово' : 'Изменить'}
              </Text>
            </Pressable>
          </View>
        </View>
        {editing ? <MacroEditor value={n} onChange={(next) => setCustom100(per100From(next, grams))} /> : <MacroNumbers n={n} size="md" labels="short" />}
      </View>

      {diary ? (
        <View style={[styles.fit, { backgroundColor: kLeft >= 0 ? colors.successSoft : colors.warningSoft }]}>
          <Text variant="caption" color="inkSoft">
            После добавления останется
          </Text>
          <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {kLeft >= 0 ? `${formatNumber(kLeft)} ккал` : `перебор ${formatNumber(-kLeft)} ккал`}
            {pLeft > 0 ? `, белка не хватит ${pLeft} г` : ', белок в норме'}
          </Text>
        </View>
      ) : null}

      {replacing ? null : (
        <View style={{ gap: space.xs }}>
          <Text variant="bodySStrong">Приём пищи</Text>
          <Segmented label="Приём пищи" value={meal} onChange={setMeal} options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} />
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, gap: space.sm, padding: space.md },
  kbjuHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs },
  kbju: { backgroundColor: colors.food, borderRadius: radius.xl, padding: space.md },
  fit: { borderRadius: radius.md, paddingVertical: space.sm, paddingHorizontal: space.md },
  done: { backgroundColor: colors.successSoft, borderRadius: radius.xl, flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 64, paddingVertical: space.sm, paddingLeft: space.md, paddingRight: space.sm },
});
