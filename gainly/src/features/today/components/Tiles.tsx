import { Pressable, StyleSheet, View } from 'react-native';
import { MinusIcon, PlusIcon, ScalesIcon } from 'phosphor-react-native';
import { WEEKDAY_LETTER, weekdayIndex } from '../../../shared/lib/dates';
import { formatNumber, formatSigned } from '../../../shared/lib/format';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { StatTile } from '../../../shared/ui/StatTile';
import { Text } from '../../../shared/ui/Text';
import type { TodayData } from '../data';

const TILE_H = 128;

/** Шаги за неделю столбиками: сегодня тёмный, прошедшие зелёные, будущие — белые заглушки. */
export function StepsTile({ data, todayKey, onPress }: { data: Pick<TodayData, 'steps' | 'stepsGoal' | 'weekSteps'>; todayKey: string; onPress?: () => void }) {
  const { steps, stepsGoal, weekSteps } = data;
  const todayIdx = weekdayIndex(todayKey);
  const max = Math.max(stepsGoal, ...weekSteps);
  const left = Math.max(0, stepsGoal - steps);
  const minutes = Math.ceil(left / 100 / 5) * 5;
  return (
    <StatTile
      color="activitySoft"
      title="Шаги"
      value={formatNumber(steps)}
      caption={left > 0 ? `из ${formatNumber(stepsGoal)}, ещё ≈ ${minutes} мин прогулки` : `из ${formatNumber(stepsGoal)}, цель выполнена`}
      onPress={onPress}
      label={`Шаги: ${formatNumber(steps)} из ${formatNumber(stepsGoal)}`}
      style={{ flex: 1, justifyContent: 'space-between', height: TILE_H * 2 + space.sm }}
    >
      <View style={{ gap: space.xxs }}>
        <View style={styles.bars} accessibilityRole="image" accessibilityLabel="Шаги за неделю по дням">
          {weekSteps.map((v, i) => {
            const future = i > todayIdx;
            const h = future || !v ? 8 : Math.max(8, (v / max) * 88);
            return <View key={i} style={[styles.bar, { backgroundColor: i === todayIdx ? colors.ink : future || !v ? colors.surface : colors.activity, height: h }]} />;
          })}
        </View>
        <View style={styles.bars2}>
          {WEEKDAY_LETTER.map((l, i) => (
            <Text key={i} variant={i === todayIdx ? 'captionStrong' : 'caption'} color={i === todayIdx ? 'ink' : 'activityInk'} style={styles.letter}>
              {l}
            </Text>
          ))}
        </View>
      </View>
    </StatTile>
  );
}

const SEGMENTS = 8;
const GLASS = 250;

export function WaterTile({ water, goal, onAdd, onRemove }: { water: number; goal: number; onAdd: () => void; onRemove: () => void }) {
  const filled = Math.min(SEGMENTS, Math.floor(water / GLASS));
  return (
    <StatTile
      color="waterSoft"
      title="Вода"
      value={formatNumber(Math.round(water / 10) / 100, water % 100 ? 2 : 1).replace(/,00$/, '')}
      unit={`из ${formatNumber(goal / 1000, goal % 1000 ? 1 : 0)} л`}
      style={{ flex: 0, height: TILE_H }}
      action={
        <View style={{ flexDirection: 'row', gap: space.xxs }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Убрать стакан 250 мл" disabled={water <= 0} onPress={onRemove} hitSlop={6} style={[styles.add, { opacity: water <= 0 ? 0.4 : 1, paddingHorizontal: space.xs }]}>
            <MinusIcon size={14} color={colors.ink} weight="bold" />
          </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Добавить стакан 250 мл" onPress={onAdd} hitSlop={6} style={styles.add}>
          <PlusIcon size={14} color={colors.ink} weight="bold" />
          <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
            250
          </Text>
        </Pressable>
        </View>
      }
    >
      <View style={styles.segments} accessibilityRole="progressbar" accessibilityLabel={`Выпито ${formatNumber(water / 1000, 1)} л из ${formatNumber(goal / 1000, 0)}`}>
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <View key={i} style={[styles.segment, { backgroundColor: i < filled ? colors.water : colors.surface }]} />
        ))}
      </View>
    </StatTile>
  );
}

export function WeightTile({ weight, delta, onPress }: { weight?: number; delta?: number; onPress: () => void }) {
  return (
    <StatTile
      color="bodySoft"
      title="Вес"
      value={weight != null ? formatNumber(weight, 1) : '—'}
      unit={weight != null ? 'кг' : undefined}
      caption={delta == null ? (weight != null ? 'добавь замер' : 'добавить замер') : delta === 0 ? 'без изменений за неделю' : `${formatSigned(delta)} за неделю`}
      onPress={onPress}
      label={weight != null ? `Вес ${formatNumber(weight, 1)} кг, добавить замер` : 'Добавить замер веса'}
      style={{ flex: 0, height: TILE_H }}
      action={<ScalesIcon size={20} color={colors.bodyInk} />}
    />
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxs, height: 88 },
  bars2: { flexDirection: 'row', gap: space.xxs },
  bar: { borderRadius: radius.xs, flex: 1 },
  letter: { textAlign: 'center', flex: 1 },
  add: { backgroundColor: colors.surface, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', gap: 2, height: 32, paddingHorizontal: space.xs },
  segments: { flexDirection: 'row', gap: space.xxs },
  segment: { borderRadius: radius.full, flex: 1, height: 8 },
});
