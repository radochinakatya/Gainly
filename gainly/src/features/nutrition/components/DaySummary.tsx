import { StyleSheet, View } from 'react-native';
import { formatNumber } from '../../../shared/lib/format';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { BigNumber } from '../../../shared/ui/BigNumber/BigNumber';
import { Bar } from '../../../shared/ui/Blocks/blocks';
import { Text } from '../../../shared/ui/Text';
import type { Goal } from '../../../shared/db/types';
import type { Diary } from '../diary';
import { restText } from '../diary';
import { MacroRing } from './MacroRing';

const GOAL_NOTE: Record<Goal, string> = { cut: ', дефицит 13%', maintain: '', recomp: ', дефицит 5%', bulk: ', профицит 10%' };

const MACROS = [
  { key: 'protein', label: 'Белки', color: colors.protein },
  { key: 'fat', label: 'Жиры', color: colors.fat },
  { key: 'carbs', label: 'Углеводы', color: colors.carbs },
] as const;

/** Итог дня: остаток калорий, кольцо, три нутриента с полосками, клетчатка и подсказка по белку. */
export function DaySummary({ diary, hintText }: { diary: Diary; hintText?: string }) {
  const { norm, eaten, fiberNorm } = diary;
  const left = Math.round(norm.kcal - eaten.kcal);
  const goal = diary.profile?.goal;
  return (
    <View style={styles.card} accessibilityLabel="Итог дня">
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
          <Text variant="bodySStrong" color="foodInk">
            {left >= 0 ? 'Осталось на сегодня' : 'Больше нормы на'}
          </Text>
          <BigNumber value={formatNumber(Math.abs(left))} unit="ккал" />
          <Text variant="caption" color="foodInk">
            Норма {formatNumber(norm.kcal)} ккал{goal && !diary.profile?.normOverride ? GOAL_NOTE[goal] : ''}
          </Text>
        </View>
        <MacroRing eaten={eaten} norm={norm} />
      </View>

      <View style={styles.macros}>
        {MACROS.map((m) => (
          <View key={m.key} style={{ flex: 1, gap: space.xxs }}>
            <View style={styles.legend}>
              <View style={[styles.dot, { backgroundColor: m.color }]} />
              <Text variant="caption" color="foodInk">
                {m.label}
              </Text>
            </View>
            <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {Math.round(eaten[m.key])}
              <Text variant="caption" color="foodInk" style={{ fontFamily: 'Manrope_500Medium' }}>
                {' '}
                / {norm[m.key]} г
              </Text>
            </Text>
            <Bar value={eaten[m.key]} max={norm[m.key]} color={m.color} track={colors.foodSoft} />
            <Text variant="caption" color="foodInk">
              {restText(eaten[m.key], norm[m.key])}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.fiber}>
        <View style={styles.legend}>
          <View style={[styles.dot, { backgroundColor: colors.fiber }]} />
          <Text variant="captionStrong" color="foodInk">
            Клетчатка
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Bar value={eaten.fiber} max={fiberNorm} color={colors.fiber} track={colors.surface} />
        </View>
        <Text variant="bodySStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
          {Math.round(eaten.fiber)}
          <Text variant="caption" color="foodInk" style={{ fontFamily: 'Manrope_500Medium' }}>
            {' '}
            / {fiberNorm} г
          </Text>
        </Text>
      </View>

      {hintText ? (
        <View style={styles.hint}>
          <Text variant="bodySStrong">{hintText}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.food, borderRadius: radius.xl, gap: space.md, padding: space.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  macros: { flexDirection: 'row', gap: space.sm },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  dot: { borderRadius: radius.full, width: 8, height: 8 },
  fiber: { backgroundColor: colors.foodSoft, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.sm },
  hint: { backgroundColor: colors.hint, borderRadius: radius.md, paddingVertical: space.xs, paddingHorizontal: space.sm },
});
