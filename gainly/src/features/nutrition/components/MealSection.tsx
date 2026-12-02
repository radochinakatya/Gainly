import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CaretDownIcon, CaretRightIcon, DotsThreeIcon, PlusIcon, TrashIcon } from 'phosphor-react-native';
import { timeOf } from '../../../shared/lib/dates';
import { formatNumber, plural } from '../../../shared/lib/format';
import { scale } from '../../../shared/lib/macros';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { BottomSheet } from '../../../shared/ui/BottomSheet/BottomSheet';
import { SwipeDelete } from '../../../shared/ui/SwipeDelete/SwipeDelete';
import { Text } from '../../../shared/ui/Text';
import type { FoodEntry } from '../../../shared/db/types';
import type { MealBlock } from '../diary';
import { MEAL_LABEL, MEAL_TIME, MEAL_TINT, type FoodItem } from '../types';

const PLURAL: [string, string, string] = ['продукт', 'продукта', 'продуктов'];
const macroLine = (n: { protein: number; fat: number; carbs: number }) => `Б ${Math.round(n.protein)} Ж ${Math.round(n.fat)} У ${Math.round(n.carbs)}`;

export function EntryRow({ entry, onDelete }: { entry: FoodEntry; onDelete: (e: FoodEntry) => void }) {
  const n = scale(entry.per100, entry.grams);
  const unit = entry.unit === 'ml' ? 'мл' : 'г';
  return (
    <SwipeDelete label={entry.name} onDelete={() => onDelete(entry)} radiusSize={0}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Изменить: ${entry.name}, ${entry.grams} ${unit}`}
        onPress={() => router.push({ pathname: '/food/entry/[id]', params: { id: entry.id } })}
        style={({ pressed }) => [styles.entry, pressed && { opacity: 0.6 }]}
      >
        <View style={{ flex: 1 }}>
          <Text variant="bodySStrong" numberOfLines={2}>
            {entry.name}
          </Text>
          <Text variant="caption" color="muted">
            {Math.round(entry.grams * 10) / 10} {unit}, {macroLine(n)}
          </Text>
        </View>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          {formatNumber(Math.round(n.kcal))}
        </Text>
        <CaretRightIcon size={16} color={colors.disabled} />
      </Pressable>
    </SwipeDelete>
  );
}

type Props = {
  block: MealBlock;
  date: string;
  open: boolean;
  onToggle: () => void;
  suggestions?: { title: string; items: FoodItem[] };
  onAddSuggestion: (item: FoodItem) => void;
  onToDish: () => void;
  onDeleteEntry: (e: FoodEntry) => void;
  /** Удалить весь приём пищи целиком (меню «⋯» или долгое нажатие на шапку). */
  onDeleteMeal: (b: MealBlock) => void;
};

/** Приём пищи: сворачиваемая карточка с записями, подсказками, «голод/сытость» и кнопками. */
export function MealSection({ block, date, open, onToggle, suggestions, onAddSuggestion, onToDish, onDeleteEntry, onDeleteMeal }: Props) {
  const { meal, entries, total, feeling } = block;
  const [menu, setMenu] = useState(false);
  const n = entries.length;
  const time = block.firstTime ? timeOf(block.firstTime) : MEAL_TIME[meal];
  const feel = feeling && (feeling.hungerBefore != null || feeling.fullnessAfter != null) ? [feeling.hungerBefore != null ? `Голод ${feeling.hungerBefore}` : '', feeling.fullnessAfter != null ? `сытость ${feeling.fullnessAfter}` : ''].filter(Boolean).join(', ') : '';
  return (
    <View style={styles.card} accessibilityLabel={MEAL_LABEL[meal]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} onLongPress={n > 0 ? () => setMenu(true) : undefined} delayLongPress={350} style={styles.head}>
          <View style={[styles.time, { backgroundColor: MEAL_TINT[meal] }]}>
            <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {time}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {MEAL_LABEL[meal]}
            </Text>
            <Text variant="caption" color="muted">
              {n ? `${n} ${plural(n, PLURAL)}, ${macroLine(total)}` : 'Пока пусто'}
            </Text>
          </View>
          {n ? <Text variant="h3">{formatNumber(Math.round(total.kcal))}</Text> : null}
          <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
            <CaretDownIcon size={18} color={colors.muted} />
          </View>
      </Pressable>

      {open ? (
        <View style={styles.body}>
          {entries.map((e) => (
            <EntryRow key={e.id} entry={e} onDelete={onDeleteEntry} />
          ))}

          {suggestions && suggestions.items.length ? (
            <View style={styles.suggest}>
              <Text variant="caption" color="muted">
                {suggestions.title}
              </Text>
              {suggestions.items.map((it) => (
                <Pressable key={`${it.kind}${it.refId}`} accessibilityRole="button" accessibilityLabel={`Добавить ${it.name}, ${it.defaultGrams} г`} onPress={() => onAddSuggestion(it)} style={styles.sg}>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodySStrong">
                      {it.name}, {Math.round(it.defaultGrams)} г
                    </Text>
                    <Text variant="caption" color="muted">
                      {Math.round(scale(it.per100, it.defaultGrams).kcal)} ккал, белок {Math.round(scale(it.per100, it.defaultGrams).protein)} г
                    </Text>
                  </View>
                  <View style={styles.plus}>
                    <PlusIcon size={16} color={colors.ink} weight="bold" />
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.foot}>
            {feel ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Голод и сытость: ${MEAL_LABEL[meal]}`}
                onPress={() => router.push({ pathname: '/food/feeling', params: { date, meal } })}
                style={{ flex: 1 }}
                hitSlop={6}
              >
                <Text variant="caption" color="muted">
                  {feel}
                </Text>
              </Pressable>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {n > 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Действия: ${MEAL_LABEL[meal]}`} onPress={() => setMenu(true)} style={[styles.pill, { width: 36, paddingHorizontal: 0 }]}>
                  <DotsThreeIcon size={20} color={colors.ink} weight="bold" />
                </Pressable>
              ) : null}
              {n > 0 ? (
                <Pressable accessibilityRole="button" onPress={onToDish} style={styles.pill}>
                  <Text variant="bodySStrong">В блюдо</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/food/search', params: { meal, date } })} style={[styles.pill, { gap: space.xxs }]}>
                <PlusIcon size={14} color={colors.ink} weight="bold" />
                <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
                  Добавить
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      <BottomSheet visible={menu} onClose={() => setMenu(false)} title={MEAL_LABEL[meal]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMenu(false);
            onDeleteMeal(block);
          }}
          style={styles.menuItem}
        >
          <TrashIcon size={20} color={colors.danger} />
          <View style={{ flex: 1 }}>
            <Text variant="bodySStrong" color="danger">
              Удалить приём целиком
            </Text>
            <Text variant="caption" color="muted">
              {n} {plural(n, PLURAL)}, {formatNumber(Math.round(total.kcal))} ккал. Можно вернуть
            </Text>
          </View>
        </Pressable>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, padding: space.xs },
  time: { borderRadius: 14, alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  body: { paddingHorizontal: space.xs, paddingBottom: space.xxs },
  entry: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingVertical: space.xs },
  suggest: { borderTopWidth: 1, borderTopColor: colors.line, gap: space.xs, paddingTop: space.xs },
  sg: { backgroundColor: colors.bg, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs, paddingLeft: space.sm, paddingRight: space.xs },
  plus: { backgroundColor: colors.accent, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', width: 32, height: 32 },
  foot: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs, minHeight: 52, paddingTop: space.xs },
  menuItem: { backgroundColor: colors.dangerSoft, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56, padding: space.sm },
  pill: { backgroundColor: colors.bg, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 36, paddingHorizontal: space.sm },
});
