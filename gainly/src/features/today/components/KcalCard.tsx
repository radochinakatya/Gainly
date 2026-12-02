import { StyleSheet, View } from 'react-native';
import { ArrowRightIcon } from 'phosphor-react-native';
import { formatNumber } from '../../../shared/lib/format';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { BigNumber } from '../../../shared/ui/BigNumber/BigNumber';
import { Card } from '../../../shared/ui/Card';
import { Text } from '../../../shared/ui/Text';
import { MacroRing } from '../../nutrition/components/MacroRing';
import type { Macros } from '../../profile/lib/calcNorm';

const MACROS = [
  { key: 'protein', label: 'Б', color: colors.protein },
  { key: 'fat', label: 'Ж', color: colors.fat },
  { key: 'carbs', label: 'У', color: colors.carbs },
] as const;

type Props = { norm: Macros; eaten: Macros; hint?: string; onPress?: () => void; onHintPress?: () => void };

/** Жёлтая карточка: остаток калорий, кольцо БЖУ и подсказка, чем добрать белок. */
export function KcalCard({ norm, eaten, hint, onPress, onHintPress }: Props) {
  const left = Math.round(norm.kcal - eaten.kcal);
  return (
    <Card
      color="food"
      onPress={onPress}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`Питание: ${left >= 0 ? 'осталось' : 'больше нормы на'} ${Math.abs(left)} ккал, открыть дневник`}
    >
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text variant="bodySStrong" color="foodInk">
            {left >= 0 ? 'Осталось на сегодня' : 'Больше нормы на'}
          </Text>
          <BigNumber value={formatNumber(Math.abs(left))} unit="ккал" />
          <Text variant="caption" color="foodInk">
            Норма {formatNumber(norm.kcal)} ккал
          </Text>
        </View>
        <MacroRing eaten={eaten} norm={norm} />
      </View>
      <View style={styles.macros}>
        {MACROS.map((m) => (
          <View key={m.key} style={styles.macro}>
            <View style={[styles.dot, { backgroundColor: m.color }]} />
            <Text variant="caption" color="foodInk">
              {m.label}
            </Text>
            <Text variant="captionStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
              {Math.round(eaten[m.key])}/{norm[m.key]}
            </Text>
          </View>
        ))}
      </View>
      {hint ? (
        <Card color="accentSoft" onPress={onHintPress} style={styles.hint} accessibilityRole="button" accessibilityLabel={hint}>
          <Text variant="bodySStrong" style={styles.flex}>
            {hint}
          </Text>
          <ArrowRightIcon size={18} color={colors.ink} />
        </Card>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  flex: { flex: 1, gap: 2, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  macros: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs },
  macro: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  dot: { borderRadius: radius.full, width: 8, height: 8 },
  hint: { backgroundColor: colors.hint, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.sm },
});
