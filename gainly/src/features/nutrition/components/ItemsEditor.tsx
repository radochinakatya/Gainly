import { Pressable, StyleSheet, View } from 'react-native';
import { XIcon } from 'phosphor-react-native';
import { formatNum } from '../../../shared/lib/format';
import { scale } from '../../../shared/lib/macros';
import type { Nutrients, Unit } from '../../../shared/db/types';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { NumberInline } from '../../../shared/ui/fields/NumberInline';
import { StepButton } from '../../../shared/ui/controls/controls';
import { Text } from '../../../shared/ui/Text';

export type EditorItem = { key: string; name: string; grams: number; unit: Unit; per100: Nutrients };

type Props = {
  title: string;
  total: string;
  items: EditorItem[];
  onChange: (grams: number[]) => void;
  onRemove: (index: number) => void;
  /** Шаг граммов: у мелких ингредиентов 5, у крупных 10. */
  stepFor?: (grams: number) => number;
  addLabel: string;
  onAdd: () => void;
  onSearch: () => void;
  empty?: string;
};

/** Список состава с кнопками «−/+» и удалением: общий для рецепта и блюда. */
export function ItemsEditor({ title, total, items, onChange, onRemove, stepFor = () => 10, addLabel, onAdd, onSearch, empty }: Props) {
  const set = (i: number, grams: number) => onChange(items.map((x, j) => (j === i ? Math.max(5, grams) : x.grams)));
  return (
    <View style={styles.card} accessibilityLabel={title}>
      <View style={styles.head}>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          {title}
        </Text>
        <Text variant="bodyS" color="muted">
          {total}
        </Text>
      </View>
      {items.length === 0 && empty ? (
        <Text variant="bodyS" color="muted" style={styles.empty}>
          {empty}
        </Text>
      ) : null}
      {items.map((it, i) => {
        const n = scale(it.per100, it.grams);
        const unit = it.unit === 'ml' ? 'мл' : 'г';
        const step = stepFor(it.grams);
        return (
          <View key={it.key} style={styles.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="bodySStrong" numberOfLines={2}>
                {it.name}
              </Text>
              <Text variant="caption" color="muted">
                {Math.round(n.kcal)} ккал, белок {formatNum(n.protein)} г
              </Text>
            </View>
            <StepButton kind="minus" size={32} label={`${it.name}: меньше`} onPress={() => set(i, it.grams - step)} />
            <NumberInline label={`${it.name}, ${unit}`} unit={unit} width={78} min={5} maxLength={5} value={it.grams} onValue={(g) => set(i, g)} />
            <StepButton kind="plus" size={32} label={`${it.name}: больше`} onPress={() => set(i, it.grams + step)} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Убрать ${it.name}`} onPress={() => onRemove(i)} hitSlop={6} style={styles.remove}>
              <XIcon size={16} color={colors.muted} />
            </Pressable>
          </View>
        );
      })}
      <View style={styles.add}>
        <Pressable accessibilityRole="button" onPress={onAdd} style={[styles.addBtn, { backgroundColor: colors.accentSoft, flex: 1 }]}>
          <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            {addLabel}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onSearch} style={[styles.addBtn, { backgroundColor: colors.bg, paddingHorizontal: 14 }]}>
          <Text variant="bodySStrong">Из поиска</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: space.sm },
  head: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: space.xxs },
  empty: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: space.sm, paddingHorizontal: space.xxs },
  row: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs, paddingLeft: space.xxs },
  grams: { textAlign: 'center', fontFamily: 'Manrope_700Bold', fontVariant: ['tabular-nums'], width: 58 },
  remove: { alignItems: 'center', justifyContent: 'center', width: 32, height: 32 },
  add: { borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', gap: space.xs, paddingTop: space.xs, paddingBottom: 10 },
  addBtn: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', height: 40 },
});
