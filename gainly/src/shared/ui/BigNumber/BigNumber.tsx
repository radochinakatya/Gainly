import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';

/**
 * Крупное число с единицей на одной базовой линии («1 840 ккал»).
 * Единица не переносится на следующую строку: при нехватке места число слегка уменьшается.
 */
export function BigNumber({ value, unit, variant = 'numL' }: { value: string; unit?: string; variant?: 'numL' | 'numXl' }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={unit ? `${value} ${unit}` : value}>
      <Text variant={variant} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.value}>
        {value}
      </Text>
      {unit ? (
        <Text variant="h3" numberOfLines={1} style={styles.unit}>
          {unit}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  value: { flexShrink: 1 },
  unit: { letterSpacing: 0, flexShrink: 0 },
});
