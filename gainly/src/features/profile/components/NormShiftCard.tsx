import { StyleSheet, View } from 'react-native';
import { useQuery } from '../../../shared/hooks/useQuery';
import { formatNumber } from '../../../shared/lib/format';
import { colors, radius, space } from '../../../shared/theme/tokens';
import { Button } from '../../../shared/ui/Button';
import { Text } from '../../../shared/ui/Text';
import { acceptNormShift, dismissNormShift, getProfile, latestWeight, normShift } from '../repo';

/** «Вес изменился, пересчитать норму?» Норма сама не меняется: только если согласиться. */
export function NormShiftCard() {
  const { data } = useQuery(async () => {
    const [profile, weight] = await Promise.all([getProfile(), latestWeight()]);
    return profile && weight != null ? { profile, weight, shift: normShift(profile, weight) } : null;
  });
  if (!data?.shift) return null;
  const { profile, weight, shift } = data;
  const kg = (n: number) => formatNumber(n, 1);
  return (
    <View style={styles.card} accessibilityRole="alert" accessibilityLabel="Предложение пересчитать норму">
      <Text variant="bodyStrong" style={{ fontFamily: 'Manrope_700Bold' }}>
        Пересчитать норму?
      </Text>
      <Text variant="bodyS" color="bodyInk">
        Вес изменился с {kg(shift.fromKg)} до {kg(shift.toKg)} кг. Сейчас {formatNumber(shift.current.kcal)} ккал и {shift.current.protein} г белка, по новому весу было бы{' '}
        {formatNumber(shift.next.kcal)} ккал и {shift.next.protein} г.
      </Text>
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        <Button label="Пересчитать" size="sm" onPress={() => acceptNormShift(profile, weight)} />
        <Button label="Не сейчас" size="sm" variant="secondary" onPress={() => dismissNormShift(profile, weight)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.bodySoft, borderRadius: radius.xl, gap: space.xs, padding: space.md },
});
