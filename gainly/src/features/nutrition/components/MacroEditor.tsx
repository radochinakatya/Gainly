import { StyleSheet, View } from 'react-native';
import type { Nutrients } from '../../../shared/db/types';
import { space } from '../../../shared/theme/tokens';
import { NumberField } from '../../../shared/ui/fields/TextField';
import { Text } from '../../../shared/ui/Text';
import { editMacro, kcalOf, type MacroField } from '../lib/macroEdit';

type Props = {
  /** КБЖУ порции (для выбранных граммов). */
  value: Nutrients;
  onChange: (next: Nutrients) => void;
};

const FIELDS: { key: MacroField; label: string }[] = [
  { key: 'kcal', label: 'Ккал' },
  { key: 'protein', label: 'Белки' },
  { key: 'fat', label: 'Жиры' },
  { key: 'carbs', label: 'Углев.' },
];

/** Ручная правка КБЖУ порции. Белки, жиры и углеводы пересчитывают калории, калории можно задать отдельно. */
export function MacroEditor({ value, onChange }: Props) {
  const mismatch = Math.abs(kcalOf(value) - value.kcal) > Math.max(15, value.kcal * 0.08);
  return (
    <View style={{ gap: space.xs }} accessibilityLabel="Ручная правка КБЖУ">
      <View style={styles.row}>
        {FIELDS.map((f) => (
          <NumberField key={f.key} big tone={f.key === 'kcal' ? 'foodSoft' : 'surface'} label={f.label} value={Math.round(value[f.key] * 10) / 10} onValue={(n) => onChange(editMacro(value, f.key, n ?? 0))} style={styles.cell} />
        ))}
      </View>
      <Text variant="caption" color={mismatch ? 'danger' : 'foodInk'}>
        {mismatch ? `По БЖУ получается ${kcalOf(value)} ккал, а указано ${Math.round(value.kcal)}.` : 'Меняешь белки, жиры или углеводы — калории пересчитываются сами.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xs },
  cell: { flex: 1, paddingHorizontal: space.sm },
});
